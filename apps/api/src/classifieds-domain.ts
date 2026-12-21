export const CLASSIFIED_TYPES = ['Cần bán', 'Cần mua', 'Trao đổi', 'Tặng đồ', 'Chia sẻ', 'Tìm đồ thất lạc', 'Âm nhạc', 'Ăn uống'] as const;
/** Short replies under a post; a person may leave this many on one post. */
export const MAX_COMMENTS_PER_AUTHOR = 30;
export const REPORT_REASONS = ['Thông tin không chính xác', 'Tin trùng lặp', 'Nội dung không phù hợp'] as const;
export const CLASSIFIED_LIFETIME_MS = 7 * 86_400_000;
/** Listings one customer may keep visible at once; stops a single account from flooding the board. */
export const MAX_ACTIVE_CLASSIFIEDS = 10;

function input(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid body');
  return value as Record<string, unknown>;
}
function text(value: unknown, limit: number): string {
  if (typeof value !== 'string' || value.length > limit || !value.trim() || value.includes('\0')) throw new Error('Invalid text');
  return value.trim();
}
function only(body: Record<string, unknown>, keys: string[]) {
  if (Object.keys(body).some(key => !keys.includes(key))) throw new Error('Unexpected field');
}
export function classifiedVersion(value: unknown) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1 || value >= 2147483647) throw new Error('Invalid version');
  return value;
}
export function classifiedDraft(value: unknown, create: boolean) {
  const b = input(value);
  only(b, ['type', 'title', 'body', 'contact', create ? 'requestId' : 'version']);
  const type = text(b.type, 24);
  if (!CLASSIFIED_TYPES.some(t => t === type)) throw new Error('Invalid category');
  const draft = { type, title: text(b.title, 70), body: text(b.body, 500), contact: text(b.contact, 85) };
  return draft;
}
export function classifiedCommentBody(value: unknown) {
  const b = input(value);
  only(b, ['body']);
  return text(b.body, 300);
}
export function classifiedRequestId(value: unknown) {
  const id = input(value).requestId;
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{24,64}$/.test(id)) throw new Error('Invalid request ID');
  return id;
}
export function classifiedMutationVersion(value: unknown, edit = false) {
  const b = input(value);
  if (!edit) only(b, ['version']);
  return classifiedVersion(b.version);
}
export function classifiedReason(value: unknown) {
  const b = input(value);
  only(b, ['reason']);
  if (typeof b.reason !== 'string' || !REPORT_REASONS.some(r => r === b.reason)) throw new Error('Invalid reason');
  return b.reason;
}
type Lifetime = { expiresAt: Date; endedAt: Date | null; deletedAt: Date | null };
export function isClassifiedActive(post: Lifetime, now: Date) {
  return !post.deletedAt && !post.endedAt && post.expiresAt > now;
}
export function classifiedExpiry(now: Date) {
  return new Date(now.getTime() + CLASSIFIED_LIFETIME_MS);
}
export type ClassifiedStatus = 'active' | 'ended' | 'expired' | 'removed';
export function classifiedStatus(post: Lifetime, now: Date): ClassifiedStatus {
  if (post.deletedAt) return 'removed';
  if (post.endedAt) return 'ended';
  return post.expiresAt > now ? 'active' : 'expired';
}
export const classifiedLimitReached = (activeCount: number) => activeCount >= MAX_ACTIVE_CLASSIFIEDS;
/** Moderation actions are recorded in the audit log; the newest entry says who currently holds the listing offline. */
export const CLASSIFIED_REMOVED_ACTION = 'CLASSIFIED_REMOVED:';
export const CLASSIFIED_RESTORED_ACTION = 'CLASSIFIED_RESTORED:';
export function removedByManagement(actions: readonly string[], id: string) {
  // `actions` is newest first.
  const latest = actions.find(a => a === CLASSIFIED_REMOVED_ACTION + id || a === CLASSIFIED_RESTORED_ACTION + id);
  return latest === CLASSIFIED_REMOVED_ACTION + id;
}
