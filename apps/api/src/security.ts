import { randomBytes, scrypt, scryptSync, timingSafeEqual, createHmac, createHash } from 'node:crypto';
export const roles = ['SUPER_ADMIN','STORE_MANAGER','PRODUCT_MANAGER','WAREHOUSE_STAFF','SALES_STAFF','STAFF'] as const;
export const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
export const randomToken=()=>randomBytes(32).toString('base64url');
export function hashPassword(password:string){const salt=randomBytes(16).toString('hex');return salt+':'+scryptSync(password,salt,64).toString('hex');}
export function verifyPassword(password:string,stored:string){try{const [salt,hash]=stored.split(':');const expected=Buffer.from(hash,'hex');const actual=scryptSync(password,salt,64);return expected.length===actual.length&&timingSafeEqual(expected,actual);}catch{return false;}}
// The CLI helpers above remain synchronous for migrations/seeding. HTTP auth uses
// a strictly bounded async KDF so password work cannot block the event loop or
// create an unbounded libuv queue.
export class PasswordWorkBusy extends Error {}
// Queue only a bounded office-login burst. Credentials never enter an unbounded
// libuv queue; overload and wait timeout still return the normal 429 response.
export class PasswordWorkLimiter {
 private active = 0;
 private readonly queue: {grant:()=>void; timer: ReturnType<typeof setTimeout>}[] = [];
 private readonly maxActive:number;
 private readonly maxQueued:number;
 private readonly waitMs:number;
 constructor(maxActive=4,maxQueued=64,waitMs=5_000){this.maxActive=maxActive;this.maxQueued=maxQueued;this.waitMs=waitMs}
 async acquire():Promise<()=>void>{
  if(this.active<this.maxActive && this.queue.length===0){this.active++;return this.releaseOnce()}
  if(this.queue.length>=this.maxQueued)throw new PasswordWorkBusy('Password verification busy');
  return new Promise((resolve,reject)=>{
   const entry={grant:()=>{clearTimeout(entry.timer);resolve(this.releaseOnce())},timer:setTimeout(()=>{
    const index=this.queue.indexOf(entry);
    if(index!==-1)this.queue.splice(index,1);
    reject(new PasswordWorkBusy('Password verification busy'));
   },this.waitMs)};
   this.queue.push(entry);
  });
 }
 private releaseOnce():()=>void{
  let released=false;
  return ()=>{
   if(released)return;released=true;
   const next=this.queue.shift();
   if(next)next.grant();else this.active--;
  };
 }
}
const passwordWork=new PasswordWorkLimiter();
async function derivePassword(password: string, salt: string): Promise<Buffer> {
 const release=await passwordWork.acquire();
 try {
  return await new Promise<Buffer>((resolve, reject) => scrypt(password, salt, 64, (error, key) => error ? reject(error) : resolve(key)));
 } finally { release(); }
}
export async function hashPasswordAsync(password: string): Promise<string> {
 const salt = randomBytes(16).toString('hex');
 return salt + ':' + (await derivePassword(password, salt)).toString('hex');
}
// An absent/invalid record still incurs the same KDF work as a valid record.
// The dummy result is always rejected regardless of the supplied password.
const DUMMY_SALT = '00'.repeat(16);
const DUMMY_HASH = Buffer.alloc(64);
export async function verifyPasswordAsync(password: string, stored?: string | null): Promise<boolean> {
 const match = stored?.match(/^([0-9a-f]{32}):([0-9a-f]{128})$/i);
 const expected = match ? Buffer.from(match[2], 'hex') : DUMMY_HASH;
 const actual = await derivePassword(password, match?.[1] ?? DUMMY_SALT);
 const equal = timingSafeEqual(expected, actual);
 return !!match && equal;
}
function secret(){const s=process.env.JWT_SECRET;if(!s||s.length<32)throw new Error('JWT_SECRET must contain at least 32 characters');return s;}
const encode=(x:unknown)=>Buffer.from(JSON.stringify(x)).toString('base64url');
const sign=(s:string)=>createHmac('sha256',secret()).update(s).digest('base64url');
export function issueAccess(sub:string,sid:string){const body=encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub,sid,iss:'dopmart',aud:'admin',exp:Math.floor(Date.now()/1000)+900});return body+'.'+sign(body);}
export function verifyAccess(token:string):{sub:string;sid:string}{if(token.length>4096)throw Error('token length');const [h,b,s,...rest]=token.split('.');if(!h||!b||!s||rest.length)throw Error('token');const expected=Buffer.from(sign(h+'.'+b));const actual=Buffer.from(s);if(expected.length!==actual.length||!timingSafeEqual(expected,actual))throw Error('signature');const header=JSON.parse(Buffer.from(h,'base64url').toString());const payload=JSON.parse(Buffer.from(b,'base64url').toString());if(header.alg!=='HS256'||payload.iss!=='dopmart'||payload.aud!=='admin'||!Number.isSafeInteger(payload.exp)||payload.exp<=Date.now()/1000||typeof payload.sub!=='string'||typeof payload.sid!=='string')throw Error('claims');return payload;}
