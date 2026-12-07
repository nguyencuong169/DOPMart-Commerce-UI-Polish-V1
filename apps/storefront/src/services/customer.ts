import {ref} from 'vue';
import type {Product} from '../types';
export const remote=import.meta.env.VITE_API_MODE!=='mock';
const base=import.meta.env.VITE_API_BASE_URL||'http://localhost:3000/api';
let token=''; export const connected=ref(false); export const busy=ref(false); export const error=ref('');
export type Quote={subtotal:number;shippingFee:number;discount:number;total:number};
export type ServerCart={productId:string;quantity:number;product:Product & {active:boolean}}[];
export type ServerOrder={id:string;checkoutKey?:string|null;createdAt:string;status:string;total:number;payment:string;recipient?:string;phone?:string;address?:string;subtotal?:number;shippingFee?:number;discount?:number;combos?:{comboId:string;name:string;quantity:number;unitPrice:number}[];groupOrder?:{id:string;name:string}|null;items:{productId:string;quantity:number;unitPrice?:number;sourceComboId?:string|null}[]};
export async function request<T>(path:string,method='GET',body?:unknown):Promise<T>{const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});if(!r.ok){if(r.status===401){token='';connected.value=false;}throw Error('API '+r.status);}return r.json() as Promise<T>;}
export async function login(email:string,password:string,name?:string){if(name)await request('/customer/register','POST',{email,password,name});const result=await request<{token:string}>('/customer/login','POST',{email,password});token=result.token;connected.value=true;}
export async function logout(){try{await request('/commerce/logout','POST');}finally{token='';connected.value=false;}}
