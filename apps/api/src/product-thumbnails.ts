import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, readdir, realpath, rename, unlink, writeFile } from 'node:fs/promises';
import { resolve, sep, basename } from 'node:path';

export const PRODUCT_THUMBNAIL_WIDTHS = [320, 640] as const;
export type ProductThumbnailWidth = typeof PRODUCT_THUMBNAIL_WIDTHS[number];
const CACHE_DIR = '.thumbnails';
const VERSION = 'webp-v2-q88-a100';
const MAX_SOURCE_BYTES = 5 * 1024 * 1024;
const MAX_SOURCE_PIXELS = 20_000_000;
let rendering = 0;
const digest = (s: string) => createHash('sha256').update(s).digest('hex');

export function productThumbnailWidth(value: unknown): ProductThumbnailWidth | undefined {
  return value === '320' ? 320 : value === '640' ? 640 : undefined;
}

function relativeRaster(path: string): string | null {
  try {
    if(path.includes('%'))return null;
    const decoded = decodeURIComponent(path);
    if (!/\.(?:png|jpe?g|webp)$/i.test(decoded) || /[\\\x00-\x1f:%?#]/.test(decoded)
      || decoded.split('/').some(p => !p || p.startsWith('.'))) return null;
    return decoded;
  } catch { return null; }
}

// Mutable covers are intentionally excluded. The original is overwritten in
// place under the SKU/extension; it must never select an earlier derivative.
function stableCover(path: string) { return /^cover\.(?:png|jpe?g|webp)$/i.test(basename(path)); }

async function sourceInfo(root: string, path: string) {
  const relative = relativeRaster(path);
  if (!relative) return null;
  try {
    const rootReal = await realpath(root);
    const source = resolve(rootReal, relative);
    if (!source.startsWith(rootReal + sep)) return null;
    const [sourceReal, stat] = await Promise.all([realpath(source), lstat(source, { bigint: true })]);
    if (sourceReal !== source || !stat.isFile() || stat.isSymbolicLink()) return null;
    // Nanosecond generation plus inode identity survives atomic replacement
    // even when size, extension and mtime are identical. Mutable covers still
    // bypass entirely, including filesystems with imprecise stat identities.
    const revision = digest([VERSION,stat.dev,stat.ino,stat.size,stat.mtimeNs,stat.ctimeNs].join(':'));
    return { rootReal, source, relative, stat, prefix: digest(relative), revision };
  } catch { return null; }
}

async function cacheDir(rootReal:string, create=false) {
  const dir = resolve(rootReal,CACHE_DIR);
  try {
    if(create) await mkdir(dir,{recursive:true});
    const [stat,actual]=await Promise.all([lstat(dir),realpath(dir)]);
    return stat.isDirectory()&&!stat.isSymbolicLink()&&actual===dir?dir:null;
  } catch { return null; }
}
type SourceInfo = NonNullable<Awaited<ReturnType<typeof sourceInfo>>>;
const thumbnailName=(i: SourceInfo,width: ProductThumbnailWidth)=>`${i.prefix}-${i.revision}-${width}.webp`;
async function cachedFile(dir:string,name:string) {
  const file=resolve(dir,name);
  try {
    const [stat,actual]=await Promise.all([lstat(file),realpath(file)]);
    return stat.isFile()&&!stat.isSymbolicLink()&&actual===file?file:null;
  } catch { return null; }
}

/** A public lookup only checks existing files. It never decodes/resizes images.
 * Resolve the same first visible source root as original raster serving, then
 * use that root's derivative or fall back to the original; do not search other
 * roots for a derivative of a different file that shares this relative path. */
export async function findProductThumbnail(roots: readonly string[], path: string, width: ProductThumbnailWidth): Promise<string|null> {
  if (!PRODUCT_THUMBNAIL_WIDTHS.includes(width)) return null;
  const relative=relativeRaster(path);
  if(!relative || stableCover(relative)) return null;
  for(const root of roots){
    // The first existing source, including a malformed or symlinked one,
    // blocks derivative lookup in subsequent roots. Static serving retains
    // authority over error/fallback semantics in this unusual case.
    try { await lstat(resolve(root,relative)); } catch(error){
      if ((error as NodeJS.ErrnoException).code==='ENOENT') continue;
      return null;
    }
    const info=await sourceInfo(root,path);
    if(!info || info.stat.size>BigInt(MAX_SOURCE_BYTES)) return null;
    const dir=await cacheDir(info.rootReal);
    return dir ? cachedFile(dir,thumbnailName(info,width)) : null;
  }
  return null;
}

/** Called only by build/precompute or authenticated legacy/UUID upload.
 * No request-time resize and no dependency on the derivative to save a photo. */
export async function generateProductThumbnails(root:string,path:string):Promise<{created:number;bytesSaved:number}> {
  let created=0,bytesSaved=0;
  const info=await sourceInfo(root,path);
  if(!info || stableCover(info.relative) || info.stat.size>BigInt(MAX_SOURCE_BYTES) || rendering>=2)
    return {created,bytesSaved};
  const dir=await cacheDir(info.rootReal,true);
  if(!dir) return {created,bytesSaved};
  rendering++;
  try {
    const pending:ProductThumbnailWidth[]=[];
    for(const width of PRODUCT_THUMBNAIL_WIDTHS)
      if(!await cachedFile(dir,thumbnailName(info,width)))pending.push(width);
    if(!pending.length) return {created,bytesSaved};
    const {default:sharp}=await import('sharp');
    const bytes=await readFile(info.source);
    if(bytes.length>MAX_SOURCE_BYTES) return {created,bytesSaved};
    const image=sharp(bytes,{limitInputPixels:MAX_SOURCE_PIXELS,failOn:'error'});
    const metadata=await image.metadata();
    if(!metadata.width || !metadata.height || (metadata.pages??1)>1) return {created,bytesSaved};
    for(const width of pending){
      if((metadata.autoOrient?.width??metadata.width)<=width)continue;
      const resized=await image.clone().autoOrient().resize({width,fit:'inside',withoutEnlargement:true})
        .webp({quality:88,alphaQuality:100,effort:3}).toBuffer();
      if(resized.byteLength>=bytes.byteLength)continue;
      const current=await sourceInfo(root,path);
      if(current?.revision!==info.revision)break;
      const tmp=resolve(dir,`.${randomUUID()}.tmp`);
      try {
        await writeFile(tmp,resized,{flag:'wx'});
        await rename(tmp,resolve(dir,thumbnailName(info,width)));
        created++;bytesSaved+=bytes.byteLength-resized.byteLength;
      } finally {await unlink(tmp).catch(()=>{});}
    }
  } catch { /* Unsupported images keep the exact original. */ }
  finally { rendering--; }
  return {created,bytesSaved};
}

export async function removeProductThumbnails(root:string,path:string,preserveCurrent=false){
  const relative=relativeRaster(path);
  if(!relative)return;
  const real=await realpath(root).catch(()=>null);
  if(!real)return;
  const dir=await cacheDir(real);
  if(!dir)return;
  const prefix=digest(relative);
  const info=preserveCurrent? await sourceInfo(root,path):null;
  const keep=new Set(info&&!stableCover(relative)?PRODUCT_THUMBNAIL_WIDTHS.map(w=>thumbnailName(info,w)):[]);
  for(const name of await readdir(dir)){
    if(!keep.has(name)&&new RegExp(`^${prefix}-[a-f0-9]{64}-(320|640)\\.webp$`).test(name))
      await unlink(resolve(dir,name)).catch(()=>{});
  }
}
