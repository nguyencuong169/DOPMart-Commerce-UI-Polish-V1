import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rename,unlink,readdir,symlink,rm,utimes,realpath,rmdir} from 'node:fs/promises';
import {join,basename,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import sharp from 'sharp';
import {findProductThumbnail,generateProductThumbnails,productThumbnailWidth,removeProductThumbnails} from '../src/product-thumbnails.ts';

async function fixture(t){
 const root=await mkdtemp(join(tmpdir(),'dop-thumbs-'));
 const bundle=join(root,'bundle'),runtime=join(root,'runtime');
 await mkdir(join(bundle,'sku-1'),{recursive:true});await mkdir(join(runtime,'sku-1'),{recursive:true});
 t.after(()=>rm(root,{recursive:true,force:true}));
 const create=async(color)=>{
  const data=Buffer.alloc(960*1200*4);
  // Real transparent canvas with a detailed package: avoid solid color that
  // already compresses to a few bytes and deliberately has no derivative.
  let seed=(color+1)*123456789;
  for(let y=30;y<1170;y++)for(let x=100;x<860;x++){
   const i=(y*960+x)*4;
   seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
   data[i]=seed&255;data[i+1]=(seed>>>8)&255;data[i+2]=(seed>>>16)&255;data[i+3]=255;
  }
  return sharp(data,{raw:{width:960,height:1200,channels:4}}).webp({lossless:true}).toBuffer();
 };
 return {bundle,runtime,create};
}
test('as-built 320/640 thumbnails preserve transparent extent, aspect and source; no request-time resize',async t=>{
 const {bundle,runtime,create}=await fixture(t),relative='sku-1/pack.webp',path=join(bundle,relative),bytes=await create(20);
 await writeFile(path,bytes);
 assert.equal(await findProductThumbnail([runtime,bundle],relative,320),null);
 const result=await generateProductThumbnails(bundle,relative);
 assert.equal(result.created,2);assert.ok(result.bytesSaved>0);
 for(const width of [320,640]){
  const derivative=await findProductThumbnail([runtime,bundle],relative,width);
  assert.ok(derivative);
  // Buffer input avoids libvips holding the generated file open on Windows.
  const derivativeBytes=await readFile(derivative);
  const metadata=await sharp(derivativeBytes).metadata();
  assert.equal(metadata.width,width);assert.equal(metadata.height,width*1.25);assert.equal(metadata.hasAlpha,true);
  assert.ok(derivativeBytes.length<bytes.length);
  const pixel=await sharp(derivativeBytes).extract({left:0,top:0,width:1,height:1}).raw().toBuffer();
  assert.equal(pixel[3],0);
 }
 assert.deepEqual(await readFile(path),bytes);
 assert.deepEqual(await generateProductThumbnails(bundle,relative),{created:0,bytesSaved:0});
 assert.equal(productThumbnailWidth('320'),320);
 for(const invalid of ['128','640.0',['320'],'1000000',640])assert.equal(productThumbnailWidth(invalid),undefined);
 for(const bad of ['../sku-1/pack.webp','%2e%2e/sku-1/pack.webp','.thumbnails/x.webp','sku-1%5cpack.webp','sku-1/%00pack.webp'])assert.equal(await findProductThumbnail([bundle],bad,320),null);
});
test('same-path generation mismatch or runtime shadow falls back to the exact current source',async t=>{
 const {bundle,runtime,create}=await fixture(t),relative='sku-1/pack.webp',path=join(bundle,relative);
 const first=await create(33),second=await create(127);
 await writeFile(path,first);await generateProductThumbnails(bundle,relative);
 const previous=await findProductThumbnail([bundle],relative,640);assert.ok(previous);
 const time=new Date('2025-12-24T12:00:00Z');await utimes(path,time,time);
 await generateProductThumbnails(bundle,relative);
 const original=await findProductThumbnail([bundle],relative,640);assert.ok(original);
 // Atomic same-format overwrite at original path, preserving exact mtime.
 await writeFile(path+'.tmp',second);await utimes(path+'.tmp',time,time);await rename(path+'.tmp',path);
 assert.equal(await findProductThumbnail([bundle],relative,640),null);
 await generateProductThumbnails(bundle,relative);
 const updated=await findProductThumbnail([bundle],relative,640);assert.ok(updated);assert.notEqual(updated,original);
 assert.notDeepEqual(await readFile(updated),await readFile(original));
 await removeProductThumbnails(bundle,relative,true);assert.equal(await findProductThumbnail([bundle],relative,640),updated);
 assert.ok(!(await readdir(join(bundle,'.thumbnails'))).includes(basename(original)));
 // Runtime path must win over bundled asset even when its derivative is absent.
 await writeFile(join(runtime,relative),first);
 assert.equal(await findProductThumbnail([runtime,bundle],relative,640),null);
 await generateProductThumbnails(runtime,relative);
 const runtimeDerivative=await findProductThumbnail([runtime,bundle],relative,640);
 assert.ok(runtimeDerivative);
 assert.equal(dirname(runtimeDerivative),join(await realpath(runtime),'.thumbnails'));
 await unlink(join(runtime,relative));assert.equal(await findProductThumbnail([runtime,bundle],relative,640),updated);
 // An unsafe source must never be used to locate a derivative.
 if(process.platform==='win32'){
  await rmdir(join(runtime,'sku-1'));
  await symlink(join(bundle,'sku-1'),join(runtime,'sku-1'),'junction');
 }else await symlink(join(bundle,relative),join(runtime,relative));
 assert.equal(await findProductThumbnail([runtime,bundle],relative,640),null);
});
test('mutable SKU covers never generate or select a derivative, even with same format replacement',async t=>{
 const {bundle,runtime,create}=await fixture(t),relative='sku-1/cover.webp',path=join(runtime,relative);
 const first=await create(10),second=await create(60);
 await writeFile(path,first);assert.equal((await generateProductThumbnails(runtime,relative)).created,0);
 assert.equal(await findProductThumbnail([runtime,bundle],relative,320),null);
 await writeFile(path+'.tmp',second);await rename(path+'.tmp',path);
 assert.deepEqual(await readFile(path),second);
 assert.equal(await findProductThumbnail([runtime,bundle],relative,640),null);
});
