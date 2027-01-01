import {expect,test} from '@playwright/test';
import {createServer} from 'vite';
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import ts from 'typescript';
import { CLASSIFIED_IMAGE_MAX } from '../../src/utils/classifiedImages';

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
  if(declarations.length===1&&declarations[0]!.initializer){
   const initializer=declarations[0]!.initializer;
   if(ts.isArrayLiteralExpression(initializer))array=initializer;
   // A getter-only computed can contain the same explicit array of labels.
   // Read its literal body, never evaluate arbitrary component code.
   else if(ts.isCallExpression(initializer)&&ts.isIdentifier(initializer.expression)&&initializer.expression.text==='computed'&&initializer.arguments.length===1){
    const getter=initializer.arguments[0]!;
    if(ts.isArrowFunction(getter)&&getter.parameters.length===0&&ts.isArrayLiteralExpression(getter.body))array=getter.body;
   }
  }
 }
 if(!ts.isArrayLiteralExpression(array))throw Error('Expected explicit candidate array: '+expression);
 const result:string[]=[];
 for(const node of array.elements){
  if(ts.isStringLiteral(node))result.push(node.text);
  else {
   // Contextual props are stable within an active operation. Exercise
   // representative long values and bounded progress/amount alternatives.
   const value=node.getText();
   if(value==='actionLabel'||value==='props.actionLabel')result.push('Tải lại danh sách sản phẩm');
   else if(value==='confirmLabel'||value==='props.confirmLabel')result.push('Xác nhận hủy yêu cầu');
   else if(value==='visibleLabel'||value==='props.visibleLabel')result.push('Đổi logo gian hàng');
   else if(value==="'Đang tải ảnh '+CLASSIFIED_IMAGE_MAX+'/'+CLASSIFIED_IMAGE_MAX+'…'" ||
    (ts.isTemplateExpression(node) && node.head.text==='Đang tải ảnh ' && node.templateSpans.length===2 &&
      node.templateSpans.every((span,index)=>ts.isIdentifier(span.expression) && span.expression.text==='CLASSIFIED_IMAGE_MAX' && span.literal.text===(index===0?'/':'…'))))
    result.push(`Đang tải ảnh ${CLASSIFIED_IMAGE_MAX}/${CLASSIFIED_IMAGE_MAX}…`);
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

test('V1 GSAP normal motion retains native button geometry, accessible names, latest phase and reduced-motion cleanup',async({browser},testInfo)=>{
 test.setTimeout(120000);
 const server=await createServer({root,mode:'storefront-v1',server:{host:'127.0.0.1',port:5934,strictPort:true,hmr:false},configFile:root+'vite.config.ts'});
 await server.listen();
 try {
  const results=[];
  for(const width of [320,390,768,1440]){
   const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'no-preference'});
   try {
    const page=await context.newPage();
    await page.goto('http://127.0.0.1:5934/tests/e2e/fixtures/async-button-motion.html');
    await page.waitForFunction(()=>!!(window as any).motionAudit);
    await page.waitForLoadState('networkidle');
    await page.evaluate(()=>document.fonts.ready);
    const button=page.locator('[data-motion-row=async] .dop-async-button');
    const auth=page.locator('[data-motion-row=auth] .dop-async-button');
    const voucher=page.locator('[data-motion-row=voucher] .dop-async-button');
    await expect(button).toHaveAccessibleName('Thực hiện');
    const result=await page.evaluate(async()=>{
     const audit=(window as any).motionAudit;
     const row=document.querySelector('[data-motion-row=async]')!,own=row.querySelector<HTMLButtonElement>('.dop-async-button')!,peer=row.querySelector('button:not(.dop-async-button)') as HTMLButtonElement;
     const copy=own.querySelector<HTMLElement>('.dop-action-copy')!;
     const rect=(el:Element)=>{const r=el.getBoundingClientRect();return [r.x,r.y,r.width,r.height]};
     const base=rect(own),other=rect(peer),frames:Record<string,unknown>[]=[];
     const same=(a:number[],b:number[])=>a.every((v,i)=>Math.abs(v-b[i]!)<=1);
     let geometryErrors=0,guards=0,hiddenFrames=0,minOpacity=1,observedFade=false,observedShake=false;
     const frame=()=>new Promise<void>(r=>requestAnimationFrame(()=>r()));
     for(const phase of audit.phases.slice(1)){
      audit.phase.value=phase;await audit.nextTick();
      minOpacity=Math.min(minOpacity,Number(getComputedStyle(copy).opacity));
      // Validate immediately, before a tween has had time to settle.
      const locked=['pending','waiting','checking','redirecting','success'].includes(phase);
      const original=audit.events.button;own.click();own.click();if(own.disabled!==locked||audit.events.button!==original+(locked?0:2))guards++;
      for(let i=0;i<5;i++){
       await frame();const style=getComputedStyle(copy);const t=new DOMMatrixReadOnly(style.transform==='none'?undefined:style.transform);
       if(!same(base,rect(own))||!same(other,rect(peer))||!own.isConnected)geometryErrors++;
       if(style.visibility==='hidden')hiddenFrames++;
       minOpacity=Math.min(minOpacity,Number(style.opacity));
       if(Number(style.opacity)<.95&&t.m42>0)observedFade=true;
       if((phase==='error'||phase==='retry')&&Math.abs(t.m41)>.5)observedShake=true;
       frames.push({phase,opacity:Number(style.opacity),x:t.m41,y:t.m42});
      }
      // Intentionally interrupt most 220ms timelines with newer phases.
     }
     audit.phase.value='next';await audit.nextTick();await new Promise(r=>setTimeout(r,300));
     const final=getComputedStyle(copy);const t=new DOMMatrixReadOnly(final.transform==='none'?undefined:final.transform);
     return {width:innerWidth,geometryErrors,guards,hiddenFrames,minOpacity,observedFade,observedShake,finalOpacity:Number(final.opacity),finalX:t.m41,finalY:t.m42,frames};
    });
    expect(result.geometryErrors).toBe(0);expect(result.guards).toBe(0);expect(result.hiddenFrames).toBe(0);
    expect(result.minOpacity).toBeGreaterThanOrEqual(.599);expect(result.observedFade).toBe(true);expect(result.observedShake).toBe(true);expect(result.finalOpacity).toBe(1);
    expect(Math.abs(result.finalX)).toBeLessThan(.1);expect(Math.abs(result.finalY)).toBeLessThan(.1);
    await expect(button).toHaveAccessibleName('Tiếp tục');
    // Check actual AuthSubmitButton and VoucherActionButton wrappers without
    // replacing their state mapping, submit or confirmation behavior.
    await page.evaluate(async()=>{const a=(window as any).motionAudit;a.auth.value='submitting';a.voucher.saving=true;await a.nextTick()});
    await expect(auth).toHaveAccessibleName('Đang xác thực…');await expect(auth).toBeDisabled();
    await expect(voucher).toHaveAccessibleName('Đang lưu… TEST5');await expect(voucher).toBeDisabled();
    await auth.evaluate(e=>(e as HTMLButtonElement).click());await voucher.evaluate(e=>(e as HTMLButtonElement).click());
    expect(await page.evaluate(()=>({...((window as any).motionAudit.events)}))).toMatchObject({auth:0,submit:0,save:0});
    await page.evaluate(async()=>{const a=(window as any).motionAudit;a.auth.value='retry';a.voucher.saving=false;a.voucher.isSaved=true;await a.nextTick()});
    await expect(auth).toHaveAccessibleName('Thử lại');await expect(voucher).toHaveAccessibleName('Đã lưu TEST5');
    await expect(voucher).toBeDisabled();
    await expect(voucher).toHaveAccessibleName('Sử dụng TEST5',{timeout:2000});
    await voucher.click();expect(await page.evaluate(()=>((window as any).motionAudit.events.use))).toBe(1);
    // Exercise the wrapper fragment's real error/recovery states, including
    // inline status insertion, not just its isolated native button.
    const voucherRow=page.locator('[data-motion-row=voucher]');
    const peer=voucherRow.locator('[data-motion-peer]');
    const voucherGeometry=await page.evaluate(async()=>{
     const a=(window as any).motionAudit;
     const row=document.querySelector('[data-motion-row=voucher]')!;
     const own=row.querySelector<HTMLButtonElement>('.dop-async-button')!;
     const peer=row.querySelector<HTMLButtonElement>('[data-motion-peer]')!;
     const rect=(el:Element)=>{const r=el.getBoundingClientRect();return [r.x,r.y,r.width,r.height]};
     const same=(x:number[],y:number[])=>x.every((v,i)=>Math.abs(v-y[i]!)<=1);
     a.voucher.isSaved=false;a.voucher.problem=undefined;await a.nextTick();
     const base=rect(own),other=rect(peer);
     let errors=0,minOpacity=1;
     const copy=own.querySelector<HTMLElement>('.dop-action-copy')!;
     for(const state of [
      {saving:true,checking:false,problem:undefined},
      {saving:false,checking:false,problem:{message:'Không lưu được mã. Vui lòng thử lại.',uncertain:false}},
      {saving:false,checking:false,problem:{message:'Chưa xác nhận được kết quả. Kiểm tra lại.',uncertain:true}},
      {saving:false,checking:true,problem:{message:'Chưa xác nhận được kết quả. Kiểm tra lại.',uncertain:true}},
      {saving:false,checking:false,problem:undefined},
     ]){
      Object.assign(a.voucher,state);await a.nextTick();
      minOpacity=Math.min(minOpacity,Number(getComputedStyle(copy).opacity));
      for(let i=0;i<15;i++){
       await new Promise<void>(r=>requestAnimationFrame(()=>r()));
       if(!same(base,rect(own))||!same(other,rect(peer))||!own.isConnected||!peer.isConnected)errors++;
       minOpacity=Math.min(minOpacity,Number(getComputedStyle(copy).opacity));
       const message=row.querySelector('.voucher-action-error');
       if(message&&message.getBoundingClientRect().top<own.getBoundingClientRect().bottom)errors++;
      }
     }
     return {errors,minOpacity};
    });
    expect(voucherGeometry.errors).toBe(0);expect(voucherGeometry.minOpacity).toBeGreaterThanOrEqual(.599);
    await peer.click();expect(await page.evaluate(()=>((window as any).motionAudit.events.peer))).toBe(1);
    // Changing the OS accessibility preference mid-animation must cancel and
    // restore styles immediately, not only on the next page load.
    await page.evaluate(async()=>{const a=(window as any).motionAudit;a.phase.value='retry';await a.nextTick()});
    await context.pages()[0]!.emulateMedia({reducedMotion:'reduce'});
    await expect.poll(()=>button.locator('.dop-action-copy').evaluate(el=>({opacity:getComputedStyle(el).opacity,transform:getComputedStyle(el).transform,visibility:getComputedStyle(el).visibility}))).toEqual({opacity:'1',transform:'none',visibility:'visible'});
    await page.evaluate(async()=>{const a=(window as any).motionAudit;a.phase.value='pending';await a.nextTick()});
    await expect(button).toHaveAccessibleName('Đang xử lý…');await expect(button).toBeDisabled();
    await expect(button.locator('.dop-action-copy')).toHaveCSS('transform','none');
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.evaluate(async()=>{const a=(window as any).motionAudit;a.mounted.value=false;await a.nextTick();a.mounted.value=true;await a.nextTick()});
    await expect(button).toHaveCSS('opacity','1');await expect(button.locator('.dop-action-copy')).toHaveCSS('transform','none');
    await expect(button).toHaveAccessibleName('Đang xử lý…');
    results.push(result);
    if(width===390||width===1440)await page.screenshot({path:testInfo.outputPath('motion-'+width+'.png')});
   }finally{await context.close();}
  }
  const file=testInfo.outputPath('gsap-motion-frames.json');writeFileSync(file,JSON.stringify(results));await testInfo.attach('motion-frames',{path:file,contentType:'application/json'});
 }finally{await server.close();}
});


