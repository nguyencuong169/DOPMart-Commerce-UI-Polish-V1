import type { ClassifiedCommentOperation } from '../services/classifieds';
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

/** Keep an unacknowledged comment for the same account/post/tab, not all drafts.
 * A retry after closing or refreshing uses the exact same operation key. */
const COMMENT_KEY = 'dop_classified_comment:';
const commentKey = (owner: string, post: string) => COMMENT_KEY + encodeURIComponent(owner) + ':' + encodeURIComponent(post);
export function readPendingComment(owner: string, post: string): ClassifiedCommentOperation | undefined {
  try {
    if (!owner || !post) return;
    const value = JSON.parse(sessionStorage.getItem(commentKey(owner, post)) ?? 'null');
    if (!value || !/^[a-zA-Z0-9_-]{24,64}$/.test(value.requestId) || typeof value.intent !== 'string') return;
    const intent = JSON.parse(value.intent);
    if (!Array.isArray(intent) || intent.length !== 3 || typeof intent[0] !== 'string' || !intent[0].trim() ||
        !(intent[1] === null || typeof intent[1] === 'string') || !Array.isArray(intent[2]) || intent[2].some((ref: unknown) => typeof ref !== 'string')) return;
    return { intent: value.intent, requestId: value.requestId };
  } catch { return undefined; }
}
export function savePendingComment(owner: string, post: string, value: ClassifiedCommentOperation): void {
  try { if (owner && post) sessionStorage.setItem(commentKey(owner, post), JSON.stringify(value)); } catch { /* Memory key still protects the open thread. */ }
}
export function clearPendingComment(owner: string, post: string, key: string): void {
  try { if (readPendingComment(owner, post)?.requestId === key) sessionStorage.removeItem(commentKey(owner, post)); } catch { /* Never erase a newer operation. */ }
}
