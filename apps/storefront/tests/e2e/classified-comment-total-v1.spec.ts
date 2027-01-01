import { expect, test } from '@playwright/test';
import {captureButtonSize,expectButtonSize,mockVisualApi,expectDialogCTA,semanticColor} from './visualFixture';
import type { Classified, ClassifiedComment } from '../../src/services/classifieds';

for(const width of [320,390])test('V1 classified owner reviews destructive choices in one modal before writing '+width,async({page})=>{
  const now=Date.now();
  const post:Classified={id:'qa-delete',title:'Tin thử của tôi',type:'Chia sẻ',body:'Nội dung QA',contact:'Nhắn trong bình luận',detail:null,
    own:true,created:now,until:now+86400000,ended:false,expired:false,version:3,author:'QA',likeCount:0,commentCount:0,liked:false,
    reaction:null,reactions:{heart:0,haha:0,wow:0,sad:0},images:[]};
  let removed=false;const writes:unknown[]=[];
  let release!:()=>void;const pending=new Promise<void>(resolve=>release=resolve);
  await page.setViewportSize({width,height:844});await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','qa-board'));
  await page.route('**/api/**',async route=>{
    const {pathname}=new URL(route.request().url());
    if(pathname.endsWith('/qa-delete/delete')){writes.push(route.request().postDataJSON());await pending;removed=true;return route.fulfill({json:{ok:true}});}
    return route.fulfill({json:pathname.endsWith('/classifieds')?{entries:removed?[]:[post],mine:removed?[]:[post],hiddenCount:0}
      :pathname.endsWith('/profile')?{id:'qa',name:'QA'}:pathname.endsWith('/notifications')?{items:[],unreadCount:0}:[]});
  });
  await page.goto('/rao-vat?ui=v1');const card=page.locator('#cf-post-'+post.id);await expect(card).toBeVisible();if(width===320)await page.evaluate(()=>document.documentElement.style.fontSize='125%');
  await card.getByRole('button',{name:'Sửa',exact:true}).click();const form=page.locator('.cf-form');
  const title=form.getByLabel('Tiêu đề');await title.fill('Bản nháp chưa lưu');await form.getByRole('button',{name:'Hủy',exact:true}).click();
  const discard=page.getByRole('dialog',{name:'Bỏ các thay đổi?'});await expect(discard.getByRole('button',{name:'Sửa tiếp'})).toBeFocused();
  await expectDialogCTA(discard,'Sửa tiếp','danger-secondary');
  await page.keyboard.press('Escape');await expect(discard).toHaveCount(0);await expect(title).toHaveValue('Bản nháp chưa lưu');
  await form.getByRole('button',{name:'Hủy',exact:true}).click();await discard.getByRole('button',{name:'Bỏ thay đổi'}).click();await expect(form).toHaveCount(0);expect(writes).toHaveLength(0);
  async function ask(){await card.getByRole('button',{name:'Thêm thao tác'}).click();await card.getByRole('button',{name:'Xóa bài',exact:true}).click();}
  const confirm=page.getByRole('dialog',{name:'Xóa bài này?'});await ask();await expect(confirm.getByRole('button',{name:'Giữ lại'})).toBeFocused();
  await expectDialogCTA(confirm,'Xóa bài');
  await page.keyboard.press('Escape');await expect(confirm).toHaveCount(0);expect(writes).toHaveLength(0);
  await ask();await expect(confirm).toBeVisible();await page.mouse.click(3,3);await expect(confirm).toHaveCount(0);expect(writes).toHaveLength(0);
  await ask();try{
    // Measure the button's own state change after the intentional panel entrance.
    await expect(confirm).not.toHaveAttribute('data-dialog-preparing', /./);
    await expect(confirm).not.toHaveAttribute('data-dialog-motion', /./);
    const action=confirm.getByRole('button',{name:'Xóa bài',exact:true}),peer=confirm.getByRole('button',{name:'Giữ lại'}),size=await captureButtonSize(action),peerSize=await captureButtonSize(peer);
    await action.click();const waiting=confirm.getByRole('button',{name:'Đang xử lý…'});await expect(waiting).toBeDisabled();await expectButtonSize(waiting,size);await expectButtonSize(peer,peerSize);
    await expect(waiting).toHaveAttribute('aria-busy','true');
    await semanticColor(waiting,'background-color','--cta-primary-hover');
    await semanticColor(waiting,'color','--cta-primary-text');
    await expect(peer).toBeDisabled();await semanticColor(peer,'background-color','--cta-disabled-bg');
    const geometry=await waiting.evaluate(e=>{const copy=e.querySelector<HTMLElement>('.dop-action-copy'),r=e.getBoundingClientRect(),dialog=e.closest('dialog')?.getBoundingClientRect();return {height:r.height,width:r.width,copyWidth:copy?.clientWidth,copyScroll:copy?.scrollWidth,viewport:innerWidth,document:document.documentElement.scrollWidth,dialogWidth:dialog?.width,buttonX:r.x,dialogX:dialog?.x,buttonRight:r.right,dialogRight:dialog?.right}});
    expect(geometry.height,JSON.stringify(geometry)).toBeGreaterThanOrEqual(44);
    expect(geometry.copyScroll??0,JSON.stringify(geometry)).toBeLessThanOrEqual((geometry.copyWidth??0)+1);
    expect(geometry.buttonX,JSON.stringify(geometry)).toBeGreaterThanOrEqual(geometry.dialogX??0);
    expect(geometry.buttonRight,JSON.stringify(geometry)).toBeLessThanOrEqual(geometry.dialogRight??geometry.viewport);
    expect((geometry.dialogRight??0),JSON.stringify(geometry)).toBeLessThanOrEqual(geometry.viewport+1);
    await page.keyboard.press('Escape');await expect(confirm).toBeVisible();await page.mouse.click(3,3);await expect(confirm).toBeVisible();
    expect(writes).toEqual([{version:3}]);
  }finally{release();}
  await expect(card).toHaveCount(0);await expect(confirm).toHaveCount(0);expect(writes).toHaveLength(1);
});

