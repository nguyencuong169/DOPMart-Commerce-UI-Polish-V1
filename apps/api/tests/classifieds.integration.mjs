// Opt-in only. Requires a disposable loopback PostgreSQL and matching running Nest API.
// Never run against the operational database.
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { randomUUID, randomBytes, createHash } from 'node:crypto';
import { Client } from 'pg';
assert.equal(process.env.DOP_CLASSIFIEDS_FIXTURE, '1');
const database = new URL(process.env.DATABASE_URL);
assert.equal(database.hostname, '127.0.0.1');
assert.match(database.pathname, /^\/dopmart_qa_[a-z0-9_]+$/);
const base = new URL(process.env.DOP_CLASSIFIEDS_API);
assert.equal(base.hostname, '127.0.0.1');
assert.equal(base.pathname.replace(/\/$/, ''), '/api');
const route = '/commerce/classifieds';
const db = new Client({connectionString:database.href});
await db.connect();
const {rows:[marker]} = await db.query("SELECT current_database() AS name, obj_description(to_regnamespace('public'),'pg_namespace') AS marker");
assert.equal(marker.name, database.pathname.slice(1));
assert.equal(marker.marker, 'DOP Mart disposable demo database');
async function call(token, path=route, method='GET', body) {
 const response=await fetch(base.href.replace(/\/$/,'')+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 return {status:response.status,data:await response.json().catch(()=>null)};
}
async function ok(token,path,method,body){
 const result=await call(token,path,method,body);assert.ok(result.status>=200&&result.status<300,JSON.stringify(result));return result.data;
}
// Smallest PNG the server accepts: signature, 1x1 IHDR, IEND.
const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),Buffer.from([0,0,0,13]),Buffer.from('IHDR'),Buffer.from([0,0,0,1,0,0,0,1,8,2,0,0,0]),Buffer.alloc(4),Buffer.from([0,0,0,0]),Buffer.from('IEND'),Buffer.alloc(4)]);
async function upload(token,path,bytes,name='a.png',type='image/png'){
 const form=new FormData();if(bytes)form.append('file',new Blob([bytes],{type}),name);
 const response=await fetch(base.href.replace(/\/$/,'')+path,{method:'POST',headers:token?{Authorization:'Bearer '+token}:{},body:form});
 return {status:response.status,data:await response.json().catch(()=>null)};
}
const fetchImage=url=>fetch(base.href.replace(/\/$/,'')+url);
async function customer(name='QA classifieds'){
 const c={name,email:randomUUID()+'@example.test',password:'Fixture-'+randomUUID()};
 await ok(null,'/customer/register','POST',c);
 return (await ok(null,'/customer/login','POST',c)).token;
}
try {
 // Verify the API actually uses the selected disposable DB before any API write.
 const {rows:[seed]}=await db.query('SELECT id FROM "Customer" LIMIT 1');
 assert.ok(seed,'use a db:setup QA database');
 const probe=randomBytes(32).toString('base64url'), hash=createHash('sha256').update(probe).digest('hex');
 await db.query('INSERT INTO "CustomerSession"(hash,"customerId","expiresAt") VALUES($1,$2,$3)',[hash,seed.id,new Date(Date.now()+60000).toISOString()]);
 try {
  assert.equal((await ok(probe,'/commerce/profile')).id,seed.id,'API must point to the marked QA DB');
 } finally {
  await db.query('DELETE FROM "CustomerSession" WHERE hash=$1',[hash]);
 }
 const a=await customer(), b=await customer(), c=await customer('QA second');
 assert.equal((await call(null)).status,401);
 assert.equal((await call('invalid')).status,401);
 const draft={type:'Cần bán',title:'QA '+randomUUID(),body:'Test listing',contact:'QA desk',detail:'150.000đ',requestId:randomUUID()};
 assert.equal((await call(a,route,'POST',{...draft,ownerId:'forged'})).status,400);
 assert.equal((await call(a,route,'POST',{...draft,title:'a'.repeat(71)})).status,400);
 // Category fields: price is required for Cần bán, Chia sẻ takes no detail line, and the saved detail reads back.
 const {detail:_omit,...noDetail}=draft;
 assert.equal((await call(a,route,'POST',{...noDetail,requestId:randomUUID()})).status,400);
 assert.equal((await call(a,route,'POST',{...draft,type:'Chia sẻ',requestId:randomUUID()})).status,400);
 assert.equal((await call(a,route,'POST',{...draft,detail:'x'.repeat(81),requestId:randomUUID()})).status,400);
 const lost=await ok(a,route,'POST',{type:'Tìm đồ thất lạc',title:'QA lost '+randomUUID(),body:'Thẻ xe',contact:'Lễ tân',detail:'Hầm B1',requestId:randomUUID()});
 assert.equal(lost.detail,'Hầm B1');
 const music=await ok(a,route,'POST',{type:'Âm nhạc',title:'QA music '+randomUUID(),body:'Jam',contact:'Nhắn trong bình luận',requestId:randomUUID()});
 assert.equal(music.detail,null);
 for(const x of [lost,music]) await ok(a,route+'/'+x.id+'/delete','POST',{version:x.version});
 const before=Date.now();
 const [p,duplicate]=await Promise.all([ok(a,route,'POST',draft),ok(a,route,'POST',draft)]);
 assert.equal(p.id,duplicate.id);
 assert.equal((await ok(a,route+'/requests/'+draft.requestId)).post.id,p.id);
 assert.deepEqual(await ok(b,route+'/requests/'+draft.requestId),{post:null,removed:false});
 assert.equal((await call(null,route+'/requests/'+draft.requestId)).status,401);
 assert.equal((await call(a,route+'/requests/invalid')).status,400);
 assert.equal((await ok(a,route+'/'+p.id+'/operation-state')).post.version,p.version);
 assert.deepEqual(await ok(b,route+'/'+p.id+'/operation-state'),{post:null,removed:false,hidden:false});
 assert.equal(p.until-p.created,7*86400000);
 assert.ok(p.created>=before-1000&&p.created<=Date.now()+1000);
 const item=route+'/'+p.id;
 assert.equal((await call(null,item)).status,401);
 assert.equal((await ok(b,item)).id,p.id);
 const fromB=(await ok(b,route)).entries.find(x=>x.id===p.id);
 assert.equal(fromB.own,false);assert.equal(fromB.ownerId,undefined);
 assert.equal((await ok(b,route)).mine.some(x=>x.id===p.id),false);
 const update={type:'Cần bán',title:'Updated '+draft.title,body:draft.body,contact:draft.contact,detail:draft.detail,version:1};
 for(const [path,method,body] of [[item,'PATCH',update],[item+'/finish','POST',{version:1}],[item+'/renew','POST',{version:1}],[item+'/delete','POST',{version:1}]])
  assert.equal((await call(b,path,method,body)).status,404);
 // Social layer: like toggles per person, comments are short, notify the poster and can be removed by author or poster.
 let liked=await ok(b,item+'/like','POST');assert.deepEqual(liked,{liked:true,reaction:'heart',likeCount:1,reactions:{heart:1,haha:0,wow:0,sad:0}});
 liked=await ok(c,item+'/like','POST');assert.equal(liked.likeCount,2);
 liked=await ok(b,item+'/like','POST');assert.deepEqual(liked,{liked:false,reaction:null,likeCount:1,reactions:{heart:1,haha:0,wow:0,sad:0}});
 // Reactions: one per person, another kind swaps it, the same kind again removes it, unknown kinds are refused.
 liked=await ok(b,item+'/like','POST',{reaction:'haha'});assert.deepEqual(liked,{liked:true,reaction:'haha',likeCount:2,reactions:{heart:1,haha:1,wow:0,sad:0}});
 liked=await ok(b,item+'/like','POST',{reaction:'wow'});assert.deepEqual(liked.reactions,{heart:1,haha:0,wow:1,sad:0});assert.equal(liked.likeCount,2);
 assert.equal((await call(b,item+'/like','POST',{reaction:'angry'})).status,400);
 let myPost=(await ok(b,route,'GET')).entries.find(x=>x.id===p.id);assert.equal(myPost.reaction,'wow');assert.deepEqual(myPost.reactions,{heart:1,haha:0,wow:1,sad:0});
 liked=await ok(b,item+'/like','POST',{reaction:'wow'});assert.equal(liked.reaction,null);assert.equal(liked.likeCount,1);
 liked=await ok(b,item+'/like','POST');assert.equal(liked.reaction,'heart');liked=await ok(b,item+'/like','POST');assert.equal(liked.liked,false);
 const social=(await ok(c,route)).entries.find(x=>x.id===p.id);
 assert.equal(social.liked,true);assert.equal(social.likeCount,1);assert.equal(social.commentCount,0);assert.equal(typeof social.author,'string');
 assert.equal((await call(b,item+'/comments','POST',{body:' '})).status,400);
 assert.equal((await call(b,item+'/comments','POST',{body:'x',authorId:'forged'})).status,400);
 assert.equal((await call(null,item+'/like','POST')).status,401);
 const reply=await ok(b,item+'/comments','POST',{body:'Mình lấy nhé'});
 assert.equal(reply.own,true);assert.equal((await ok(c,item+'/comments')).comments[0].own,false);
 assert.equal((await ok(a,route)).mine.find(x=>x.id===p.id).commentCount,1);
 // Colleagues interact with each other: replies thread under one comment, comments can be liked, the person answered is told.
 assert.equal(reply.parentId,null);assert.equal(reply.likeCount,0);assert.equal(reply.liked,false);
 const answer=await ok(c,item+'/comments','POST',{body:'Mình còn 1 cái nữa',parentId:reply.id});
 assert.equal(answer.parentId,reply.id);
 const deeper=await ok(a,item+'/comments','POST',{body:'Cảm ơn bạn',parentId:answer.id});
 assert.equal(deeper.parentId,reply.id,'replies flatten under the first comment');
 assert.equal((await call(c,item+'/comments','POST',{body:'x',parentId:'missing'})).status,404);
 assert.equal((await call(c,item+'/comments','POST',{body:'x',parentId:{}})).status,400);
 assert.equal((await call(c,item+'/comments','POST',{body:'x',parentId:'bad id!'})).status,400);
 let cl=await ok(a,item+'/comments/'+reply.id+'/like','POST');assert.deepEqual(cl,{liked:true,likeCount:1});
 cl=await ok(c,item+'/comments/'+reply.id+'/like','POST');assert.equal(cl.likeCount,2);
 cl=await ok(c,item+'/comments/'+reply.id+'/like','POST');assert.deepEqual(cl,{liked:false,likeCount:1});
 assert.equal((await call(a,item+'/comments/missing/like','POST')).status,404);
 assert.equal((await call(null,item+'/comments/'+reply.id+'/like','POST')).status,401);
 const clPath=item+'/comments/'+reply.id+'/like';
 const sameLikes=await Promise.all([ok(c,clPath,'POST',{desiredLiked:true}),ok(c,clPath,'POST',{desiredLiked:true})]);
 assert.ok(sameLikes.every(x=>x.liked&&x.likeCount===2),'repeated explicit likes do not toggle');
 const sameUnlikes=await Promise.all([ok(c,clPath,'POST',{desiredLiked:false}),ok(c,clPath,'POST',{desiredLiked:false})]);
 assert.ok(sameUnlikes.every(x=>!x.liked&&x.likeCount===1),'repeated explicit unlikes do not toggle');
 assert.equal((await call(c,clPath,'POST',{desiredLiked:'false'})).status,400);
 const thread=(await ok(a,item+'/comments')).comments;
 assert.equal(thread.length,3);
 assert.equal(thread.find(x=>x.id===reply.id).liked,true);assert.equal(thread.find(x=>x.id===answer.id).parentId,reply.id);
 const notified=async(kind,text)=>(await db.query('SELECT count(*)::int AS n FROM "CustomerNotification" WHERE kind=$1 AND body LIKE $2',[kind,'%'+text+'%'])).rows[0].n;
 assert.equal(await notified('classified_reply','Mình còn 1 cái nữa'),1,'answered commenter hears about the reply');
 assert.equal(await notified('classified_comment','Mình còn 1 cái nữa'),1,'poster hears about the comment');
 assert.equal(await notified('classified_reply','Cảm ơn bạn'),1);
 assert.equal(await notified('classified_comment','Cảm ơn bạn'),0,'poster is never told about their own reply');
 // Reactions notify the poster once per colleague and post, however often the reaction changes; own reactions never do.
 const since=new Date(before-1000).toISOString();
 const reactNotes=async()=>(await db.query('SELECT count(*)::int AS n FROM "CustomerNotification" WHERE kind=$1 AND "createdAt">$2 AND body=$3',['classified_reaction',since,p.title.slice(0,50)])).rows[0].n;
 assert.equal(await reactNotes(),2,'B changed reaction several times and C reacted once: one notification each');
 await ok(c,item+'/like','POST',{reaction:'wow'});
 await ok(a,item+'/like','POST',{reaction:'haha'});
 assert.equal(await reactNotes(),2,'C swapping reaction adds nothing, the poster reacting to their own post adds none');
 const who=(await ok(a,item+'/reactions')).reactions;
 assert.equal(who.length,2);assert.ok(who.every(x=>typeof x.author==='string'&&['heart','haha','wow','sad'].includes(x.reaction)));assert.equal(who.filter(x=>x.own).length,1);
 assert.equal((await call(null,item+'/reactions')).status,401);
 // Mentions: @[Full name] pings colleagues already in the post, once, and never the author.
 const ping=await ok(b,item+'/comments','POST',{body:'Nhờ @[QA second] xem giúp mình'});
 assert.equal(await notified('classified_mention','Nhờ @QA second'),1,'only people not already told by comment/reply are pinged, never the author');
 assert.equal(await notified('classified_comment','Nhờ @QA second'),1);
 const cNotes=(await ok(c,'/commerce/notifications')).items;
 assert.ok(cNotes.some(n=>n.kind==='classified_mention'&&n.href===`/rao-vat?post=${p.id}&comment=${ping.id}`));
 const bNotes=(await ok(b,'/commerce/notifications')).items;
 assert.ok(bNotes.some(n=>n.kind==='classified_reply'&&n.href===`/rao-vat?post=${p.id}&comment=${answer.id}`));
 const aNotes=(await ok(a,'/commerce/notifications')).items;
 assert.ok(aNotes.some(n=>n.kind==='classified_reaction'&&n.href===`/rao-vat?post=${p.id}`));
 // Two colleagues with the same name appear on the same post. An explicit reference picks one.
 const duplicateName = 'QA đồng tên';
 const bProfile = await ok(b, '/commerce/profile'), cProfile = await ok(c, '/commerce/profile');
 for (const person of [bProfile, cProfile]) await db.query('UPDATE "Customer" SET name=$1 WHERE id=$2', [duplicateName, person.id]);
 const dupPost = await ok(a,route,'POST',{...draft,title:'QA identical names '+randomUUID(),requestId:randomUUID()});
 const dupUrl = route+'/'+dupPost.id;
 await ok(b,dupUrl+'/like','POST');
 const duplicateTitle = await ok(a,route,'POST',{...draft,title:dupPost.title,requestId:randomUUID()});
 const otherUrl=route+'/'+duplicateTitle.id;
 const sameReactions=await Promise.all([ok(b,otherUrl+'/like','POST',{desiredReaction:'heart'}),ok(b,otherUrl+'/like','POST',{desiredReaction:'heart'})]);
 assert.ok(sameReactions.every(x=>x.reaction==='heart'&&x.likeCount===1));
 await ok(c,dupUrl+'/like','POST',{desiredReaction:'heart'});
 const byPost=async id=>(await db.query('SELECT count(*)::int AS n FROM "CustomerNotification" WHERE kind=$1 AND href=$2',['classified_reaction','/rao-vat?post='+id])).rows[0].n;
 assert.equal(await byPost(dupPost.id),2,'same name, distinct customer IDs');
 assert.equal(await byPost(duplicateTitle.id),1,'same title, distinct post IDs');
 await ok(b,otherUrl+'/like','POST',{desiredReaction:'wow'});
 const sameRemovals=await Promise.all([ok(b,otherUrl+'/like','POST',{desiredReaction:null}),ok(b,otherUrl+'/like','POST',{desiredReaction:null})]);
 assert.ok(sameRemovals.every(x=>x.reaction===null&&x.likeCount===0));
 await ok(b,otherUrl+'/like','POST',{desiredReaction:'heart'});
 assert.equal(await byPost(duplicateTitle.id),1,'remove, readd and swap never duplicate notification');
 assert.equal((await call(b,otherUrl+'/like','POST',{desiredReaction:'bad'})).status,400);
 await ok(a,otherUrl+'/delete','POST',{version:duplicateTitle.version});
 const cComment = await ok(c,dupUrl+'/comments','POST',{body:'C đã bình luận'});
 const choice = (await ok(b,dupUrl+'/reactions')).reactions.find(row => row.own);
 assert.notEqual(choice.mentionRef, cComment.mentionRef);
 const explicit = await ok(a,dupUrl+'/comments','POST',{body:'Chọn một @[QA đồng tên]',mentionRefs:[choice.mentionRef]});
 const legacy = await ok(a,dupUrl+'/comments','POST',{body:'Nhập tay @[QA đồng tên]'});
 const both = await ok(a,dupUrl+'/comments','POST',{body:'Hai bạn @[QA đồng tên] @[QA đồng tên]',mentionRefs:[choice.mentionRef,cComment.mentionRef]});
 const whoGot = async (token, commentId) => (await ok(token,'/commerce/notifications')).items.some(n=>n.kind==='classified_mention'&&n.href===`/rao-vat?post=${dupPost.id}&comment=${commentId}`);
 assert.deepEqual(await Promise.all([b,c].map(token=>whoGot(token,explicit.id))),[true,false]);
 assert.deepEqual(await Promise.all([b,c].map(token=>whoGot(token,legacy.id))),[false,false]);
 assert.deepEqual(await Promise.all([b,c].map(token=>whoGot(token,both.id))),[true,true]);
 for (const person of [bProfile, cProfile]) await db.query('UPDATE "Customer" SET name=$1 WHERE id=$2',[person.name,person.id]);
 await ok(a,dupUrl+'/finish','POST',{version:dupPost.version});
 assert.equal((await ok(a,dupUrl)).ended,true);
 assert.equal((await call(b,dupUrl)).status,404,'only the poster can open an archived notification target');
 assert.equal((await ok(a,route)).entries.some(row=>row.id===dupPost.id),false,'ended listings remain out of the feed');
 assert.ok((await ok(a,dupUrl+'/comments?focus='+explicit.id)).comments.some(row=>row.id===explicit.id));
 await db.query(`UPDATE "ClassifiedPost" SET "endedAt"=NULL,"createdAt"=(CURRENT_TIMESTAMP AT TIME ZONE 'UTC')-interval '8 days',"expiresAt"=(CURRENT_TIMESTAMP AT TIME ZONE 'UTC')-interval '1 minute' WHERE id=$1`,[dupPost.id]);
 assert.equal((await ok(a,dupUrl)).expired,true);
 assert.equal((await call(c,dupUrl)).status,404);
 const ping2=await ok(b,item+'/comments','POST',{body:'Gửi @[Người lạ không tồn tại] và @[a'});
 assert.equal(await notified('classified_mention','Người lạ'),0);
 for(const x of [ping,ping2]) await ok(a,item+'/comments/'+x.id+'/delete','POST');
 assert.equal((await call(c,item+'/comments/'+reply.id+'/delete','POST')).status,404);
 await ok(a,item+'/comments/'+reply.id+'/delete','POST');
 assert.equal((await ok(a,item+'/comments')).comments.length,0,'replies go with their comment');
 assert.equal((await call(b,item+'/comments/'+reply.id+'/like','POST')).status,404);
 assert.equal((await call(b,item+'/comments/'+reply.id+'/delete','POST')).status,404);
 // Lost acknowledgement: the first request commits, and the same intent can be replayed.
 // A reply targets the original comment even when nested replies flatten to a root.
 const retryRootKey=randomUUID();
 const retryRoot=await ok(b,item+'/comments','POST',{body:'QA retry root',requestId:retryRootKey});
 const retryInput={body:'QA retry @[QA second]',parentId:retryRoot.id,mentionRefs:[(await ok(b,item+'/reactions')).reactions.find(r=>r.author==='QA second').mentionRef],requestId:randomUUID()};
 const first=await ok(a,item+'/comments','POST',retryInput);
 const replays=await Promise.all([ok(a,item+'/comments','POST',retryInput),ok(a,item+'/comments','POST',retryInput)]);
 assert.ok(replays.every(row=>row.id===first.id),'same committed response; no duplicate reply');
 assert.equal(first.parentId,retryRoot.id);
 assert.match(first.id,/^[A-Za-z0-9_-]{1,64}$/);
 const retryHref=`/rao-vat?post=${p.id}&comment=${first.id}`;
 const notes=async()=> (await db.query('SELECT kind,count(*)::int AS n FROM "CustomerNotification" WHERE href=$1 GROUP BY kind ORDER BY kind',[retryHref])).rows;
 assert.deepEqual(await notes(),[{kind:'classified_mention',n:1},{kind:'classified_reply',n:1}]);
 assert.equal((await ok(a,item+'/comments?focus='+first.id)).comments.filter(row=>row.id===first.id).length,1);
 for(const change of [{body:'Changed'},{parentId:first.id},{mentionRefs:[]}]) assert.equal((await call(a,item+'/comments','POST',{...retryInput,...change})).status,409);
 assert.equal((await call(a,item+'/comments','POST',{...retryInput,requestId:'short'})).status,400);
 const newIntent={...retryInput,requestId:randomUUID()};
 const [separate,concurrent]=await Promise.all([ok(a,item+'/comments','POST',newIntent),ok(a,item+'/comments','POST',newIntent)]);
 assert.notEqual(separate.id,first.id,'intentional same text is not deduplicated');
 assert.equal(separate.id,concurrent.id,'two simultaneous initial sends create exactly one reply');
 assert.equal((await db.query('SELECT count(*)::int AS n FROM "CustomerNotification" WHERE href=$1',[`/rao-vat?post=${p.id}&comment=${separate.id}`])).rows[0].n,2);
 const otherActor=await ok(c,item+'/comments','POST',{...retryInput});
 assert.notEqual(otherActor.id,first.id,'key scoped to authenticated author');
 const oldClient=await ok(a,item+'/comments','POST',{body:'legacy reply',parentId:first.id});
 assert.equal(oldClient.parentId,retryRoot.id,'legacy client can reply to a keyed comment');
 await ok(a,item+'/comments/'+first.id+'/delete','POST');
 assert.equal((await call(a,item+'/comments','POST',retryInput)).status,409,'deleted comment cannot be resurrected');
 assert.deepEqual(await notes(),[{kind:'classified_mention',n:1},{kind:'classified_reply',n:1}]);
 await ok(a,item+'/comments/'+retryRoot.id+'/delete','POST');
 assert.equal((await ok(a,item+'/comments')).comments.length,0);
 const oldPost=await ok(a,route,'POST',{...draft,title:'Old thread '+randomUUID(),requestId:randomUUID()});
 const oldItem=route+'/'+oldPost.id;
 const oldRoot=await ok(b,oldItem+'/comments','POST',{body:'Old root',requestId:retryRootKey});
 assert.notEqual(oldRoot.id,retryRoot.id,'key is scoped to the post');
 const oldChild=await ok(c,oldItem+'/comments','POST',{body:'Old reply',parentId:oldRoot.id});
 const actorId=(await ok(a,'/commerce/profile')).id;
 await db.query(`INSERT INTO "ClassifiedComment"(id,"postId","authorId",body,"createdAt")
   SELECT $1||'-'||n,$1,$2,'Newer comments',(CURRENT_TIMESTAMP AT TIME ZONE 'UTC')+interval '1 minute'
   FROM generate_series(1,200) AS n`,[oldPost.id,actorId]);
 const ordinary=await ok(a,oldItem+'/comments');
 assert.equal(ordinary.comments.length,200);
 assert.equal(ordinary.commentCount,202);
 assert.ok(!ordinary.comments.some(row=>row.id===oldChild.id));
 const focusResult=await ok(a,oldItem+'/comments?focus='+oldChild.id);
 assert.equal(focusResult.commentCount,202);
 assert.deepEqual(focusResult.comments.slice(0,2).map(row=>row.id),[oldRoot.id,oldChild.id]);
 const oldLikePath=oldItem+'/comments/'+oldChild.id+'/like';
 await ok(a,oldLikePath,'POST',{desiredLiked:true});
 assert.equal((await ok(a,oldItem+'/comments?focus='+oldChild.id)).comments.find(row=>row.id===oldChild.id).liked,true);
 assert.equal((await ok(a,oldLikePath,'POST',{desiredLiked:true})).likeCount,1);
 await ok(a,oldLikePath,'POST',{desiredLiked:false});
 assert.equal((await ok(a,oldItem+'/comments?focus='+oldChild.id)).comments.find(row=>row.id===oldChild.id).liked,false);
 const foreignFocus=await ok(a,oldItem+'/comments?focus='+reply.id);
 assert.equal(foreignFocus.comments.length,200,'another post cannot be exposed');
 assert.equal(foreignFocus.commentCount,202);
 assert.equal((await call(a,oldItem+'/comments?focus=bad%20id')).status,400);
 const intent={body:'One more comment after capped window',requestId:randomUUID()};
 const extra=await ok(b,oldItem+'/comments','POST',intent);
 assert.equal(extra.commentCount,203);
 const replay=await ok(b,oldItem+'/comments','POST',intent);
 assert.equal(replay.id,extra.id);assert.equal(replay.commentCount,203);
 const removed=await ok(b,oldItem+'/comments/'+oldRoot.id+'/delete','POST');
 assert.equal(removed.commentCount,201,'deleting the old root also deletes its child outside the window');
 const after=await ok(b,oldItem+'/comments?focus='+oldRoot.id);
 assert.equal(after.commentCount,201);assert.ok(!after.comments.some(row=>row.id===oldRoot.id||row.id===oldChild.id));
 assert.equal((await ok(a,oldItem)).commentCount,201);
 assert.equal((await ok(a,oldItem+'/comments/'+extra.id+'/delete','POST')).commentCount,200);
 // Force the historical race: reply inserted, notification blocked; root deletion must wait for the same post lock.
 const concurrentRoot=await ok(b,oldItem+'/comments','POST',{body:'Concurrent root',requestId:randomUUID()});
 const gate=new Client({connectionString:database.href});await gate.connect();await gate.query('BEGIN');
 await gate.query('LOCK TABLE "CustomerNotification" IN SHARE MODE');
 const pendingReply=call(c,oldItem+'/comments','POST',{body:'Concurrent reply',parentId:concurrentRoot.id,requestId:randomUUID()});
 let pendingDelete;
 const waitLock=async sql=>{
  for(let i=0;i<50;i++){if(Number((await gate.query(sql)).rows[0].count)>0)return true;await new Promise(r=>setTimeout(r,50));}
  return false;
 };
 try {
  assert.ok(await waitLock("SELECT count(*) FROM pg_locks l JOIN pg_class c ON c.oid=l.relation WHERE c.relname='CustomerNotification' AND NOT granted"));
  pendingDelete=call(a,oldItem+'/comments/'+concurrentRoot.id+'/delete','POST');
  assert.ok(await waitLock("SELECT count(*) FROM pg_locks WHERE locktype='advisory' AND NOT granted"),'root deletion must serialize with reply');
 } finally { await gate.query('COMMIT');await gate.end(); }
 const replyResult=await pendingReply, deleteResult=await pendingDelete;
 assert.equal(replyResult.status,201);assert.equal(deleteResult.status,201);
 assert.ok((await db.query('SELECT "deletedAt" FROM "ClassifiedComment" WHERE id=$1',[replyResult.data.id])).rows[0].deletedAt);
 assert.equal((await ok(a,oldItem+'/comments')).commentCount,200);
 console.log('PASS authoritative comment total across capped/focused reads, same-key replay and cascading deletion');
 await ok(a,oldItem+'/delete','POST',{version:oldPost.version});
 assert.equal((await call(a,item+'/report','POST',{reason:'Tin trùng lặp'})).status,404);
 assert.equal((await call(b,item+'/report','POST',{reason:'bogus'})).status,400);
 await Promise.all([ok(b,item+'/report','POST',{reason:'Tin trùng lặp'}),ok(b,item+'/report','POST',{reason:'Tin trùng lặp'})]);
 assert.equal((await ok(b,route)).entries.some(x=>x.id===p.id),false);
 assert.equal((await ok(b,route)).hiddenCount,1);
 assert.equal((await call(b,item)).status,404,'exact link must not bypass reader hide');
 assert.equal((await ok(c,route)).entries.some(x=>x.id===p.id),true);
 assert.equal((await call(b,'/admin/classifieds/reports')).status,401);
 assert.equal((await ok(b,item+'/operation-state')).hidden,true);
 assert.equal((await ok(b,route+'/hidden-state')).hiddenCount,1);
 await ok(b,route+'/restore','POST');
 assert.equal((await ok(b,item+'/operation-state')).hidden,false);
 assert.equal((await ok(b,route+'/hidden-state')).hiddenCount,0);
 assert.equal((await ok(b,route)).entries.some(x=>x.id===p.id),true);
 const {rows:[report]}=await db.query('SELECT count(*)::int AS count FROM "ClassifiedReport" WHERE "postId"=$1 AND "hiddenAt" IS NULL',[p.id]);
 assert.equal(report.count,1);
 // Photos: owner-only upload, content sniffing, four at most, links tied to the viewer, gone with the post.

 assert.equal((await upload(b,item+'/images',png)).status,404,'only the poster adds photos');
 assert.equal((await upload(null,item+'/images',png)).status,401);
 assert.equal((await upload(a,item+'/images',null)).status,400,'file required');
 assert.equal((await upload(a,item+'/images',Buffer.from('<html>not an image</html>'),'x.png')).status,400,'content must be a real image');
 assert.equal((await upload(a,item+'/images',Buffer.alloc(5*1024*1024+1,1))).status,413,'size limit');
 const photoKey=randomUUID(),photoPath=item+'/images?requestId='+photoKey;
 const shots=[];for(let i=0;i<4;i++){const r=await upload(a,i===0?photoPath:item+'/images',png);assert.equal(r.status,201,JSON.stringify(r));shots.push(r.data);}
 const photoRead=item+'/images/requests/'+photoKey;
 assert.equal((await ok(a,photoRead)).image.id,shots[0].id);
 assert.deepEqual(await ok(b,photoRead),{image:null,removed:false});
 const repeats=await Promise.all([upload(a,photoPath,png),upload(a,photoPath,png)]);
 assert.ok(repeats.every(r=>r.status===201&&r.data.id===shots[0].id),'same upload key stays idempotent even at capacity');
 assert.equal((await upload(a,photoPath+'&replace='+shots[1].id,png)).status,409,'one key cannot replace a different slot');
 assert.equal((await upload(a,item+'/images',png)).status,429,'fifth photo is refused');
 // A failed replacement must leave the original signed image usable, even at capacity.
 const target = item+'/images?replace='+encodeURIComponent(shots[2].id);
 assert.equal((await upload(b,target,png)).status,404);
 assert.equal((await upload(a,target,Buffer.from('invalid image bytes'))).status,400);
 assert.equal((await fetchImage(shots[2].url)).status,200);
 assert.equal((await upload(a,item+'/images?replace=missing-image',png)).status,404);
 assert.equal((await fetchImage(shots[2].url)).status,200);
 const swap=await upload(a,target,png);
 assert.equal(swap.status,201,JSON.stringify(swap));
 assert.notEqual(swap.data.id,shots[2].id);
 assert.equal((await fetchImage(swap.data.url)).status,200);
 assert.equal((await fetchImage(shots[2].url)).status,404);
 assert.equal((await upload(a,target,png)).status,404,'stale retry never replaces another slot');
 const asOwner=(await ok(a,route)).mine.find(x=>x.id===p.id);assert.equal(asOwner.images.length,4);assert.ok(asOwner.images.some(image=>image.id===swap.data.id));
 const asB=(await ok(b,route)).entries.find(x=>x.id===p.id);assert.equal(asB.images.length,4);
 assert.notEqual(asB.images[0].url,asOwner.images[0].url,'links are per viewer');
 await ok(b,item+'/report','POST',{reason:'Tin trùng lặp'});
 assert.equal((await fetchImage(asB.images[0].url)).status,404,'viewer report revokes old signed link');
 assert.equal((await fetchImage(asOwner.images[0].url)).status,200,'another viewer remains unaffected');
 await ok(b,route+'/restore','POST');
 assert.equal((await fetchImage(asB.images[0].url)).status,200,'restored visibility restores the still-valid link');
 const served=await fetchImage(asB.images[0].url);
 assert.match(served.headers.get('cache-control') ?? '', /\bno-store\b/i, 'a browser must check image availability again after moderation or replacement');
 assert.equal(served.status,200);assert.equal(served.headers.get('content-type'),'image/png');assert.deepEqual(Buffer.from(await served.arrayBuffer()),png);
 assert.equal((await fetchImage(asB.images[0].url.replace(/s=(.)/, (_,first)=>first==='x'?'s=y':'s=x'))).status,404,'tampered signature');
 assert.equal((await fetchImage(asB.images[0].url.replace(/b=\d+/,'b=1'))).status,404,'expired bucket');
 assert.equal((await fetchImage(asB.images[0].url.replace(/c=[^&]+/,'c=someone-else'))).status,404,'link is bound to its viewer');
 assert.equal((await fetchImage('/commerce/classifieds/images/'+shots[0].id)).status,404,'bare id is not a link');
 assert.equal((await call(b,item+'/images/'+shots[0].id+'/delete','POST')).status,404,'only the poster removes photos');
 await ok(a,item+'/images/'+shots[0].id+'/delete','POST');
 assert.deepEqual(await ok(a,photoRead),{image:null,removed:true});
 assert.equal((await upload(a,photoPath,png)).status,409,'deleted image cannot be resurrected by a replay');
 assert.equal((await fetchImage(asOwner.images.find(image=>image.id===shots[0].id).url)).status,404,'removed photo stops loading');
 assert.equal((await ok(a,route)).mine.find(x=>x.id===p.id).images.length,3);
 assert.equal((await upload(a,item+'/images',png)).status,201,'a freed slot can be used again');
 // Concurrent edits have a single winner.
 const edits=await Promise.all([call(a,item,'PATCH',update),call(a,item,'PATCH',{...update,title:'Other update'})]);
 assert.deepEqual(edits.map(x=>x.status).sort(),[200,409]);
 let mine=(await ok(a,route)).mine.find(x=>x.id===p.id);
 assert.equal(mine.until,p.until,'edit must not renew');
 assert.equal((await call(a,item+'/renew','POST',{version:mine.version})).status,409,'cannot renew active');
 await ok(a,item+'/finish','POST',{version:mine.version});
 assert.equal((await ok(c,route)).entries.some(x=>x.id===p.id),false);
 mine=(await ok(a,route)).mine.find(x=>x.id===p.id);assert.ok(mine.expired);
 assert.equal((await call(a,item,'PATCH',{...update,version:mine.version})).status,409,'archive cannot be edited');
 assert.equal((await upload(a,item+'/images',png)).status,404,'archive cannot add a photo');
 assert.equal((await call(a,item+'/images/'+mine.images[0].id+'/delete','POST')).status,404,'archive cannot remove a photo');
 assert.equal((await call(b,item+'/reactions')).status,404);
 assert.ok(Array.isArray((await ok(a,item+'/reactions')).reactions),'owner can read archived reactions');
 assert.equal((await fetchImage((await ok(a,item)).images[0].url)).status,200,'owner can read archived photos');
 assert.equal((await fetchImage(asB.images[1].url)).status,404,'old nonowner link revoked on closure');
 await ok(a,item+'/renew','POST',{version:mine.version});
 assert.equal((await ok(c,route)).entries.some(x=>x.id===p.id),true);
 // Simulate server time passing using only the disposable fixture row.
 await db.query('UPDATE "ClassifiedPost" SET "createdAt"=(CURRENT_TIMESTAMP AT TIME ZONE \'UTC\')-INTERVAL \'8 days\', "expiresAt"=(CURRENT_TIMESTAMP AT TIME ZONE \'UTC\')-INTERVAL \'1 second\' WHERE id=$1',[p.id]);
 assert.equal((await ok(b,route)).entries.some(x=>x.id===p.id),false);
 mine=(await ok(a,route)).mine.find(x=>x.id===p.id);assert.ok(mine.expired);
 await ok(a,item+'/renew','POST',{version:mine.version});
 mine=(await ok(a,route)).mine.find(x=>x.id===p.id);assert.equal(mine.expired,false);
 // Inspect the actual files in the local fixture, not just the signed HTTP endpoint.
 const activePhotos=async()=> (await db.query('SELECT path FROM "ClassifiedImage" WHERE "postId"=$1 AND "deletedAt" IS NULL',[p.id])).rows;
 const files=(await activePhotos()).map(({path})=>{
  assert.match(path,/^uploads\/classifieds\/[a-f0-9]{32}\/[a-f0-9-]{36}\.png$/);
  return join(process.env.CLASSIFIED_IMAGES_ROOT || 'uploads/classifieds',path.slice('uploads/classifieds/'.length));
 });
 assert.equal(files.length,4);
 assert.equal((await call(a,item+'/delete','POST',{version:mine.version-1})).status,409);
 for(const file of files) assert.ok((await stat(file)).isFile());
 await ok(a,item+'/delete','POST',{version:mine.version});
 for(const file of files) await assert.rejects(stat(file),{code:'ENOENT'},'owner deletion must unlink every photo');
 assert.equal((await activePhotos()).length,0);
 console.log('Owner deletion: four physical files removed, stale delete preserved them');
 assert.equal((await ok(a,route)).mine.some(x=>x.id===p.id),false);
 assert.equal((await call(a,item)).status,404,'exact link must not expose deleted posts');
 assert.equal((await ok(b,route)).entries.some(x=>x.id===p.id),false);
 const {rows:[deleted]}=await db.query('SELECT "deletedAt" FROM "ClassifiedPost" WHERE id=$1',[p.id]);assert.ok(deleted.deletedAt);
 assert.equal((await fetchImage(asB.images[1].url)).status,404,'photos of a deleted post stop loading');
 const {rows:[reports]}=await db.query('SELECT count(*)::int AS count FROM "ClassifiedReport" WHERE "postId"=$1',[p.id]);assert.equal(reports.count,1);
 // An upload that loses the race must also clean up its staged file.
 const racePost=await ok(a,route,'POST',{...draft,title:'QA photo race',requestId:randomUUID()});
 const raceRoute=route+'/'+racePost.id;
 assert.equal((await upload(a,raceRoute+'/images',png)).status,201);
 const [adding,deleting]=await Promise.all([
  upload(a,raceRoute+'/images',png),
  call(a,raceRoute+'/delete','POST',{version:racePost.version}),
 ]);
 assert.ok([201,404].includes(adding.status));
 assert.equal(deleting.status,201);
 const folder=createHash('sha256').update(racePost.id).digest('hex').slice(0,32);
 assert.deepEqual(await readdir(join(process.env.CLASSIFIED_IMAGES_ROOT || 'uploads/classifieds',folder)),[]);
 console.log('Concurrent upload and owner deletion: no files left');
 await ok(a,'/commerce/logout','POST');assert.equal((await call(a)).status,401);
 // PostgreSQL stores Prisma timestamps without timezone; use UTC explicitly.
 const expiredSession=await db.query('UPDATE "CustomerSession" SET "expiresAt"=(CURRENT_TIMESTAMP AT TIME ZONE \'UTC\')-INTERVAL \'1 minute\' WHERE hash=$1',[createHash('sha256').update(c).digest('hex')]);
 assert.equal(expiredSession.rowCount,1);
 assert.equal((await call(c)).status,401,'expired customer session');
 if(process.env.DOP_CLASSIFIEDS_ADMIN_EMAIL && process.env.DOP_CLASSIFIEDS_ADMIN_PASSWORD){
  const admin=await ok(null,'/auth/login','POST',{email:process.env.DOP_CLASSIFIEDS_ADMIN_EMAIL,password:process.env.DOP_CLASSIFIEDS_ADMIN_PASSWORD});
  assert.equal((await call(b,'/admin/classifieds')).status,401,'customer cannot review moderation');
  if(process.env.DOP_CLASSIFIEDS_DENIED_EMAIL && process.env.DOP_CLASSIFIEDS_DENIED_PASSWORD){
   const denied=await ok(null,'/auth/login','POST',{email:process.env.DOP_CLASSIFIEDS_DENIED_EMAIL,password:process.env.DOP_CLASSIFIEDS_DENIED_PASSWORD});
   assert.equal((await call(denied.accessToken,'/admin/classifieds')).status,403,'staff role cannot review reports');
   assert.equal((await call(denied.accessToken,'/admin/classifieds/'+p.id+'/restore','POST')).status,403,'staff role cannot restore');
  }
  const review=await ok(admin.accessToken,'/admin/classifieds/reports?page=1');
  assert.ok(review.some(r=>r.postId===p.id&&r.reason==='Tin trùng lặp'));
  assert.equal((await call(admin.accessToken,'/admin/classifieds/'+p.id+'/restore','POST')).status,409,'owner deletion stays final');
  // All slot-increasing operations share the owner's lock, including the admin restore.
  const target=await ok(b,route,'POST',{...draft,title:'QA cap restore '+randomUUID(),requestId:randomUUID()});
  const targetRoute=route+'/'+target.id, adminRoute='/admin/classifieds/'+target.id;
  const expired=await ok(b,route,'POST',{...draft,title:'QA expired restore '+randomUUID(),requestId:randomUUID()});
  const expiredRoute=route+'/'+expired.id, expiredAdmin='/admin/classifieds/'+expired.id;
  const photo=await upload(b,targetRoute+'/images',png);
  assert.equal(photo.status,201);
  const viewer=await customer('QA photo viewer');
  const viewerPhoto=(await ok(viewer,targetRoute)).images[0].url;
  assert.equal((await fetchImage(viewerPhoto)).status,200);
  assert.equal((await call(admin.accessToken,adminRoute+'/remove','POST',{})).status,400);
  assert.equal((await call(admin.accessToken,adminRoute+'/remove','POST',{version:target.version+1})).status,409);
  assert.equal((await ok(b,targetRoute)).version,target.version);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM "AuditLog" WHERE action=$1',['CLASSIFIED_REMOVED:'+target.id])).rows[0].n,0);
  assert.ok(!(await ok(b,'/commerce/notifications')).items.some(n=>n.kind==='classified_removed'&&n.body.includes(target.title.slice(0,60))));
  await ok(admin.accessToken,adminRoute+'/remove','POST',{version:target.version});
  assert.equal((await call(admin.accessToken,adminRoute+'/remove','POST',{version:target.version})).status,404);
  assert.equal((await fetchImage(viewerPhoto)).status,404,'moderation hides the existing photo link');
  await ok(admin.accessToken,expiredAdmin+'/remove','POST',{version:expired.version});
  await db.query(`UPDATE "ClassifiedPost" SET "createdAt"='2000-01-01', "expiresAt"='2000-01-08' WHERE id=$1`,[expired.id]);
  const slots=[];
  for(let i=0;i<9;i++) slots.push(await ok(b,route,'POST',{...draft,title:'QA cap slot '+i,requestId:randomUUID()}));
  const tenth={...draft,title:'QA tenth '+randomUUID(),requestId:randomUUID()};
  const [x,y]=await Promise.all([ok(b,route,'POST',tenth),ok(b,route,'POST',tenth)]);
  assert.equal(x.id,y.id,'two concurrent retries must return the same tenth listing');slots.push(x);
  assert.equal((await call(b,route,'POST',{...draft,requestId:randomUUID()})).status,429);
  assert.equal((await call(admin.accessToken,adminRoute+'/restore','POST')).status,429);
  assert.equal((await call(b,targetRoute)).status,404,'blocked restore must not expose a listing');
  // Expired history can be restored while all ten active slots are full.
  assert.deepEqual(await ok(admin.accessToken,expiredAdmin+'/restore','POST'),{ok:true,status:'expired'});
  const history=await ok(b,expiredRoute);
  assert.ok(history.expired);
  assert.equal((await call(b,expiredRoute+'/renew','POST',{version:history.version})).status,429);
  await ok(b,route+'/'+x.id+'/finish','POST',{version:x.version});
  const restores=await Promise.all([call(admin.accessToken,adminRoute+'/restore','POST'),call(admin.accessToken,adminRoute+'/restore','POST')]);
  assert.deepEqual(restores.map(r=>r.status).sort(),[201,404]);
  const visibleAgain=await ok(viewer,targetRoute);
  assert.equal(visibleAgain.images[0].id,photo.data.id);
  assert.equal((await fetchImage(visibleAgain.images[0].url)).status,200,'restore preserves the photo');
  const restored=await ok(b,targetRoute);assert.equal(restored.expired,false);
  const {rows:[audit]}=await db.query('SELECT count(*)::int AS n FROM "AuditLog" WHERE action=$1',['CLASSIFIED_RESTORED:'+target.id]);
  assert.equal(audit.n,1,'one audit for the successful restore');
  const notices=(await ok(b,'/commerce/notifications')).items.filter(n=>n.kind==='classified_restored'&&n.body.includes(target.title.slice(0,60)));
  assert.equal(notices.length,1,'no notification for a blocked or duplicate restore');
  await ok(b,targetRoute+'/delete','POST',{version:restored.version});
  await ok(b,expiredRoute+'/delete','POST',{version:history.version});
  for(const slot of slots){
   const current=await ok(b,route+'/'+slot.id);
   await ok(b,route+'/'+slot.id+'/delete','POST',{version:current.version});
  }
  console.log('Classifieds ten-active limit and concurrent idempotency: passed');
  for (const state of ['active','expired','ended']) {
   const post=await ok(b,route,'POST',{...draft,title:'QA restore '+state+' '+randomUUID(),requestId:randomUUID()});
   const listing=route+'/'+post.id, staffRoute='/admin/classifieds/'+post.id;
   if(state==='ended') await ok(b,listing+'/finish','POST',{version:post.version});
   await ok(admin.accessToken,staffRoute+'/remove','POST',{version:(await ok(b,listing)).version});
   assert.equal((await call(b,listing)).status,404);
   if(state==='expired') await db.query("UPDATE \"ClassifiedPost\" SET \"createdAt\"='2000-01-01', \"expiresAt\"='2000-01-08' WHERE id=$1",[post.id]);
   const lifetime=async()=>(await db.query('SELECT "expiresAt","endedAt","deletedAt" FROM "ClassifiedPost" WHERE id=$1',[post.id])).rows[0];
   const before=await lifetime();
   const results=await Promise.all(Array.from({length:state==='active'?2:1},()=>call(admin.accessToken,staffRoute+'/restore','POST')));
   const saved=results.find(r=>r.status===201);
   assert.deepEqual(saved?.data,{ok:true,status:state});
   if(state==='active')assert.deepEqual(results.map(r=>r.status).sort(),[201,404]);
   assert.deepEqual(await lifetime(),{...before,deletedAt:null});
   assert.equal((await call(b,listing)).status,200,'owner can read restored history');
   assert.equal((await ok(b,route)).entries.some(row=>row.id===post.id),state==='active');
   const restoreNotes=(await ok(b,'/commerce/notifications')).items.filter(n=>n.kind==='classified_restored'&&n.body.includes(post.title.slice(0,60)));
   assert.equal(restoreNotes.length,1);
   assert.equal(restoreNotes[0].title,state==='active'?'Tin rao vặt đã hiện lại':'Đã hoàn tác gỡ tin rao vặt');
   if(state!=='active')assert.ok(restoreNotes[0].body.includes(state==='ended'?'đã kết thúc':'đã hết hạn'));
  }
 } else console.log('Authorized staff report review not tested (optional QA staff credentials absent).');
 console.log('Classifieds PostgreSQL integration: passed');
} finally { await db.end(); }
