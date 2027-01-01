import {expect,test} from '@playwright/test';
import {createServer} from 'vite';
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import ts from 'typescript';

const root=fileURLToPath(new URL('../../',import.meta.url));
const tags=/<DopAsyncButton\b(?:[^>"']|"[^"]*"|'[^']*')*>/g;
function sourceFiles(dir:string):string[]{return readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?sourceFiles(resolve(dir,e.name)):e.name.endsWith('.vue')?[resolve(dir,e.name)]:[]);}
function labels(expression:string|undefined,vueSource=''):string[]{
 if(!expression)return [];
 const source=ts.createSourceFile('labels.ts','('+expression+')',ts.ScriptTarget.Latest,true);
 const statement=source.statements[0];
 if(!statement||!ts.isExpressionStatement(statement)||!ts.isParenthesizedExpression(statement.expression))throw Error('Invalid labels: '+expression);
 let array:ts.Expression=statement.expression.expression;
 // Resolve a component-local immutable literal declaration without executing
 // source code. Refactoring an array into a named const cannot evade audit.
 if(ts.isIdentifier(array)){
  const name=array.text;
  const declarations:ts.VariableDeclaration[]=[];
  for(const block of vueSource.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)){
   const script=ts.createSourceFile('component.ts',block[1]!,ts.ScriptTarget.Latest,true);
   for(const stmt of script.statements)if(ts.isVariableStatement(stmt)&&stmt.declarationList.flags&ts.NodeFlags.Const)
    for(const decl of stmt.declarationList.declarations)if(ts.isIdentifier(decl.name)&&decl.name.text===name)declarations.push(decl);
  }
  if(declarations.length===1&&declarations[0]!.initializer&&ts.isArrayLiteralExpression(declarations[0]!.initializer))
   array=declarations[0]!.initializer;
 }
 if(!ts.isArrayLiteralExpression(array))throw Error('Expected explicit candidate array: '+expression);
 const result:string[]=[];
 for(const node of array.elements){
  if(ts.isStringLiteral(node))result.push(node.text);
  else {
   // Contextual props are stable within an active operation. Exercise
   // representative long values and bounded progress/amount alternatives.
   const value=node.getText();
   if(value==='actionLabel')result.push('Tải lại danh sách sản phẩm');
   else if(value==='confirmLabel')result.push('Xác nhận hủy yêu cầu');
   else if(value==='visibleLabel')result.push('Đổi logo gian hàng');
   else if(value.startsWith("'Đang tải ảnh '+CLASSIFIED_IMAGE_MAX"))result.push('Đang tải ảnh 4/4…');
   else if(value.startsWith('currentPlan ?'))result.push('Tạo yêu cầu mua · 1.000.000đ','Tạo yêu cầu mua');
   else throw Error('Unreviewed dynamic width candidate: '+value);
  }
 }
 return [...new Set(result)];
}

function literalBranches(expression:string|undefined):string[]{
 if(!expression)return [];
 const source=ts.createSourceFile('label.ts','('+expression+')',ts.ScriptTarget.Latest,true),statement=source.statements[0];
 if(!statement||!ts.isExpressionStatement(statement))return [];
 const result:string[]=[];
 function visit(node:ts.Expression){
  if(ts.isParenthesizedExpression(node))visit(node.expression);
  else if(ts.isConditionalExpression(node)){visit(node.whenTrue);visit(node.whenFalse);}
  else if(ts.isBinaryExpression(node)&&(node.operatorToken.kind===ts.SyntaxKind.BarBarToken||node.operatorToken.kind===ts.SyntaxKind.QuestionQuestionToken)){visit(node.left);visit(node.right);}
  else if(ts.isStringLiteral(node))result.push(node.text);
 }
 visit(statement.expression);return result;
}
function matchEnd(m:RegExpMatchArray){return (m.index??0)+m[0].length;}
function inventory(){
 return sourceFiles(resolve(root,'src')).flatMap(file=>{
  const source=readFileSync(file,'utf8');
  return [...source.matchAll(tags)].filter(m=>m[0].includes(':reserve-labels=')).map(m=>{
   const tag=m[0],get=(name:string)=>tag.match(new RegExp('(?:^|\\s)'+name+'="([^"]*)"'))?.[1];
   const id=file.slice(root.length)+':'+source.slice(0,m.index).split('\n').length;
   const desktop=labels(get(':reserve-labels'),source),mobile=labels(get(':reserve-mobile-labels'),source);
   for(const text of literalBranches(get(':label')))if(!desktop.includes(text))throw Error(id+' missing desktop state label: '+text);
   for(const text of literalBranches(get(':mobile-label')))if(!(mobile.length?mobile:desktop).includes(text))throw Error(id+' missing mobile state label: '+text);
   return {id,labels:desktop,mobileLabels:mobile,
    className:get('class')||'purchase-btn',variant:get('variant')||'primary',icon:get('icon')||'arrow',
    mobileIconOnly:/\bmobile-icon-only\b/.test(tag),allowRepeatSuccess:/\ballow-repeat-success\b/.test(tag),customIcon:!tag.endsWith('/>')&&source.slice(matchEnd(m),source.indexOf('</DopAsyncButton>',matchEnd(m))).includes('#icon')};
  });
 });
}

test('all V1 dynamic async buttons declare reservation or icon-only contract',()=>{
 const violations:string[]=[];
 let count=0;
 for(const file of sourceFiles(resolve(root,'src'))){
  const source=readFileSync(file,'utf8');
  for(const match of source.matchAll(tags)){
   const tag=match[0];
   if(!tag.includes(':phase='))continue;
   count++;
   if(!/(?:^|\s):?(?:phase-labels|reserve-labels|icon-only)(?:=|\s|\/?>)/.test(tag))
    violations.push(file+':'+source.slice(0,match.index).split('\n').length);
  }
 }
 expect(count).toBeGreaterThan(100);
 expect(violations).toEqual([]);
 expect(inventory().length).toBeGreaterThanOrEqual(92);
});

