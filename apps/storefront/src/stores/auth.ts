import { defineStore } from 'pinia';
import { computed, reactive } from 'vue';
import {connected, request} from '../services/customer';
import type { Address } from '../types';
export const showNotificationPreferences = computed(() => connected.value && import.meta.env.BASE_URL !== '/live/');
export const auth=reactive({profile:{name:'',phone:'',email:'',dob:'',tier:'',points:0},addresses:[] as Address[],payment:'qr',tab:'overview',signedIn:false});
export async function loadProfile(){try{const p=await request<{name:string;email:string;phone:string|null}>('/commerce/profile');Object.assign(auth.profile,{name:p.name,email:p.email||'',phone:p.phone||''});}catch(e){console.error('loadProfile',e);}}
export async function loadAddresses(){try{const rows=await request<{id:string;recipient:string;phone:string;address:string}[]>('/commerce/addresses');auth.addresses.splice(0,auth.addresses.length,...rows.map(a=>({id:a.id,label:a.recipient,detail:a.address,isDefault:false,type:'home',recipient:a.recipient,phone:a.phone})));}catch(e){console.error('loadAddresses',e);}}

export const useAuthStore = defineStore('auth', () => ({ auth, loadProfile, loadAddresses }));
