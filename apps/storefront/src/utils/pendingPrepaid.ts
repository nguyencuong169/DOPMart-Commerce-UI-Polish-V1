// Keep an uncertain purchase intent in the current tab, scoped to the verified customer.
// Never replay it automatically; the same key is used only for explicit recovery.
export type PendingPrepaid = { key: string; planId: string; mode: 'self' | 'gift'; recipientEmail: string };
const prefix = 'dopmart.prepaid.pending.v1.';
const pending = new Map<string, PendingPrepaid>();
const validId = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(value);
function valid(row: unknown): row is PendingPrepaid {
  if (!row || typeof row !== 'object') return false;
  const value = row as Partial<PendingPrepaid>;
  return validId(value.key) && validId(value.planId) && (value.mode === 'self' || value.mode === 'gift') &&
    typeof value.recipientEmail === 'string' && value.recipientEmail.length <= 254 &&
    (value.mode === 'gift' || !value.recipientEmail);
}
export function readPendingPrepaid(owner: string): PendingPrepaid | null {
  if (!owner) return null;
  if (pending.has(owner)) return pending.get(owner)!;
  try {
    const row: unknown = JSON.parse(sessionStorage.getItem(prefix + owner) ?? 'null');
    return valid(row) ? row : null;
  } catch { return null; }
}
export function markPendingPrepaid(owner: string, value: PendingPrepaid) {
  if (!owner || !valid(value)) return;
  pending.set(owner, value);
  try { sessionStorage.setItem(prefix + owner, JSON.stringify(value)); } catch { /* same-tab navigation retains memory */ }
}
export function finishPendingPrepaid(owner: string, key: string) {
  if (readPendingPrepaid(owner)?.key !== key) return;
  pending.delete(owner);
  try { sessionStorage.removeItem(prefix + owner); } catch { /* subsequent reads still reconcile against wallet */ }
}
