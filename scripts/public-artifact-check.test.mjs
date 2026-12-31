import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,symlink,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {publicArtifactViolations} from './public-artifact-check.mjs';
test('only explicit compiled artifacts allowed, no source maps, dotfiles, raw HTML or symlinks',async()=>{
 const root=await mkdtemp(join(tmpdir(),'dop-artifact-'));
 const outside=await mkdtemp(join(tmpdir(),'dop-artifact-link-'));
 try{
  await mkdir(join(root,'assets'));await writeFile(join(root,'index.html'),'fixture');await writeFile(join(root,'assets','bundle-A1b2C3d4.js'),'fixture');
  assert.deepEqual(publicArtifactViolations(root),[]);
  for(const [name,body] of [['.env','fixture'],['DOP-Mart.html','fixture'],['assets/bundle.js.map','fixture'],['schema.sql','fixture'],['assets/sourcemap-A1b2C3d4.js','//# sourceMappingURL=data:application/json;base64,fixture'],['assets/raw.js','fixture']])await writeFile(join(root,name),body);
  if(process.platform==='win32')await symlink(outside,join(root,'assets','linked.js'),'junction');
  else await symlink(join(root,'index.html'),join(root,'assets','linked.js'));
  assert.deepEqual(publicArtifactViolations(root).sort(),['.env','DOP-Mart.html','assets/bundle.js.map','assets/linked.js','assets/raw.js','assets/sourcemap-A1b2C3d4.js','schema.sql'].sort());
 }finally{await rm(root,{recursive:true,force:true});await rm(outside,{recursive:true,force:true})}
});
