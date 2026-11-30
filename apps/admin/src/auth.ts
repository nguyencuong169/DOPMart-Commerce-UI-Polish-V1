import { ref } from 'vue';
const base=import.meta.env.VITE_API_BASE_URL||'http://localhost:3000/api';
export const staff=ref<{id:string;name:string;email:string;role:string}|null>(null);
let access='',refresh='';
async function request(path:string,body?:unknown){const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+access},body:body===undefined?undefined:JSON.stringify(body)});if(!r.ok)throw Error('Yêu cầu thất bại ('+r.status+')');return r.json();}
export async function login(email:string,password:string){const t=await request('/auth/login',{email,password});access=t.accessToken;refresh=t.refreshToken;staff.value=await request('/auth/session');}
export async function checkSession(){if(!access)return false;try{staff.value=await request('/auth/session');return true;}catch{try{const t=await request('/auth/refresh',{refreshToken:refresh});access=t.accessToken;refresh=t.refreshToken;staff.value=await request('/auth/session');return true;}catch{access='';refresh='';staff.value=null;return false;}}}
export async function logout(){try{await request('/auth/logout',{});}finally{access='';refresh='';staff.value=null;}}

export async function adminRequest<T>(path:string,method='GET',body?:unknown):Promise<T>{if(!await checkSession())throw Error('Phiên đăng nhập hết hạn');const r=await fetch(base+ '/admin'+path,{method,headers:{'Content-Type':'application/json',Authorization:'Bearer '+access},body:body===undefined?undefined:JSON.stringify(body)});if(!r.ok)throw Error('API: '+r.status);return r.json() as Promise<T>;}