test('V1 GSAP shares media and lazy loading, clears inline transform, and does not replay pending progress',async({browser},testInfo)=>{
 test.setTimeout(120000);
 const server=await createServer({root,mode:'storefront-v1',server:{host:'127.0.0.1',port:5937,strictPort:true,hmr:false},configFile:root+'vite.config.ts'});
 await server.listen();
 try{
  const results=[];
  for(const preference of ['no-preference','reduce'] as const){
   const context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:preference});
   try{
    await context.addInitScript(()=>{
     const original=window.matchMedia.bind(window);
     const active=new Map<MediaQueryList,Set<unknown>>();
     (window as any).motionMediaAudit=()=>[...active.values()].reduce((n,set)=>n+set.size,0);
     window.matchMedia=(q:string)=>{
      const mq=original(q);if(!q.includes('prefers-reduced-motion'))return mq;
      const listeners=new Set<unknown>();
      active.set(mq,listeners);
      const add=mq.addListener.bind(mq),remove=mq.removeListener.bind(mq);
      mq.addListener=fn=>{if(fn)listeners.add(fn);add(fn)};
      mq.removeListener=fn=>{if(fn)listeners.delete(fn);remove(fn)};
      const addEvent=mq.addEventListener.bind(mq),removeEvent=mq.removeEventListener.bind(mq);
      mq.addEventListener=((type:string,fn:EventListenerOrEventListenerObject,opts?:AddEventListenerOptions|boolean)=>{if(type==='change')listeners.add(fn);addEvent(type,fn,opts)}) as typeof mq.addEventListener;
      mq.removeEventListener=((type:string,fn:EventListenerOrEventListenerObject,opts?:EventListenerOptions|boolean)=>{if(type==='change')listeners.delete(fn);removeEvent(type,fn,opts)}) as typeof mq.removeEventListener;
      return mq;
     };
    });
    const page=await context.newPage();await page.goto('http://127.0.0.1:5937/tests/e2e/fixtures/async-button-motion.html?stress');
    await page.waitForFunction(()=>!!(window as any).motionAudit);
    const snapshot=()=>page.evaluate(()=>{
     const copies=[...document.querySelectorAll<HTMLElement>('.dop-action-copy')];
     return {listeners:(window as any).motionMediaAudit(),gsapResources:performance.getEntriesByType('resource').filter(e=>/\/gsap(?:\.js|\/)/.test(e.name)).length,transform:copies.filter(c=>getComputedStyle(c).transform!=='none').length,inline:copies.filter(c=>c.style.transform||c.style.opacity||c.style.visibility).length};
    });
    const apply=async(phase:string,progress='')=>page.evaluate(async({phase,progress})=>{const a=(window as any).motionAudit;a.phase.value=phase;a.progress.value=progress;await a.nextTick();return [...document.querySelectorAll<HTMLElement>('.dop-action-copy')].filter(c=>c.style.transform||c.style.opacity||c.style.visibility).length}, {phase,progress});
    await page.evaluate(async()=>{const a=(window as any).motionAudit;a.count.value=98;await a.nextTick()});
    await expect(page.locator('.dop-async-button')).toHaveCount(98);
    await page.waitForLoadState('networkidle');
    const mounted=await snapshot();expect(mounted.listeners).toBe(1);expect(mounted.gsapResources).toBe(preference==='reduce'?0:1);
    if(preference==='reduce'){
     await apply('pending');expect((await snapshot()).inline).toBe(0);
     await page.emulateMedia({reducedMotion:'no-preference'});
     await expect.poll(async()=>(await snapshot()).gsapResources).toBe(1);
     await page.waitForLoadState('networkidle');
     await expect.poll(async()=>(await snapshot()).listeners).toBe(1);
    }
    // Apply a fresh phase, then wait for real GSAP cleanup (not an explicit reset).
    expect(await apply('retry')).toBeGreaterThan(0);
    await expect.poll(async()=>(await snapshot()).inline).toBe(0);
    expect(await apply('pending','Đang tải ảnh 1/4…')).toBeGreaterThan(0);
    await expect.poll(async()=>(await snapshot()).inline).toBe(0);
    for(let i=2;i<=4;i++){
     await apply('pending',`Đang tải ảnh ${i}/4…`);
     const progress=await snapshot();expect(progress.inline).toBe(0);expect(progress.transform).toBe(0);
     await expect(page.locator('.dop-async-button').first()).toHaveAccessibleName(`Đang tải ảnh ${i}/4…`);
    }
    expect(await apply('success')).toBeGreaterThan(0);
    await expect.poll(async()=>(await snapshot()).inline).toBe(0);
    const completed=await snapshot();expect(completed.transform).toBe(0);expect(completed.listeners).toBe(1);
    await apply('retry');await page.emulateMedia({reducedMotion:'reduce'});
    await expect.poll(async()=>(await snapshot()).inline).toBe(0);
    await page.evaluate(async()=>{const a=(window as any).motionAudit;a.count.value=0;await a.nextTick()});
    const removed=await snapshot();expect(removed.listeners).toBe(0);expect(removed.inline).toBe(0);
    results.push({preference,mounted,completed,removed});
   }finally{await context.close()}
  }
  const file=testInfo.outputPath('gsap-runtime-audit.json');writeFileSync(file,JSON.stringify(results));await testInfo.attach('gsap-runtime-audit',{path:file,contentType:'application/json'});
 }finally{await server.close()}
});
