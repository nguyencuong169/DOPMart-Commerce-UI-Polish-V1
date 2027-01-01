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

// A claim is recovered only after an explicit attempt. Store the non-secret
// purchase identity, not the bearer claim code, and scope it to the account.
const claimPrefix = 'dopmart.prepaid.claim-pending.v1.';
const pendingClaims = new Map<string, string>();
export function readPendingClaim(owner: string): string | null {
  if (!owner) return null;
  if (pendingClaims.has(owner)) return pendingClaims.get(owner)!;
  try {
    const value = sessionStorage.getItem(claimPrefix + owner);
    return validId(value) ? value : null;
  } catch { return null; }
}
export function markPendingClaim(owner: string, purchaseId: string) {
  if (!owner || !validId(purchaseId)) return;
  pendingClaims.set(owner, purchaseId);
  try { sessionStorage.setItem(claimPrefix + owner, purchaseId); } catch { /* same-tab navigation retains memory */ }
}
export function finishPendingClaim(owner: string, purchaseId: string) {
  if (!owner || readPendingClaim(owner) !== purchaseId) return;
  pendingClaims.delete(owner);
  try { sessionStorage.removeItem(claimPrefix + owner); } catch { /* readback remains account-scoped */ }
}
