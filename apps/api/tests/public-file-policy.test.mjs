import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,symlink,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {forbiddenPublicArtifact,publicRasterFile} from '../src/public-file-policy.ts';
test('source, dotfile and encoded secret probes are denied instead of SPA fallback',()=>{
 for(const p of ['/.env','/.git/config','/%2eenv','/%252eenv','/apps/api/index','/graphify-out/graph.json','/assets/app.js.map','/foo.sql','/package.json'])assert.ok(forbiddenPublicArtifact(p),p);
 for(const p of ['/','/products','/products/sku-1','/assets/index-A1234.js','/licenses/font.txt'])assert.ok(!forbiddenPublicArtifact(p),p);
});
test('uploads allow raster files in the dedicated real root, never other files or external symlinks',async()=>{
 const tmp=await mkdtemp(join(tmpdir(),'dop-public-file-'));
 try{
  const root=join(tmp,'products');await mkdir(root);await mkdir(join(root,'sku'));
  await writeFile(join(root,'sku','sample.webp'),'fixture');await writeFile(join(root,'secret.txt'),'no');await writeFile(join(tmp,'outside.webp'),'no');
  let linked='linked.webp';
  if(process.platform==='win32'){
   const outsideDir=join(tmp,'outside');await mkdir(outsideDir);await writeFile(join(outsideDir,'linked.webp'),'no');
   await symlink(outsideDir,join(root,'linked'),'junction');linked='linked/linked.webp';
  }else await symlink(join(tmp,'outside.webp'),join(root,linked));
  assert.ok(await publicRasterFile(root,'sku/sample.webp'));
  for(const path of ['secret.txt','../outside.webp','%2e%2e/outside.webp',linked,'sku/missing.webp','sku//sample.webp'])assert.equal(await publicRasterFile(root,path),false,path);
 }finally{await rm(tmp,{recursive:true,force:true});}
});
