/** Session-local creation intent shared by V1/V3 and V43. The API binds the
 * key to the authenticated customer ID; never store a token or use an email.
 * A retry after a lost response must repeat the original name and duration. */
export type GroupDraft = { name: string; durationMinutes: number };
export type PendingGroupCreate = GroupDraft & { key: string };
export const GROUP_NAME_MAX_LENGTH = 100;
export function groupNameIssue(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return 'Vui lòng nhập tên nhóm / dự án.';
  return value.trim().length > GROUP_NAME_MAX_LENGTH ? 'Tên nhóm tối đa 100 ký tự.' : '';
}

type IntentStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;
const prefix = 'dopmart.group.create.pending.';
const keyPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const inMemory = new Map<string, PendingGroupCreate>();

function tabStorage(): IntentStorage | undefined {
  try { return globalThis.sessionStorage; } catch { return undefined; }
}

export function pendingGroupCreate(owner: string, storage = tabStorage()): PendingGroupCreate | null {
  if (!owner) return null;
  try {
    const raw = storage?.getItem(prefix + owner);
    if (raw) {
      const saved = JSON.parse(raw) as PendingGroupCreate;
      if (saved && keyPattern.test(saved.key) && typeof saved.name === 'string' && saved.name.length <= 100 && [15, 30, 60].includes(saved.durationMinutes)) return saved;
    }
  } catch { /* storage unavailable or corrupted */ }
  return inMemory.get(owner) || null;
}

// V43 already knows whether it has a pending intent before doing a profile
// read, avoiding an extra request on normal cart/hub rendering.
export function hasPendingGroupCreate(storage = tabStorage()): boolean {
  if (inMemory.size) return true;
  try {
    for (let i = 0; i < (storage?.length ?? 0); i++) {
      if (storage?.key(i)?.startsWith(prefix)) return true;
    }
  } catch { /* storage unavailable */ }
  return false;
}

export function beginGroupCreate(owner: string, draft: GroupDraft, createKey: () => string, storage = tabStorage()): PendingGroupCreate {
  let pending = pendingGroupCreate(owner, storage);
  if (!pending) {
    const issue = groupNameIssue(draft.name);
    if (issue) throw new Error(issue);
    pending = { ...draft, name: draft.name.trim(), key: createKey() };
  }
  inMemory.set(owner, pending);
  try { storage?.setItem(prefix + owner, JSON.stringify(pending)); } catch { /* same-tab memory fallback */ }
  return pending;
}

export function finishGroupCreate(owner: string, key: string, storage = tabStorage()) {
  if (pendingGroupCreate(owner, storage)?.key !== key) return;
  inMemory.delete(owner);
  try { storage?.removeItem(prefix + owner); } catch { /* reconcile on retry */ }
}

/** Both storefront engines use exactly this same retry contract. The caller
 * must capture a verified session and check that it still owns the response. */
export async function createGroupWithRecovery<T>(draft: GroupDraft, context: {
  owner: string;
  current: () => boolean;
  createKey: () => string;
  submit: (pending: PendingGroupCreate) => Promise<T>;
  storage?: IntentStorage;
  validateResponse?: (value: unknown) => boolean;
}): Promise<T> {
  if (!context.owner || !context.current()) throw Error('Customer identity unavailable');
  const pending = beginGroupCreate(context.owner, draft, context.createKey, context.storage);
  let group: T;
  try {
    group = await context.submit(pending);
  } catch (error) {
    const failure = error as { reason?: string; code?: string; status?: number } | null;
    if (context.current() && failure?.status === 400 && (failure.reason === 'INVALID_GROUP_NAME' || failure.code === 'INVALID_GROUP_NAME')) {
      finishGroupCreate(context.owner, pending.key, context.storage);
    }
    throw error;
  }
  if (!context.current()) throw Error('Customer session changed');
  if (context.validateResponse && !context.validateResponse(group)) throw Error('Group creation response unconfirmed');
  // An unconfirmed operation must remain recoverable. No cart writes here:
  // copying eligible lines once is part of the API's idempotent transaction.
  finishGroupCreate(context.owner, pending.key, context.storage);
  return group;
}
