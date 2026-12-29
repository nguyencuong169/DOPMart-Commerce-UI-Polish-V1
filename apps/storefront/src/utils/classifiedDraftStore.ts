import type { ClassifiedDraft } from './classifiedRules';

/** One unfinished post per browser, readable only by the colleague who wrote it. Photos are files and cannot be kept. */
const KEY = 'dop_classified_draft';
const KEEP_MS = 7 * 86_400_000;
const FIELDS = ['type', 'title', 'body', 'contact', 'detail'] as const;

export const draftHasText = (draft: ClassifiedDraft) => [draft.title, draft.body, draft.contact, draft.detail].some(v => v.trim());

export function saveDraft(owner: string, draft: ClassifiedDraft, now = Date.now()): void {
  try {
    if (!owner) return;
    if (draftHasText(draft)) localStorage.setItem(KEY, JSON.stringify({ owner, savedAt: now, draft: { ...draft } }));
    else dropDraft(owner);
  } catch { /* storage may be blocked or full; writing still works */ }
}

export function readDraft(owner: string, now = Date.now()): { draft: ClassifiedDraft; savedAt: number } | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!owner || saved?.owner !== owner || !(now - saved.savedAt < KEEP_MS)) return null;
    const draft = Object.fromEntries(FIELDS.map(f => [f, typeof saved.draft?.[f] === 'string' ? saved.draft[f] : ''])) as unknown as ClassifiedDraft;
    return draftHasText(draft) ? { draft, savedAt: saved.savedAt } : null;
  } catch { return null; }
}

/** Another colleague's draft on a shared computer is left alone. */
export function dropDraft(owner: string): void {
  try {
    if (JSON.parse(localStorage.getItem(KEY) ?? 'null')?.owner === owner) localStorage.removeItem(KEY);
  } catch { /* storage may be blocked */ }
}

/** An uncertain create lives independently of the editable draft; never recycle its key on refresh. */
export interface PendingClassifiedCreate { requestId: string; draft: ClassifiedDraft }
const PENDING_KEY = 'dop_classified_create:';
export function readPendingCreate(owner: string): PendingClassifiedCreate | null {
  try {
    const value = JSON.parse(localStorage.getItem(PENDING_KEY + owner) ?? 'null');
    if (!owner || !/^[a-zA-Z0-9_-]{24,64}$/.test(value?.requestId ?? '') ||
      !FIELDS.every(f => typeof value?.draft?.[f] === 'string')) return null;
    return { requestId: value.requestId, draft: Object.fromEntries(FIELDS.map(f => [f, value.draft[f]])) as unknown as ClassifiedDraft };
  } catch { return null; }
}
export function savePendingCreate(owner: string, pending: PendingClassifiedCreate): boolean {
  try {
    if (!owner) return false;
    localStorage.setItem(PENDING_KEY + owner, JSON.stringify(pending));
    return true;
  } catch { return false; }
}
export function clearPendingCreate(owner: string, requestId: string): void {
  try {
    if (readPendingCreate(owner)?.requestId === requestId) localStorage.removeItem(PENDING_KEY + owner);
  } catch { /* Retaining the key is safer than allocating another. */ }
}