for (const width of [390,1440]) test('V1 capped classified thread keeps the authoritative total and verifies lost deletion '+width, async ({page}, info)=>{
  const now=Date.now();
  const post:Classified={id:'qa-thread',title:'Tin QA có 202 bình luận',type:'Chia sẻ',body:'Nội dung QA',contact:'Nhắn trong bình luận',detail:null,
    own:true,created:now,until:now+86400000,ended:false,expired:false,version:1,author:'QA',likeCount:0,commentCount:202,liked:false,
    reaction:null,reactions:{heart:0,haha:0,wow:0,sad:0},images:[]};
  const item=(id:string,body:string,parentId:string|null=null,own=false):ClassifiedComment=>({id,body,parentId,author:'QA',own,created:now,likeCount:0,liked:false});
  const root=item('root','Bình luận gốc cũ'),child=item('child','Trả lời cũ',root.id);
  let comments=[root,child,...Array.from({length:200},(_,i)=>item('c-'+i,'Bình luận '+i))];
  let writes=0,deleteCalls=0,failFirst=true;const keys:string[]=[];
  await page.setViewportSize({width,height:900});await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','qa-board'));
  await page.route('**/api/**',async route=>{
    const {pathname,searchParams}=new URL(route.request().url());const method=route.request().method();
    if(pathname.endsWith('/qa-thread/comments')&&method==='GET'){
      const focus=searchParams.get('focus'),window=comments.slice(-200);
      for(const target of comments.filter(c=>c.id===focus || (c.id===comments.find(c=>c.id===focus)?.parentId))) if(!window.some(c=>c.id===target.id))window.unshift(target);
      return route.fulfill({json:{comments:window,commentCount:comments.length}});
    }
    if(pathname.endsWith('/qa-thread/comments')&&method==='POST'){
      const {requestId,body}=route.request().postDataJSON();keys.push(requestId);
      let created=comments.find(c=>c.id==='new');
      if(!created){created=item('new',body,null,true);comments.push(created);writes++;}
      if(failFirst){failFirst=false;return route.abort('failed');}
      return route.fulfill({json:{...created,commentCount:comments.length}});
    }
    if(pathname.endsWith('/qa-thread/comments/root/delete')){
      deleteCalls++;comments=comments.filter(c=>c.id!=='root'&&c.parentId!=='root');
      return route.abort('failed'); // server committed; acknowledgement is lost
    }
    if(pathname.endsWith('/qa-thread/comments/c-0/delete'))return route.abort('failed'); // not committed
    const current={...post,commentCount:comments.length};
    return route.fulfill({json:pathname.endsWith('/classifieds')?{entries:[current],mine:[current],hiddenCount:0}
      :pathname.endsWith('/classifieds/qa-thread')?current:pathname.endsWith('/profile')?{id:'qa',name:'QA'}:pathname.endsWith('/notifications')?{items:[],unreadCount:0}:[]});
  });
  await page.goto('/rao-vat?ui=v1');const card=page.locator('.cf-post').filter({has:page.getByRole('heading',{name:post.title,exact:true})});
  const total=card.locator('.cf-act--comment .cf-act-count');
  await expect(total).toHaveText('202');
  await card.locator('.cf-act--comment').click();await expect(card.locator('.cf-comment')).toHaveCount(200);await expect(total).toHaveText('202');
  await page.evaluate(()=>document.getElementById('cf-post-title-qa-thread')?.scrollIntoView({block:'start'}));
  await page.screenshot({path:info.outputPath('thread-'+width+'.png')});
  const composer=card.getByRole('combobox',{name:'Viết bình luận'});await composer.fill('Bình luận vừa gửi');
  await card.getByRole('button',{name:'Gửi bình luận'}).click();await expect(card.getByText('Chưa gửi được bình luận. Thử lại.')).toBeVisible();
  await card.getByRole('button',{name:'Gửi bình luận'}).click();await expect(total).toHaveText('203');expect(writes).toBe(1);expect(keys[0]).toBe(keys[1]);
  // Focus URL can pull old root and child in addition to the ordinary cap.
  await page.goto('/rao-vat?ui=v1&post=qa-thread&comment=child');
  await expect(page.locator('#cf-comment-child')).toBeFocused();await expect(page.locator('#cf-comment-root')).toBeVisible();await expect(total).toHaveText('203');
  await page.locator('#cf-comment-root').getByRole('button',{name:'Xóa',exact:true}).click();
  const confirm=page.getByRole('dialog',{name:'Xóa bình luận?'});await expect(confirm.getByRole('button',{name:'Hủy',exact:true})).toBeFocused();
  await expectDialogCTA(confirm,'Xóa');
  await page.keyboard.press('Escape');await expect(confirm).toHaveCount(0);expect(deleteCalls).toBe(0);
  await page.locator('#cf-comment-root').getByRole('button',{name:'Xóa',exact:true}).click();
  await confirm.getByRole('button',{name:'Xóa',exact:true}).click();
  await expect(page.locator('#cf-comment-root')).toHaveCount(0);await expect(page.locator('#cf-comment-child')).toHaveCount(0);await expect(total).toHaveText('201');
  await expect(card.getByText('Chưa xóa được bình luận. Thử lại.')).toHaveCount(0);expect(deleteCalls).toBe(1);
  await page.evaluate(()=>document.getElementById('cf-post-title-qa-thread')?.scrollIntoView({block:'start'}));
  await page.screenshot({path:info.outputPath('deleted-'+width+'.png')});
  // A failed-before-write deletion must remain visible; exact focus verifies it is still present.
  await page.locator('#cf-comment-c-1').waitFor();
  // c-0 may lie outside the refreshed 200-row window; load exact focus before trying it.
  await page.goto('/rao-vat?ui=v1&post=qa-thread&comment=c-0');
  await expect(page.locator('#cf-comment-c-0')).toBeFocused();
  await page.locator('#cf-comment-c-0').getByRole('button',{name:'Xóa',exact:true}).click();
  await expect(confirm).toBeVisible();
  await confirm.getByRole('button',{name:'Xóa',exact:true}).click();
  await expect(confirm.getByRole('alert')).toHaveText('Chưa xóa được bình luận. Thử lại.');
  await expect(page.locator('#cf-comment-c-0')).toHaveCount(1);await expect(total).toHaveText('201');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});

