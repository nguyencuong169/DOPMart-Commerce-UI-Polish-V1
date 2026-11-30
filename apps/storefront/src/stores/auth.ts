import { defineStore } from 'pinia';
import { reactive, watch } from 'vue';
import {remote} from '../services/customer';
import { DEFAULT_USER, DEFAULT_ADDRESSES } from '../data/mockData';
export function load<T>(key:string, fallback:T):T { try { const raw=localStorage.getItem(key); return raw ? JSON.parse(raw) ?? fallback : fallback; } catch { return fallback; } }
export const auth=reactive({profile:remote?{name:'',phone:'',email:'',dob:'',tier:'',points:0}:load('dop_v2_user',{...DEFAULT_USER}),addresses:remote?[] as typeof DEFAULT_ADDRESSES:load('dop_v2_addr',DEFAULT_ADDRESSES.map(a=>({...a}))),payment:localStorage.getItem('dop_v2_pay')||'qr',tab:'overview',signedIn:false,offers:load('dop_demo_offers',true)});
watch(()=>auth.profile,v=>{if(!remote)localStorage.setItem('dop_v2_user',JSON.stringify(v))},{deep:true,flush:'sync'});
watch(()=>auth.offers,v=>localStorage.setItem('dop_demo_offers',JSON.stringify(v)));
export function signInDemo(contact:string,name?:string){ if(name)auth.profile.name=name.trim(); if(contact.includes('@'))auth.profile.email=contact.trim(); else auth.profile.phone=contact.trim(); auth.signedIn=true; }

export const useAuthStore = defineStore('auth', () => ({ auth, signInDemo }));
