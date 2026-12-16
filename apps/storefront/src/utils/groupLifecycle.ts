type GroupLifecycle = { status: string; order?: { status: string } | null };

/** An ordered group stays active while being fulfilled; archiving never deletes its order. */
export function isGroupFinished(group: GroupLifecycle): boolean {
  return !['OPEN', 'LOCKED', 'ORDERED'].includes(group.status)
    || (group.status === 'ORDERED' && ['completed', 'cancelled'].includes(group.order?.status ?? ''));
}

export function groupDeliveryPhone(value: string): boolean {
  return /^\+?[0-9\s.-]{8,16}$/.test(value.trim()) && value.replace(/\D/g, '').length >= 8;
}

// Accept the V43 URL, the old storefront URL, or a bare invitation code.
// Parse only the code; never navigate to a pasted origin.
export function parseGroupInvite(raw:string){
 const value=raw.trim()
 const code=value.match(/(?:#tham-gia|\/group-order)\/([A-Za-z0-9_-]{1,200})(?:[?#/]|$)/)?.[1]??value
 return /^[A-Za-z0-9_-]{1,200}$/.test(code)?code:null
}