for (const width of [390,1440]) test('V1 reactions verify lost responses without replay '+width, async ({page})=>{
  const now=Date.now();
  const post:Classified={id:'qa-react',title:'Tin QA cảm xúc',type:'Chia sẻ',body:'Nội dung QA',contact:'Nhắn trong bình luận',detail:null,
    own:false,created:now,until:now+86400000,ended:false,expired:false,version:1,author:'QA',likeCount:0,commentCount:1,liked:false,
    reaction:null,reactions:{heart:0,haha:0,wow:0,sad:0},images:[]};
  const comment:ClassifiedComment={id:'older',body:'Bình luận cũ',parentId:null,author:'QA',own:false,created:now,likeCount:0,liked:false};
  let postWrites=0, commentWrites=0, postReads=0, commentReads=0, blockReads=false, blockWrites=false;
  await page.setViewportSize({width,height:900});await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','qa-board'));
  await page.route('**/api/**',async route=>{
    const {pathname,searchParams}=new URL(route.request().url());const method=route.request().method();
    if(pathname.endsWith('/qa-react/like')){
      const {desiredReaction}=route.request().postDataJSON();
      expect(desiredReaction).toBeDefined();postWrites++;
      if(blockWrites)return route.abort('failed');
      post.reaction=desiredReaction;post.liked=desiredReaction!==null;post.likeCount=Number(post.liked);
      post.reactions.heart=post.likeCount;
      return route.abort('failed');
    }
    if(pathname.endsWith('/qa-react/comments/older/like')){
      const {desiredLiked}=route.request().postDataJSON();expect(typeof desiredLiked).toBe('boolean');commentWrites++;
      if(blockWrites)return route.abort('failed');
      comment.liked=desiredLiked;comment.likeCount=Number(desiredLiked);
      return route.abort('failed');
    }
    if(pathname.endsWith('/qa-react')&&method==='GET'){
      postReads++;
      return blockReads?route.abort('failed'):route.fulfill({json:post});
    }
    if(pathname.endsWith('/qa-react/comments')&&method==='GET'){
      if(searchParams.get('focus')==='older'){
        commentReads++;
        if(blockReads)return route.abort('failed');
      }
      return route.fulfill({json:{comments:[comment],commentCount:1}});
    }
    return route.fulfill({json:pathname.endsWith('/classifieds')?{entries:[post],mine:[],hiddenCount:0}
      :pathname.endsWith('/profile')?{id:'qa',name:'QA'}:pathname.endsWith('/notifications')?{items:[],unreadCount:0}:[]});
  });
  await page.goto('/rao-vat?ui=v1');const card=page.locator('.cf-post').filter({has:page.getByRole('heading',{name:post.title,exact:true})});
  const like=card.locator('.cf-like-main');
  await like.click();await expect.poll(()=>postReads).toBeGreaterThan(0);
  await expect(like).toHaveAttribute('aria-pressed','true');expect(postWrites).toBe(1);
  await card.locator('.cf-act--comment').click();const clike=card.locator('.cf-clike');
  await clike.click();await expect.poll(()=>commentReads).toBeGreaterThan(0);
  await expect(clike).toHaveAttribute('aria-pressed','true');expect(commentWrites).toBe(1);
  // Both writes commit but response AND exact read are lost. Next click reads only.
  blockReads=true;
  await like.click();await expect(page.getByText('Chưa xác nhận được cảm xúc. Bấm lại để kiểm tra.')).toBeVisible();
  await expect(like).toHaveAttribute('data-phase','recovery');
  await expect(like).toHaveAccessibleName('Kiểm tra cảm xúc');
  await expect(like).toBeEnabled();await expect(card.locator('.cf-like-pick')).toBeDisabled();
  await clike.click();await expect(card.getByText('Chưa xác nhận được lượt thích. Bấm lại để kiểm tra.')).toBeVisible();
  await expect(clike).toHaveAttribute('data-phase','recovery');
  await expect(clike).toHaveAccessibleName('Kiểm tra lượt thích');
  expect(postWrites).toBe(2);expect(commentWrites).toBe(2);
  blockReads=false;
  await like.click();await expect(page.getByText('Chưa xác nhận được cảm xúc. Bấm lại để kiểm tra.')).toHaveCount(0);
  await expect(like).toHaveAttribute('aria-pressed','false');
  await expect(like).toHaveAttribute('data-phase','idle');
  await expect(card.locator('.cf-like-pick')).toBeEnabled();
  await clike.click();await expect(card.getByText('Chưa xác nhận được lượt thích. Bấm lại để kiểm tra.')).toHaveCount(0);
  await expect(clike).toHaveAttribute('aria-pressed','false');
  await expect(clike).toHaveAttribute('data-phase','idle');
  expect(postWrites).toBe(2);expect(commentWrites).toBe(2);
  await like.click();await expect.poll(()=>postWrites).toBe(3);await expect(like).toHaveAttribute('aria-pressed','true');
  await clike.click();await expect.poll(()=>commentWrites).toBe(3);await expect(clike).toHaveAttribute('aria-pressed','true');
  // A request that never reached the server is different from a lost acknowledgement.
  blockWrites=true;
  await like.click();await expect(page.getByText('Chưa cập nhật được cảm xúc. Thử lại.')).toBeVisible();
  await expect(like).toHaveAttribute('aria-pressed','true');
  await clike.click();await expect(card.getByText('Chưa cập nhật được lượt thích. Thử lại.')).toBeVisible();
  await expect(clike).toHaveAttribute('aria-pressed','true');
  blockWrites=false;
  await like.click();await expect(page.getByText('Chưa cập nhật được cảm xúc. Thử lại.')).toHaveCount(0);
  await clike.click();await expect(card.getByText('Chưa cập nhật được lượt thích. Thử lại.')).toHaveCount(0);
  await expect(like).toHaveAttribute('aria-pressed','false');
  await expect(clike).toHaveAttribute('aria-pressed','false');
  expect(postWrites).toBe(5);expect(commentWrites).toBe(5);
});

