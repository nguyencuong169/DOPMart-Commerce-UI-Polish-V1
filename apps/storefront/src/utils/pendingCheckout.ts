// Store only the opaque transaction key, scoped to the tab and customer.
// An in-memory copy keeps route navigation safe when sessionStorage is denied.
const prefix = 'dopmart.checkout.pending.v1.';
const pending = new Map<string,string>();
const valid = (value: string | null | undefined): value is string =>
  !!value && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
export function pendingCheckout(owner: string): string | null {
  if (!owner) return null;
  const current = pending.get(owner);
  if (current) return current;
  try {
    const value = sessionStorage.getItem(prefix + owner);
    return valid(value) ? value : null;
  } catch { return null; }
}
export function markCheckout(owner: string, key: string) {
  if (!owner || !valid(key)) return;
  pending.set(owner,key);
  try { sessionStorage.setItem(prefix + owner, key); } catch { /* In-memory retry still works. */ }
}
export function finishCheckout(owner: string, key: string) {
  if (pendingCheckout(owner) !== key) return;
  if (pending.get(owner) === key) pending.delete(owner);
  try {
    if (sessionStorage.getItem(prefix + owner) === key) sessionStorage.removeItem(prefix + owner);
  } catch { /* Reconcile on next visit if storage contains an earlier key. */ }
}
