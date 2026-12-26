// Private QA builds are intentionally not publishable artifacts. Inspect compiled
// public roots only, without ever opening or displaying a potentially secret file.
import {readdirSync,lstatSync,existsSync,rmSync,cpSync,readFileSync,mkdtempSync,renameSync} from 'node:fs';
import {resolve,relative,join,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
const assetExtension=/\.(?:js|css|woff2?|otf|ttf|png|jpe?g|webp|avif|svg|ico|mp4|webm|gif)$/i;
export function publicArtifactViolations(directory){
 const root=resolve(directory),problems=[];
 if(!existsSync(root)||!lstatSync(root).isDirectory())return ['missing release directory'];
 function walk(dir){
  for(const name of readdirSync(dir)){
   const path=join(dir,name),rel=relative(root,path).split(sep).join('/'),info=lstatSync(path);
   if(info.isSymbolicLink()||name.startsWith('.')){problems.push(rel);continue;}
   if(info.isDirectory()){walk(path);continue;}
   if(!info.isFile()){problems.push(rel);continue;}
   const valid=/^(?:index(?:-v[23])?\.html|robots\.txt|OFL\.txt|danh-muc\/index\.html)$/.test(rel) ||
    /^licenses\/[\w.-]+\.txt$/i.test(rel) ||
    /^assets(?:-v[23])?\//.test(rel)&&assetExtension.test(rel);
   if(!valid){problems.push(rel);continue;}
   if(/\.(?:js|css)$/i.test(rel)){
    if(!/-[\w-]{8}\.(?:js|css)$/.test(name) || /(?:^|\n)\s*(?:\/\/[#@]|\/\*[#@])\s*sourceMappingURL\s*=|sourceMappingURL\s*=\s*data:/i.test(readFileSync(path,'utf8')))problems.push(rel);
   }
  }
 }
 walk(root);return problems;
}
export function prepareStorefrontRelease(source='apps/storefront/dist-dual',destination='dist'){
 const src=resolve(source),dest=resolve(destination);
 if(!existsSync(join(src,'index.html')))throw new Error('Build Storefront before preparing public release.');
 // Only erase the designated build output, never an arbitrary user path.
 if(dest!==resolve('dist'))throw new Error('Release destination must be root dist.');
 const temporary=mkdtempSync(resolve('.dist-release-'));
 try{
  cpSync(src,temporary,{recursive:true,filter:path=>!relative(src,path).split(sep).some(part=>part.startsWith('.'))});
  const failures=publicArtifactViolations(temporary);
  if(failures.length)throw new Error('Unexpected public artifact paths: '+failures.join(', '));
  rmSync(dest,{recursive:true,force:true});
  renameSync(temporary,dest);
 }finally{rmSync(temporary,{recursive:true,force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 try{
  if(process.argv[2]==='--prepare-storefront')prepareStorefrontRelease();
  else{
   const dirs=process.argv.slice(2);
   if(!dirs.length)throw Error('Specify compiled release folders');
   for(const dir of dirs){
    const failures=publicArtifactViolations(dir);
    if(failures.length)throw Error(dir+': unexpected public artifact paths: '+failures.join(', '));
    console.log('Public artifact allowlist passed: '+dir);
   }
  }
 }catch(e){console.error(e.message);process.exitCode=1;}
}