test('V1 create keeps its pending key through reload and verifies instead of reposting', async ({page})=>{
  const now=Date.now(), email='qa@example.test';
  const sample:Classified={id:'qa-create',title:'Tin QA mẫu',type:'Chia sẻ',body:'Nội dung',contact:'Nhắn trong bình luận',detail:null,
    own:false,created:now,until:now+86400000,ended:false,expired:false,version:1,author:'QA',likeCount:0,commentCount:0,liked:false,
    reaction:null,reactions:{heart:0,haha:0,wow:0,sad:0},images:[]};
  let saved:Classified|null=null, key='', writes=0, readable=false;
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','qa-board'));
  await page.route('**/api/**',async route=>{
    const req=route.request(), path=new URL(req.url()).pathname;
    if(path.endsWith('/classifieds')&&req.method()==='POST'){
      const payload=req.postDataJSON();writes++;key=payload.requestId;
      saved={...sample,...payload,id:'qa-created',own:true,detail:null};
      return route.abort('failed');
    }
    if(path.includes('/classifieds/requests/')){
      expect(path.endsWith('/'+key)).toBe(true);
      return readable?route.fulfill({json:{post:saved,removed:false}}):route.abort('failed');
    }
    return route.fulfill({json:path.endsWith('/classifieds')?{entries:saved?[saved,sample]:[sample],mine:saved?[saved]:[],hiddenCount:0}
      :path.endsWith('/profile')?{id:'qa',name:'QA',email}:path.endsWith('/notifications')?{items:[],unreadCount:0}:[]});
  });
  await page.goto('/rao-vat?ui=v1'); const compose=page.getByRole('button',{name:'Đăng bài',exact:true}).first(), form=page.locator('.cf-form');
  await compose.click();await form.getByRole('button',{name:'Chia sẻ',exact:true}).click();
  await form.getByRole('textbox',{name:/Tiêu đề/}).fill('Tin QA chưa rõ kết quả');
  await form.getByRole('textbox',{name:/Nội dung/}).fill('Nội dung QA');
  await form.getByRole('button',{name:'Đăng bài',exact:true}).click();
  await expect(form.getByText('Chưa xác nhận được lần đăng. Bấm Đăng bài để kiểm tra lại.')).toBeVisible();
  expect(writes).toBe(1);
  await page.reload();await compose.click();
  await expect(form.getByRole('textbox',{name:/Tiêu đề/})).toHaveValue('Tin QA chưa rõ kết quả');
  readable=true;
  await form.getByRole('button',{name:'Đăng bài',exact:true}).click();
  await expect(page.getByText('Đã đăng. Bài hiển thị 7 ngày.')).toBeVisible();
  expect(writes).toBe(1);
});

test('V1 open reactor roster refreshes even when the total stays the same', async ({page})=>{
  const now=Date.now();
  let reaction:'heart'|'wow'='heart', rosterReads=0;
  const snapshot=():Classified=>({id:'qa-roster',title:'Tin QA danh sách cảm xúc',type:'Chia sẻ',body:'Nội dung QA',contact:'Nhắn trong bình luận',detail:null,
    own:true,created:now,until:now+86400000,ended:false,expired:false,version:1,author:'QA',likeCount:1,commentCount:0,liked:false,
    reaction:null,reactions:{heart:Number(reaction==='heart'),haha:0,wow:Number(reaction==='wow'),sad:0},images:[]});
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','qa-board'));
  await page.route('**/api/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path.endsWith('/qa-roster/reactions')) {
      rosterReads++;
      return route.fulfill({json:{reactions:[{author:'Đồng nghiệp QA',reaction,own:false}]}});
    }
    const post=snapshot();
    return route.fulfill({json:path.endsWith('/classifieds')?{entries:[post],mine:[post],hiddenCount:0}
      :path.endsWith('/profile')?{id:'qa',name:'QA',email:'qa@example.test'}:path.endsWith('/notifications')?{items:[],unreadCount:0}:[]});
  });
  await page.goto('/rao-vat?ui=v1');
  const row=page.locator('.cf-post').filter({has:page.getByRole('heading',{name:'Tin QA danh sách cảm xúc'})});
  await row.getByRole('button',{name:'Thêm thao tác'}).click();
  await row.getByRole('button',{name:/Xem ai đã thả cảm xúc/}).click();
  const people=row.locator('.cf-reactors');
  await expect(people).toContainText('❤️');
  reaction='wow';
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(row.locator('.cf-like-emoji')).toContainText('😮');
  await expect(people).toContainText('😮');
  await expect(people).not.toContainText('❤️');
  expect(rosterReads).toBeGreaterThan(1);
});


