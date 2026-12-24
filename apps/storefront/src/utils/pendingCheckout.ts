// Store only the opaque transaction key, scoped to the tab and customer.
const prefix = 'dopmart.checkout.pending.v1.';
export function pendingCheckout(owner: string): string | null {
  if (!owner) return null;
  try {
    const value = sessionStorage.getItem(prefix + owner);
    return value && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value) ? value : null;
  } catch { return null; }
}
export function markCheckout(owner: string, key: string) {
  if (!owner) return;
  try { sessionStorage.setItem(prefix + owner, key); } catch { /* In-memory retry still works. */ }
}
export function finishCheckout(owner: string, key: string) {
  if (pendingCheckout(owner) !== key) return;
  try { sessionStorage.removeItem(prefix + owner); } catch { /* Reconcile on next visit. */ }
}
