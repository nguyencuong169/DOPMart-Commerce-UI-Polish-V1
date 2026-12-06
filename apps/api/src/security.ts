import { randomBytes, scryptSync, timingSafeEqual, createHmac, createHash } from 'node:crypto';
export const roles = ['SUPER_ADMIN','STORE_MANAGER','PRODUCT_MANAGER','WAREHOUSE_STAFF','SALES_STAFF','STAFF'] as const;
export const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
export const randomToken=()=>randomBytes(32).toString('base64url');
export function hashPassword(password:string){const salt=randomBytes(16).toString('hex');return salt+':'+scryptSync(password,salt,64).toString('hex');}
export function verifyPassword(password:string,stored:string){try{const [salt,hash]=stored.split(':');const expected=Buffer.from(hash,'hex');const actual=scryptSync(password,salt,64);return expected.length===actual.length&&timingSafeEqual(expected,actual);}catch{return false;}}
function secret(){const s=process.env.JWT_SECRET;if(!s||s.length<32)throw new Error('JWT_SECRET must contain at least 32 characters');return s;}
const encode=(x:unknown)=>Buffer.from(JSON.stringify(x)).toString('base64url');
const sign=(s:string)=>createHmac('sha256',secret()).update(s).digest('base64url');
export function issueAccess(sub:string,sid:string){const body=encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub,sid,iss:'dopmart',aud:'admin',exp:Math.floor(Date.now()/1000)+900});return body+'.'+sign(body);}
export function verifyAccess(token:string):{sub:string;sid:string}{if(token.length>4096)throw Error('token length');const [h,b,s,...rest]=token.split('.');if(!h||!b||!s||rest.length)throw Error('token');const expected=Buffer.from(sign(h+'.'+b));const actual=Buffer.from(s);if(expected.length!==actual.length||!timingSafeEqual(expected,actual))throw Error('signature');const header=JSON.parse(Buffer.from(h,'base64url').toString());const payload=JSON.parse(Buffer.from(b,'base64url').toString());if(header.alg!=='HS256'||payload.iss!=='dopmart'||payload.aud!=='admin'||!Number.isSafeInteger(payload.exp)||payload.exp<=Date.now()/1000||typeof payload.sub!=='string'||typeof payload.sid!=='string')throw Error('claims');return payload;}
