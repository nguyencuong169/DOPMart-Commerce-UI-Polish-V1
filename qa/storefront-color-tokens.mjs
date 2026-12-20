import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
const git = (...args) => execFileSync('git', args, {encoding:'utf8',maxBuffer:32*1024*1024});
const root='apps/storefront/src/';

const v2Root = root + 'assets/styles-v2/';
const stageTokens = new Map([['--v2-stage-navy', '#13306b'], ['--v2-stage-night', '#0f2e66'], ['--v2-stage-yellow', '#f2b81a'], ['--v2-stage-sun', '#ffd21f'], ['--v2-stage-orange', '#f26a1b'], ['--v2-stage-purple', '#6b2e8f'], ['--v2-stage-ice', '#cfe6ff'], ['--v2-stage-cloud', '#dce9ff'], ['--v2-stage-sky', '#c9dbfa'], ['--v2-stage-cream', '#fff6e6'], ['--v2-stage-cream-dark', '#ffe7b0'], ['--v2-stage-coral', '#ffb38a'], ['--v2-stage-rose', '#ffb3cf'], ['--v2-stage-blush', '#fff0ec'], ['--v2-stage-green', '#1f7a3a'], ['--v2-stage-forest', '#145a2a'], ['--v2-stage-red-bull-gold', '#de9804'], ['--v2-stage-sprite-green', '#016605'], ['--v2-stage-mint', '#eaf7ef'], ['--v2-stage-mint-deep', '#cdebd8'], ['--v2-stage-olive', '#9bbe6a'], ['--v2-stage-wine', '#6e1520'], ['--v2-stage-dop-red', '#a8222d'], ['--v2-stage-deals', '#9e1b27'], ['--v2-stage-beam', '#c9343f'], ['--v2-stage-deep-red', '#a20d25'], ['--v2-stage-cocoa', '#2a1f1a'], ['--v2-stage-pepper', '#2a1205'], ['--v2-stage-gold', '#ffc531'], ['--v2-stage-primary', '#c8102e'], ['--v2-stage-deals-paper', '#fff1c9'], ['--v2-stage-green-paper', '#dcf1e3'], ['--v2-stage-news-paper', '#d3e2fd'], ['--v2-stage-community', '#c2364f'], ['--v2-stage-community-shadow', '#b02d45'], ['--v2-stage-community-paper', '#ffe4e0'], ['--v2-stage-line', '#d9cbbe'], ['--v2-stage-group-light', '#25884a'], ['--v2-stage-combo-outline', '#b5dcc3'], ['--v2-stage-sweet-ink', '#173d1e'], ['--v2-stage-shelf-paper', '#ffe9dc'], ['--v2-stage-shelf-word', '#dc560a'], ['--v2-stage-shelf-sun', '#ffc531'], ['--v2-stage-shelf-leaf', '#1c7a45'], ['--v2-stage-shelf-milk', '#fff4e8'], ['--v2-stage-shelf-line', '#e8b89a']]);
function removeApprovedStageDeclarations(path, source){
  if(path!==v2Root+'tokens/stage-v2.css')return source;
  return source.replace(/^([ \t]*)(--v2-stage-[\w-]+):\s*(#[\da-f]{6});[ \t]*$/gim,
    (line,indent,name,value)=>stageTokens.get(name)===value.toLowerCase()?indent+name+': var(--approved-stage-color);':line);
}
function copiedV1Sheet(path){
  if(!path.startsWith(v2Root))return undefined;
  const rel=path.slice(v2Root.length);
  return rel.startsWith('sfc/') ? root+rel.slice(4).replace(/\.css$/i,'.vue') : root+'assets/styles/'+rel;
}

function colors(source) {
  const clean=source.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g,'').replace(/url\([^)]*\)/gi,'').replace(/(?:href|id)\s*=\s*["'][^"']*["']/gi,'');
  const found=[];
  const pattern= /#[\da-f]{8}\b|#[\da-f]{6}\b|#[\da-f]{4}\b|#[\da-f]{3}\b|\b(?:rgba?|hsla?|hwb|oklch|oklab|lch|lab|color)\([^()]*(?:\([^()]*\)[^()]*)*\)/gi;
  for(const m of clean.matchAll(pattern)) {
    const tail=clean.slice(m.index+m[0].length);
    if(m[0][0]==='#' && /^\s*(?:[.{:#>~+]|\[)/.test(tail)) continue;
    found.push(m[0].toLowerCase().replace(/\s+/g,''));
  }
  return found;
}
function additions(before,after){
 const counts=new Map();for(const c of colors(before))counts.set(c,(counts.get(c)||0)+1);
 return colors(after).filter(c=>{const n=counts.get(c)||0;if(n){counts.set(c,n-1);return false;}return true;});
}
function main(){
 if(process.argv[2]==='--self-test'){
  assert.deepEqual(additions('a{color:#abc}','a{color:#abc;padding:2px}'),[]);
  assert.deepEqual(additions('','a{color:#abc;background:rgb(1, 2, 3)}'),['#abc','rgb(1,2,3)']);
  assert.deepEqual(additions('','a{color:var(--commerce-action);background:color-mix(in srgb,var(--commerce-action),transparent)}'),[]);
  assert.deepEqual(additions('a{color:#abc}','a{color:#abc}b{color:#abc}'),['#abc']);
  assert.deepEqual(additions('','#abc:hover{color:currentColor} a{fill:url(#abc)}'),[]);
  assert.deepEqual(additions('','a{color:rgb(\n1,2,3)}'),['rgb(1,2,3)']);
  console.log('Color guard self-tests passed (6).');return;
 }
 const [base,head='HEAD']=process.argv.slice(2);if(!base)throw new Error('Usage: lint:colors -- <base> <head>');
 const paths=git('diff','--no-renames','--name-only','--diff-filter=AM','-z',base,head,'--',root).split('\0').filter(p=>/\.(css|scss|vue|ts|tsx|js|jsx|html|svg)$/.test(p));
 const oldPaths=new Set(git('ls-tree','-r','--name-only','-z',base,'--',root).split('\0'));
 const failures=[];
 for(const p of paths){
   const inherited=copiedV1Sheet(p);
   const source=oldPaths.has(p)?p:inherited&&oldPaths.has(inherited)?inherited:undefined;
   const before=source?removeApprovedStageDeclarations(p,git('show',base+':'+source)):'';
   const after=removeApprovedStageDeclarations(p,git('show',head+':'+p));
   for(const color of additions(before,after))failures.push(p+' — '+color);
 }
 if(failures.length){console.error('New raw Storefront colors detected:\n'+failures.join('\n'));process.exitCode=1;}else console.log('Storefront color token check passed ('+paths.length+' changed files).');
}
main();
