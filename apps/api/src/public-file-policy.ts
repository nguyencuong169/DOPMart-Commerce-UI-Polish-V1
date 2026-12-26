import {realpath, lstat} from 'node:fs/promises';
import {resolve, sep} from 'node:path';

export function decodedPublicPath(path: string): string | null {
 try {
  const decoded=decodeURIComponent(path);
  if (decoded.includes('\\') || decoded.includes('%') || /[\u0000-\u001f]/.test(decoded)) return null;
  const segments=decoded.split('/');
  if (segments.some(s=>s.startsWith('.'))) return null;
  return decoded;
 } catch {return null;}
}
export function forbiddenPublicArtifact(path:string):boolean {
 const decoded=decodedPublicPath(path);
 if(decoded===null)return true;
 // Do not turn probes for internal files into the SPA document.
 return /^\/(?:src|apps|prototypes|graphify-out|node_modules|prisma|scripts|docs-internal)(?:\/|$)/i.test(decoded) ||
     /\.(?:map|ts|tsx|vue|sql|patch|pem|key|env|lock|log)$/i.test(decoded) ||
     /(?:^|\/)(?:package(?:-lock)?\.json|tsconfig\.json|AGENTS\.md|README\.md)$/i.test(decoded);
}

/** Restrict anonymous upload responses to expected raster files within the real
 * dedicated storage root. Never follow a link outside that root. */
export async function publicRasterFile(root:string,path:string):Promise<boolean>{
 const decoded=decodedPublicPath(path);
 if(!decoded || !/\.(?:png|jpe?g|webp)$/i.test(decoded)) return false;
 const relative=decoded.replace(/^\/+/, '');
 if(!relative || relative.split('/').some(s=>!s || s==='.' || s==='..'))return false;
 try {
  const rootReal=await realpath(root);
  const candidate=resolve(rootReal, relative);
  if(!candidate.startsWith(rootReal+sep))return false;
  const [target,info]=await Promise.all([realpath(candidate),lstat(candidate)]);
  return target.startsWith(rootReal+sep) && info.isFile()&&!info.isSymbolicLink();
 } catch{return false;}
}