// Delay only the clicked post/comment, and verify that independent entities remain usable.
for (const width of [320,390,1440]) test('V1 reaction and comment controls lock only the entity pending, with visible phases '+width, async ({page})=>{
  const now=Date.now();
  const makePost=(id:string,title:string):Classified=>({id,title,type:'Cần bán',body:'Nội dung QA',
    detail:'10.000đ',contact:'Pantry',own:false,created:now,until:now+86400000,ended:false,expired:false,version:1,author:'QA',
    likeCount:0,commentCount:2,liked:false,reaction:null,reactions:{heart:0,haha:0,wow:0,sad:0},images:[]});
  const post=makePost('qa-smart-a','Tin QA A'),other=makePost('qa-smart-b','Tin QA B');
  const makeComment=(id:string):ClassifiedComment=>({id,body:'Bình luận '+id,parentId:null,author:'QA',own:false,created:now,likeCount:0,liked:false});
  const comments=[makeComment('a'),makeComment('b')];
  let postWrites=0,commentWrites=0;
  let releasePost!:()=>void,releaseComment!:()=>void,releaseRead!:()=>void;
  const postGate=new Promise<void>(r=>releasePost=r),commentGate=new Promise<void>(r=>releaseComment=r),readGate=new Promise<void>(r=>releaseRead=r);
  await page.setViewportSize({width,height:900});await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','qa-board'));
  await page.route('**/api/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path.endsWith('/qa-smart-a/like')){
      postWrites++;await postGate;
      post.liked=true;post.reaction='heart';post.likeCount=1;post.reactions.heart=1;
      return route.abort('failed'); // acknowledgement lost; exact read must be a different checking state.
    }
    if(path.endsWith('/qa-smart-a')&&route.request().method()==='GET'){await readGate;return route.fulfill({json:post});}
    if(path.endsWith('/qa-smart-a/comments/a/like')){
      commentWrites++;await commentGate;
      comments[0]!.liked=true;comments[0]!.likeCount=1;
      return route.fulfill({json:{liked:true,likeCount:1}});
    }
    return route.fulfill({json:path.endsWith('/qa-smart-a/comments')?{comments,commentCount:2}
      :path.endsWith('/classifieds')?{entries:[post,other],mine:[],hiddenCount:0}
      :path.endsWith('/profile')?{id:'qa',name:'QA',email:'qa@example.test'}
      :path.endsWith('/notifications')?{items:[],unreadCount:0}:[]});
  });
  await page.goto('/rao-vat?ui=v1');
  const card=page.locator('#cf-post-'+post.id),like=card.locator('.cf-like-main'),picker=card.locator('.cf-like-pick');
  await card.locator('.cf-act--comment').click();
  const commentLike=card.locator('#cf-comment-a .cf-clike'),otherComment=card.locator('#cf-comment-b .cf-clike');
  try {
    await like.click();await expect.poll(()=>postWrites).toBe(1);
    await expect(like).toBeDisabled();await expect(like).toHaveAttribute('aria-busy','true');
    await expect(like).toHaveAttribute('data-phase','pending');await expect(picker).toBeDisabled();
    await expect(page.locator('#cf-post-qa-smart-b .cf-like-main')).toBeEnabled();
    await like.evaluate(el=>(el as HTMLButtonElement).click());expect(postWrites).toBe(1);
    await commentLike.click();await expect.poll(()=>commentWrites).toBe(1);
    await expect(commentLike).toHaveAttribute('aria-busy','true');await expect(commentLike).toBeDisabled();
    await expect(otherComment).toBeEnabled();
    await commentLike.evaluate(el=>(el as HTMLButtonElement).click());expect(commentWrites).toBe(1);
    releasePost();await expect(like).toHaveAttribute('data-phase','checking');
    await expect(picker).toBeDisabled();await expect(like).toBeDisabled();expect(postWrites).toBe(1);
    releaseRead();releaseComment();
    await expect(like).toHaveAttribute('data-phase','idle');await expect(like).toHaveAttribute('aria-pressed','true');
    await expect(commentLike).toHaveAttribute('data-phase','idle');await expect(commentLike).toHaveAttribute('aria-pressed','true');
    await expect(picker).toBeEnabled();
    expect(postWrites).toBe(1);expect(commentWrites).toBe(1);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  } finally { releasePost();releaseRead();releaseComment(); }
});

test('V1 restore-hidden confirms exact result before allowing another write',async({page})=>{
  let hiddenCount=1,writes=0,checks=0,readable=false;
  let release!:()=>void;const gate=new Promise<void>(r=>release=r);
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','qa-board'));
  await page.route('**/api/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path.endsWith('/classifieds/restore')){
      writes++;await gate;hiddenCount=0;return route.abort('failed');
    }
    if(path.endsWith('/classifieds/hidden-state')){
      checks++;
      return readable?route.fulfill({json:{hiddenCount}}):route.abort('failed');
    }
    return route.fulfill({json:path.endsWith('/classifieds')?{entries:[],mine:[],hiddenCount}
     :path.endsWith('/profile')?{id:'qa',name:'QA',email:'qa@example.test'}
     :path.endsWith('/notifications')?{items:[],unreadCount:0}:[]});
  });
  await page.goto('/rao-vat?ui=v1');const button=page.locator('.cf-hidden button');
  try {
    await button.click();await expect.poll(()=>writes).toBe(1);
    await expect(button).toHaveText('Đang hiện lại…');await expect(button).toBeDisabled();await expect(button).toHaveAttribute('aria-busy','true');
    await button.evaluate(el=>(el as HTMLButtonElement).click());expect(writes).toBe(1);
    release();
    await expect(button).toHaveAttribute('data-phase','recovery');await expect(button).toHaveText('Kiểm tra lại');await expect(button).toBeEnabled();
    readable=true;
    await button.click();
    await expect(button).toHaveCount(0);await expect(page.getByText('Đã hiện lại các bài đã ẩn.')).toBeVisible();expect(writes).toBe(1);expect(checks).toBeGreaterThanOrEqual(2);
  } finally {release();}
});

