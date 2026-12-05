import { defineStore } from 'pinia';
import { reactive, watch } from 'vue';
import {remote, request} from '../services/customer';
import type { Address } from '../types';
import { DEFAULT_USER, DEFAULT_ADDRESSES } from '../data/mockData';
export function load<T>(key:string, fallback:T):T { try { const raw=localStorage.getItem(key); return raw ? JSON.parse(raw) ?? fallback : fallback; } catch { return fallback; } }
export const auth=reactive({profile:remote?{name:'',phone:'',email:'',dob:'',tier:'',points:0}:load('dop_v2_user',{...DEFAULT_USER}),addresses:remote?[] as Address[]:load<Address[]>('dop_v2_addr',DEFAULT_ADDRESSES.map(a=>({...a}))),payment:localStorage.getItem('dop_v2_pay')||'qr',tab:'overview',signedIn:false,offers:load('dop_demo_offers',true)});
watch(()=>auth.profile,v=>{if(!remote)localStorage.setItem('dop_v2_user',JSON.stringify(v))},{deep:true,flush:'sync'});
watch(()=>auth.offers,v=>localStorage.setItem('dop_demo_offers',JSON.stringify(v)));
export function signInDemo(contact:string,name?:string){ if(name)auth.profile.name=name.trim(); if(contact.includes('@'))auth.profile.email=contact.trim(); else auth.profile.phone=contact.trim(); auth.signedIn=true; }
export async function loadProfile(){if(!remote)return;try{const p=await request<{name:string;email:string;phone:string|null}>('/commerce/profile');Object.assign(auth.profile,{name:p.name,email:p.email||'',phone:p.phone||''});}catch(e){console.error('loadProfile',e);}}
export async function loadAddresses(){if(!remote)return;try{const rows=await request<{id:string;recipient:string;phone:string;address:string}[]>('/commerce/addresses');auth.addresses.splice(0,auth.addresses.length,...rows.map(a=>({id:a.id,label:a.recipient,detail:a.address,isDefault:false,type:'home',recipient:a.recipient,phone:a.phone})));}catch(e){console.error('loadAddresses',e);}}

export const useAuthStore = defineStore('auth', () => ({ auth, signInDemo, loadProfile, loadAddresses }));
