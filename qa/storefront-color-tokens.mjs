import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
const git = (...args) => execFileSync('git', args, {encoding:'utf8',maxBuffer:32*1024*1024});
const root='apps/storefront/src/';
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
 const failures=[];for(const p of paths){const before=oldPaths.has(p)?git('show',base+':'+p):'';const after=git('show',head+':'+p);for(const color of additions(before,after))failures.push(p+' — '+color);}
 if(failures.length){console.error('New raw Storefront colors detected:\n'+failures.join('\n'));process.exitCode=1;}else console.log('Storefront color token check passed ('+paths.length+' changed files).');
}
main();