test('V1 board common search and inline form validation keep controls usable at 320px',async({page})=>{
  const now=Date.now();
  const post:Classified={id:'qa-form',title:'Tin QA kiểm tra form',type:'Chia sẻ',body:'Nội dung QA',contact:'Nhắn trong bình luận',detail:null,
    own:false,created:now,until:now+86400000,ended:false,expired:false,version:1,author:'QA',likeCount:0,commentCount:0,liked:false,
    reaction:null,reactions:{heart:0,haha:0,wow:0,sad:0},images:[]};
  let writes=0;
  await page.setViewportSize({width:320,height:568});await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','qa-board'));
  await page.route('**/api/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path.endsWith('/classifieds')&&route.request().method()==='POST'){writes++;return route.fulfill({status:400,json:{message:'Invalid'}});}
    return route.fulfill({json:path.endsWith('/classifieds')?{entries:[post],mine:[],hiddenCount:0}
      :path.endsWith('/profile')?{id:'qa',name:'QA',email:'qa@example.test'}:path.endsWith('/notifications')?{items:[],unreadCount:0}:[]});
  });
  await page.goto('/rao-vat?ui=v1');const search=page.getByRole('searchbox',{name:'Tìm bài rao vặt'});
  await search.fill('Không tìm thấy');
  const clear=page.getByRole('button',{name:'Xóa từ khóa tìm kiếm'});
  await expect(clear).toBeVisible();
  const box=await clear.boundingBox();expect(box?.width).toBeGreaterThanOrEqual(44);expect(box?.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  await clear.click();await expect(search).toHaveValue('');await expect(search).toBeFocused();
  await page.locator('.cf-bar-post').click();
  const form=page.locator('.cf-form');
  await form.getByRole('button',{name:'Cần bán',exact:true}).click();
  const title=form.getByLabel('Tiêu đề'),price=form.getByLabel('Giá bán'),body=form.getByLabel('Nội dung');
  await title.fill('');
  await body.focus();await expect(title).toHaveAttribute('aria-invalid','true');await expect(title).toHaveAccessibleDescription('Nhập tiêu đề.');
  await title.fill('Bàn phím QA');await expect(title).not.toHaveAttribute('aria-invalid','true');
  await form.getByRole('button',{name:'Đăng bài',exact:true}).click();
  await expect(price).toBeFocused();await expect(price).toHaveAttribute('aria-invalid','true');
  await expect(price).toHaveAccessibleDescription('Nhập giá bán.');
  await expect(form.locator('.dop-field')).toHaveCount(4);
  expect(writes).toBe(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});

for (const width of [320,390,639,640]) test('V1 enlarged board tabs stay inside the viewport and remain operable '+width, async ({page}) => {
  const now=Date.now();
  const post:Classified={id:'qa-large-type',title:'Tin QA',type:'Chia sẻ',body:'Nội dung QA',contact:'Nhắn trong bình luận',detail:null,
    own:true,created:now,until:now+86400000,ended:false,expired:false,version:1,author:'QA',likeCount:0,commentCount:0,liked:false,
    reaction:null,reactions:{heart:0,haha:0,wow:0,sad:0},images:[]};
  await page.setViewportSize({width,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','qa-board'));
  await page.route('**/api/**',r=>{
    const path=new URL(r.request().url()).pathname;
    return r.fulfill({json:path.endsWith('/classifieds')?{entries:[post],mine:[post],hiddenCount:0}
      :path.endsWith('/profile')?{id:'qa',name:'QA'}:path.endsWith('/notifications')?{items:[],unreadCount:0}:[]});
  });
  await page.goto('/rao-vat?ui=v1');
  await expect(page.locator('#cf-post-'+post.id)).toBeVisible();
  await page.evaluate(async()=>{document.documentElement.style.fontSize='125%';await document.fonts.ready;});
  const views=page.getByRole('group',{name:'Chế độ xem'});
  for (const label of ['Xu hướng','Của tôi','Mới nhất']) {
    const button=views.getByRole('button',{name:new RegExp(label)});
    await button.click();
    await expect(button).toHaveAttribute('aria-pressed','true');
    expect(await views.evaluate(e=>{
      const tabs=Array.from(e.querySelectorAll('button')),r=e.getBoundingClientRect();
      return document.documentElement.scrollWidth<=innerWidth+1 && r.left>=0 && r.right<=innerWidth+1 &&
        tabs.every(b=>{const x=b.getBoundingClientRect();return x.left>=r.left-1&&x.right<=r.right+1&&x.height>=44&&x.width>=44&&b.scrollWidth<=b.clientWidth+1;});
    })).toBe(true);
  }
  // Categories keep their own horizontal scroller instead of leaking scroll to the page.
  const categories=page.getByRole('list',{name:'Lọc theo chuyên mục'});
  const box=await categories.boundingBox();expect(box!.x+box!.width).toBeLessThanOrEqual(width+1);
  if(await categories.evaluate(e=>e.scrollWidth>e.clientWidth)){
    await categories.locator('button').last().scrollIntoViewIfNeeded();
    await expect(categories.locator('button').last()).toBeInViewport();
  }
  await expect(page.getByRole('button',{name:'Đăng bài',exact:true})).toBeVisible();
});


const m12Now=Date.now();
const offlinePost:Classified={id:'m12-probe',title:'Tin kết nối kiểm thử',type:'Chia sẻ',body:'Nội dung thử trên môi trường QA.',contact:'Nhắn trong bình luận',detail:null,own:false,created:m12Now,until:m12Now+86400000,ended:false,expired:false,version:1,author:'QA',likeCount:0,commentCount:0,liked:false,reaction:null,reactions:{heart:0,haha:0,wow:0,sad:0},images:[]};
for(const width of [320,390,768,1440])test('M12 offline immediately locks reaction and comment write '+width,async({page,context},info)=>{
 await mockVisualApi(page);await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','m12-probe'));
 await page.route('**/api/commerce/classifieds*',r=>r.fulfill({json:{entries:[offlinePost],mine:[],hiddenCount:0}}));
 await page.route('**/api/**/classifieds/m12-probe/comments*',r=>r.fulfill({json:{comments:[],commentCount:0}}));
 await page.setViewportSize({width,height:900});await page.goto('/rao-vat?ui=v1');
 const card=page.locator('#cf-post-'+offlinePost.id);await expect(card).toBeVisible();
 const react=card.getByRole('button',{name:'Thả tim',exact:true});await expect(react).toBeEnabled();
 await card.getByRole('button',{name:/^Bình luận/}).click();
 await card.locator('.cf-reply input').fill('Bình luận bản nháp QA');
 const send=card.getByRole('button',{name:'Gửi bình luận',exact:true});await expect(send).toBeEnabled();
 await context.setOffline(true);
 await expect(react).toBeDisabled({timeout:1200});await expect(send).toBeDisabled({timeout:1200});
 await expect(card.locator('.cf-reply input')).toHaveValue('Bình luận bản nháp QA');
 await expect(page.getByText('Đang mất kết nối. Bạn có thể đọc tin đã tải và tiếp tục soạn nháp.',{exact:true})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 const banner=page.locator('.cf-main > .dop-offline-banner');
 const geometry=await banner.evaluate(e=>{
   const style=getComputedStyle(e);
   const luminance=(color:string)=>{
     const channels=color.match(/[\d.]+/g)!.slice(0,3).map(Number).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});
     return channels[0]!*.2126+channels[1]!*.7152+channels[2]!*.0722;
   };
   const fg=luminance(getComputedStyle(e.querySelector('span')!).color),bg=luminance(style.backgroundColor);
   return {contrast:(Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05),padding:parseFloat(style.paddingInlineStart)};
 });
 expect(geometry.contrast).toBeGreaterThanOrEqual(4.5);expect(geometry.padding).toBeGreaterThanOrEqual(8);
 await page.screenshot({path:info.outputPath('M12-offline-'+width+'.png'),animations:'disabled',fullPage:true});

 let release!:()=>void;const fresh=new Promise<void>(resolve=>release=resolve);
 let reads=0,writes=0;
 await page.route('**/api/commerce/classifieds*',async r=>{
   if(r.request().method()!=='GET'){writes++;return r.abort();}
   reads++; await fresh;return r.fulfill({json:{entries:[offlinePost],mine:[],hiddenCount:0}});
 });
 try{
   await context.setOffline(false);
   await expect.poll(()=>reads).toBeGreaterThan(0);
   await expect(react).toBeDisabled();await expect(send).toBeDisabled();
 }finally{release();}
 await expect(react).toBeEnabled();await expect(send).toBeEnabled();
 await expect(card.locator('.cf-reply input')).toHaveValue('Bình luận bản nháp QA');
 expect(writes).toBe(0);

});
test('M12 offline lets writing continue locally but disables valid publish',async({page,context},info)=>{
 await mockVisualApi(page);await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','m12-probe'));
 await page.route('**/api/commerce/classifieds*',r=>r.fulfill({json:{entries:[offlinePost],mine:[],hiddenCount:0}}));
 await page.setViewportSize({width:390,height:900});await page.goto('/rao-vat?ui=v1');
 await expect(page.locator('#cf-post-'+offlinePost.id)).toBeVisible();
 await page.getByRole('button',{name:'Đăng bài',exact:true}).click();
 const form=page.locator('.cf-form');await form.getByRole('button',{name:'Chia sẻ',exact:true}).click();
 await form.getByLabel('Tiêu đề').fill('Bản nháp QA hợp lệ');
 await form.getByLabel('Nội dung').fill('Đây là nội dung đang lưu nháp, không gửi ra server.');
 const submit=form.getByRole('button',{name:'Đăng bài',exact:true});await expect(submit).toBeEnabled();
 await context.setOffline(true);await page.screenshot({path:info.outputPath('M12-offline-form-390.png'),animations:'disabled',fullPage:true});
 await expect(submit).toBeDisabled({timeout:1200});
 await expect(form.getByLabel('Tiêu đề')).toBeEditable();
 await expect(form.getByLabel('Tiêu đề')).toHaveValue('Bản nháp QA hợp lệ');
 await expect(form.getByText('Đang mất kết nối. Bạn có thể đọc tin đã tải và tiếp tục soạn nháp.',{exact:true})).toBeVisible();
 await form.getByLabel('Tiêu đề').fill('Bản nháp đã sửa offline');
 await context.setOffline(false);
 await expect(submit).toBeEnabled();
 await expect(form.getByLabel('Tiêu đề')).toHaveValue('Bản nháp đã sửa offline');
});

test('M12 reconnect waits for fresh thread data, and a failed read keeps writes locked',async({page,context})=>{
  const item:ClassifiedComment={id:'reply-stale',body:'Bình luận QA',parentId:null,author:'QA',own:true,created:m12Now,likeCount:0,liked:false};
  let fail=false,hold=false,threadReads=0,writes=0,release=()=>{};
  const gate=new Promise<void>(resolve=>release=resolve);
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','qa-board'));
  await page.route('**/api/**',async r=>{
    const path=new URL(r.request().url()).pathname;
    if(path.includes('/classifieds')&&r.request().method()!=='GET'){writes++;return r.abort();}
    if(path.endsWith('/m12-probe/comments')){
      threadReads++;if(hold)await gate;
      return r.fulfill({json:{comments:[item],commentCount:1}});
    }
    if(path.endsWith('/classifieds')){
      if(fail)return r.abort('failed');
      return r.fulfill({json:{entries:[{...offlinePost,commentCount:1}],mine:[],hiddenCount:1}});
    }
    return r.fulfill({json:path.endsWith('/profile')?{id:'qa',name:'QA'}:path.endsWith('/notifications')?{items:[],unreadCount:0}:[]});
  });
  await page.goto('/rao-vat?ui=v1');
  const card=page.locator('#cf-post-m12-probe');
  await card.locator('.cf-act--comment').click();
  await expect(card.locator('#cf-comment-reply-stale')).toBeVisible();
  await card.getByRole('button',{name:'Thêm thao tác'}).click();
  await card.getByRole('button',{name:'Báo cáo',exact:true}).click();
  const sendReport=card.getByRole('button',{name:'Gửi báo cáo',exact:true});
  await expect(sendReport).toBeEnabled();
  const restore=page.getByRole('button',{name:'Hiện lại',exact:true});
  const reaction=card.locator('.cf-like-main'),picker=card.locator('.cf-like-pick');
  const commentLike=card.locator('#cf-comment-reply-stale .cf-clike button, #cf-comment-reply-stale button.cf-clike');
  const commentDelete=card.locator('#cf-comment-reply-stale').getByRole('button',{name:'Xóa',exact:true});
  await commentDelete.click();
  const confirm=page.getByRole('dialog',{name:'Xóa bình luận?'});
  await expect(confirm).toBeVisible();
  await context.setOffline(true);
  await expect(confirm.getByRole('button',{name:'Xóa',exact:true})).toBeDisabled();
  await confirm.getByRole('button',{name:'Hủy',exact:true}).click();
  await expect(reaction).toBeDisabled();await expect(picker).toBeDisabled();await expect(restore).toBeDisabled();await expect(sendReport).toBeDisabled();
  await expect(commentLike).toBeDisabled();
  fail=true;
  await context.setOffline(false);
  const retry=page.getByRole('alert').filter({hasText:'Chưa tải được bảng tin'}).getByRole('button',{name:'Tải lại'});
  await expect(retry).toBeVisible();
  await expect(reaction).toBeDisabled();
  fail=false;hold=true;
  const before=threadReads;
  try{
    await retry.click();
    await expect.poll(()=>threadReads).toBeGreaterThan(before);
    await expect(reaction).toBeDisabled();
  }finally{hold=false;release();}
  await expect(reaction).toBeEnabled();await expect(picker).toBeEnabled();await expect(restore).toBeEnabled();await expect(sendReport).toBeEnabled();
  expect(writes).toBe(0);
});

test('M12 owner close, renew and delete are locked offline while cancel remains available',async({page,context})=>{
  const own={...offlinePost,own:true,id:'own-board',title:'Tin của tôi'};
  const expired={...own,id:'own-expired',title:'Tin đã hết hạn',expired:true,until:m12Now-1000};
  let writes=0;
  await page.addInitScript(()=>localStorage.setItem('dop_customer_access_token','qa-board'));
  await page.route('**/api/**',r=>{
    const path=new URL(r.request().url()).pathname;
    if(path.includes('/classifieds')&&r.request().method()!=='GET'){writes++;return r.abort();}
    return r.fulfill({json:path.endsWith('/classifieds')?{entries:[own],mine:[own,expired],hiddenCount:0}
      :path.endsWith('/profile')?{id:'qa',name:'QA'}:path.endsWith('/notifications')?{items:[],unreadCount:0}:[]});
  });
  await page.goto('/rao-vat?ui=v1');
  await page.getByRole('group',{name:'Chế độ xem'}).getByRole('button',{name:/Của tôi/}).click();
  const card=page.locator('#cf-post-own-board'),renew=page.locator('#cf-post-own-expired').getByRole('button',{name:'Gia hạn 7 ngày'});
  await expect(renew).toBeEnabled();
  await card.getByRole('button',{name:'Thêm thao tác'}).click();
  await card.getByRole('button',{name:'Xóa bài',exact:true}).click();
  const confirm=page.getByRole('dialog',{name:'Xóa bài này?'});
  await context.setOffline(true);
  await expect(confirm.getByRole('button',{name:'Xóa bài',exact:true})).toBeDisabled();
  await confirm.getByRole('button',{name:'Giữ lại'}).click();
  await expect(renew).toBeDisabled();
  await card.getByRole('button',{name:'Thêm thao tác'}).click();
  await expect(card.getByRole('button',{name:'Kết thúc bài'})).toBeDisabled();
  await expect(card.getByRole('button',{name:'Xóa bài',exact:true})).toBeDisabled();
  await expect(card.getByRole('button',{name:'Sao chép liên kết'})).toBeEnabled();
  expect(writes).toBe(0);
});