test('V1 all declared state candidates retain button and peer geometry at each viewport',async({browser},testInfo)=>{
 test.setTimeout(180000);
 const server=await createServer({root,mode:'storefront-v1',server:{host:'127.0.0.1',port:5933,strictPort:true,hmr:false},configFile:root+'vite.config.ts'});
 await server.listen();
 try{
  const rows=inventory();
  const results=[];
  for(const width of [320,390,768,1440]){
   const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});
   try{
    const page=await context.newPage();
    await page.goto('http://127.0.0.1:5933/tests/e2e/fixtures/async-button-reservations.html');
    await page.waitForFunction(()=>!!(window as any).buttonAudit);
    await page.evaluate(rows=>(window as any).buttonAudit.install(rows),rows);
    await page.evaluate(()=>document.fonts.ready);
    const result=await page.evaluate(async()=>{
      const audit=(window as any).buttonAudit;
      const states=['idle','pending','waiting','checking','success','redirecting','next','retry','recovery','error'];
      const failures:unknown[]=[];let attempts=0;
      const rect=(el:Element)=>{const b=el.getBoundingClientRect();return [b.x,b.y,b.width,b.height]};
      const same=(a:number[],b:number[])=>a.every((x,i)=>Math.abs(x-b[i]!)<=1);
      const elements=[...document.querySelectorAll<HTMLElement>('[data-audit-row]')];
      const records=audit.rows.value.map((row:any,index:number)=>{
        const el=elements[index]!,own=el.querySelector<HTMLButtonElement>('.dop-async-button')!,peer=el.querySelector<HTMLButtonElement>('button:not(.dop-async-button)')!;
        return {row,el,own,peer,base:rect(own),peerBase:rect(peer),rowBase:rect(el)};
      });
      const iterations=Math.max(states.length,...records.map(({row}:any)=>Math.max(row.labels.length,row.mobileLabels.length)));
      // Batch the reactive assignments, then measure once per rendered phase.
      // Avoid a full layout pass per row on a shared CI worker.
      for(let i=0;i<iterations;i++){
       for(const {row} of records){
        row.phase=states[i%states.length];row.label=row.labels[i%row.labels.length];
        row.mobileLabel=row.mobileLabels.length?row.mobileLabels[i%row.mobileLabels.length]:undefined;
       }
       await audit.nextTick();
       for(const {row,el,own,peer,base,peerBase,rowBase} of records){
        const now=rect(own),other=rect(peer),afterRow=rect(el);
        if(!same(base,now)||!same(peerBase,other)||!same(rowBase,afterRow))failures.push({id:row.id,phase:row.phase,label:row.label,base,now,peerBase,other,rowBase,afterRow});
        const busy=['pending','waiting','checking','redirecting'].includes(row.phase),locked=busy||(row.phase==='success'&&!row.allowRepeatSuccess);
        const hits=row.hits,otherHits=row.peerHits;
        own.click();peer.click();
        if(own.disabled!==locked||own.getAttribute('aria-busy')!==(busy?'true':null)||row.hits!==hits+(locked?0:1)||row.peerHits!==otherHits+1||peer.disabled)failures.push({id:row.id,phase:row.phase,reason:'state/peer click contract'});
        const icon=own.querySelector('svg');
        if(innerWidth<768&&row.mobileIconOnly&&(!icon||icon.getBoundingClientRect().width<1||now[2]!<44||now[3]!<44))failures.push({id:row.id,phase:row.phase,reason:'mobile icon hidden'});
        const active=own.querySelector('.dop-action-copy') as HTMLElement;
        if(!(innerWidth<768&&row.mobileIconOnly)&&active.scrollWidth>active.clientWidth+1)failures.push({id:row.id,phase:row.phase,reason:'label overflows'});
        attempts++;
       }
      }
      // Single initiating action: siblings keep geometry and their live state.
      for(const {row} of records){row.phase='idle';row.label=row.labels[0];row.mobileLabel=row.mobileLabels[0]}
      await audit.nextTick();
      const baseline=records.map(({own,peer,el}:any)=>({own:rect(own),peer:rect(peer),row:rect(el)}));
      for(const index of [0,Math.floor(records.length/2),records.length-1]){
       records[index]!.row.phase='pending';await audit.nextTick();
       for(let j=0;j<records.length;j++){
        const {own,peer,el}=records[j]!,b=baseline[j]!;
        if(!same(b.own,rect(own))||!same(b.peer,rect(peer))||!same(b.row,rect(el))||peer.disabled||own.disabled!==(j===index))failures.push({id:records[j]!.row.id,reason:'single action isolation'});
       }
       records[index]!.row.phase='idle';await audit.nextTick();
      }
      return {width:innerWidth,attempts,rows:audit.rows.value.length,failures,overflow:document.documentElement.scrollWidth>innerWidth+1};
    });
    results.push(result);
   }finally{await context.close();}
  }
  const file=testInfo.outputPath('reservation-matrix.json');writeFileSync(file,JSON.stringify(results));await testInfo.attach('reservation-matrix',{path:file,contentType:'application/json'});
  expect(results.map(r=>({width:r.width,failures:r.failures.length,overflow:r.overflow}))).toEqual([320,390,768,1440].map(width=>({width,failures:0,overflow:false})));
  console.log(JSON.stringify(results.map(({width,rows,attempts})=>({width,rows,attempts}))));
 }finally{await server.close();}
});
