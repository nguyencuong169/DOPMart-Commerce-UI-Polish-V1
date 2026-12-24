import * as customer from '../services/customer';
import { createId } from './createId';

type GroupDraft={name:string;durationMinutes:number};
type PendingGroupCreate=GroupDraft&{key:string};
const prefix = 'dopmart.group.create.pending.';
const keyPattern=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const inMemory = new Map<string,PendingGroupCreate>();
// Store only this tab's unfinished creation request, per authenticated customer.
// The same operation (including requested duration) is repeated after reload.
export function pendingGroupCreate(owner: string): PendingGroupCreate | null {
  if (!owner) return null;
  try {
    const raw=sessionStorage.getItem(prefix+owner);
    if(raw){
      const saved=JSON.parse(raw) as PendingGroupCreate;
      if(saved && keyPattern.test(saved.key) && typeof saved.name==='string' && saved.name.length<=100 && [15,30,60].includes(saved.durationMinutes)) return saved;
    }
  } catch { /* storage unavailable or corrupted */ }
  return inMemory.get(owner) || null;
}
export function beginGroupCreate(owner: string,draft:GroupDraft):PendingGroupCreate {
  const pending=pendingGroupCreate(owner) || {...draft,key:createId()};
  inMemory.set(owner,pending);
  try { sessionStorage.setItem(prefix + owner,JSON.stringify(pending)); } catch { /* same-tab memory fallback */ }
  return pending;
}
export function finishGroupCreate(owner: string, key: string) {
  if (pendingGroupCreate(owner)?.key !== key) return;
  inMemory.delete(owner);
  try { sessionStorage.removeItem(prefix + owner); } catch { /* reconcile on retry */ }
}
export async function createGroupWithRecovery<T>(draft:GroupDraft):Promise<T> {
  if(!customer.checkoutOwner.value) await customer.refreshProfile();
  const owner=customer.checkoutOwner.value;
  if(!owner || !customer.connected.value) throw Error('Customer identity unavailable');
  const pending=beginGroupCreate(owner,draft);
  const group=await customer.request<T>('/commerce/group-orders','POST',pending);
  if(owner!==customer.checkoutOwner.value || !customer.connected.value) throw Error('Customer session changed');
  finishGroupCreate(owner,pending.key);
  return group;
}
