import { createHmac, timingSafeEqual } from 'node:crypto';

export const CLASSIFIED_TYPES = ['Cần bán', 'Cần mua', 'Trao đổi', 'Tặng đồ', 'Chia sẻ', 'Tìm đồ thất lạc', 'Âm nhạc', 'Ăn uống'] as const;
/** At most this many photos on one post. */
export const MAX_CLASSIFIED_IMAGES = 4;
const IMAGE_URL_WINDOW_MS = 3_600_000;
const imageSignature = (secret: string, imageId: string, customerId: string, bucket: number) =>
  createHmac('sha256', secret).update(`classified-image:${imageId}:${customerId}:${bucket}`).digest('base64url');
/**
 * Photos are read with plain <img> tags, which cannot send a Bearer header, so each feed entry carries a link
 * tied to the viewer and one clock hour. The link stays the same all hour, which keeps browser caching useful.
 */
export function classifiedImageLink(secret: string, imageId: string, customerId: string, now: Date) {
  const bucket = Math.floor(now.getTime() / IMAGE_URL_WINDOW_MS);
  return `/commerce/classifieds/images/${encodeURIComponent(imageId)}?c=${encodeURIComponent(customerId)}&b=${bucket}&s=${imageSignature(secret, imageId, customerId, bucket)}`;
}
/** A link works for the hour it was made in and the next one. */
export function verifyClassifiedImageLink(secret: string, imageId: string, query: { c?: unknown; b?: unknown; s?: unknown }, now: Date) {
  const { c, b, s } = query;
  if (typeof c !== 'string' || typeof b !== 'string' || typeof s !== 'string' || !/^\d{1,10}$/.test(b) || s.length > 64 || c.length > 64) return false;
  const current = Math.floor(now.getTime() / IMAGE_URL_WINDOW_MS), bucket = Number(b);
  if (bucket > current || bucket < current - 1) return false;
  const expected = Buffer.from(imageSignature(secret, imageId, c, bucket)), given = Buffer.from(s);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** One category-specific line: what it means differs per chuyên mục, and some chuyên mục need it. */
export const CLASSIFIED_DETAIL_LIMIT = 80;
export const CLASSIFIED_DETAIL: Readonly<Record<string, { required: boolean } | undefined>> = {
  'Cần bán': { required: true }, 'Cần mua': { required: false }, 'Trao đổi': { required: true }, 'Tặng đồ': { required: false },
  'Tìm đồ thất lạc': { required: true }, 'Âm nhạc': { required: false }, 'Ăn uống': { required: false },
};
/** Short replies under a post; a person may leave this many on one post. */
/** A colleague reacts to a post with one of these; one reaction per person, tapping the same one again removes it. */
export const CLASSIFIED_REACTIONS = ['heart', 'haha', 'wow', 'sad'] as const;
export type ClassifiedReaction = (typeof CLASSIFIED_REACTIONS)[number];
export function classifiedReaction(value: unknown): ClassifiedReaction {
  if (value === undefined || value === null) return 'heart';
  if (typeof value !== 'string' || !(CLASSIFIED_REACTIONS as readonly string[]).includes(value)) throw new Error('Invalid reaction');
  return value as ClassifiedReaction;
}
/** Per-kind totals for the reaction strip under a post. */
export function classifiedReactionCounts(rows: readonly { reaction: string }[]): Record<ClassifiedReaction, number> {
  const counts = { heart: 0, haha: 0, wow: 0, sad: 0 };
  for (const row of rows) if (row.reaction in counts) counts[row.reaction as ClassifiedReaction] += 1;
  return counts;
}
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
  only(b, ['type', 'title', 'body', 'contact', 'detail', create ? 'requestId' : 'version']);
  const type = text(b.type, 24);
  if (!CLASSIFIED_TYPES.some(t => t === type)) throw new Error('Invalid category');
  const spec = CLASSIFIED_DETAIL[type], raw = b.detail;
  const blank = raw === undefined || raw === null || (typeof raw === 'string' && !raw.trim());
  // Categories without a detail line (Chia sẻ) refuse one, so a forged payload cannot smuggle extra text in.
  if (!spec && !blank) throw new Error('Unexpected detail');
  if (spec?.required && blank) throw new Error('Detail required');
  const detail = blank ? null : text(raw, CLASSIFIED_DETAIL_LIMIT);
  return { type, title: text(b.title, 70), body: text(b.body, 500), contact: text(b.contact, 85), detail };
}
export function classifiedCommentBody(value: unknown) {
  const b = input(value);
  only(b, ['body', 'parentId', 'mentionRefs', 'requestId']);
  return text(b.body, 300);
}
/** A comment mentions colleagues as @[Full name]; at most three distinct names count. */
export const CLASSIFIED_MAX_MENTIONS = 3;
export function classifiedMentionRefs(value: unknown): string[] {
  const refs = input(value).mentionRefs;
  if (refs === undefined) return [];
  if (!Array.isArray(refs) || refs.length > CLASSIFIED_MAX_MENTIONS ||
      refs.some(ref => typeof ref !== 'string' || !/^[0-9a-f]{24}$/.test(ref))) throw new Error('Invalid mention references');
  return [...new Set<string>(refs)];
}
export function classifiedMentions(body: string): string[] {
  const names = new Set<string>();
  for (const m of body.matchAll(/@\[([^\[\]\n]{1,60})\]/g)) { const name = m[1]!.trim(); if (name) names.add(name); if (names.size >= CLASSIFIED_MAX_MENTIONS) break; }
  return [...names];
}
/** A reply names the comment it answers; omitted or null means a new top-level comment. */
export function classifiedCommentParent(value: unknown): string | null {
  const id = input(value).parentId;
  if (id === undefined || id === null) return null;
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(id)) throw new Error('Invalid parent');
  return id;
}
/** Replies stay one level deep: answering a reply files it under the same top-level comment. */
export const classifiedThreadRoot = (parent: { id: string; parentId: string | null }) => parent.parentId ?? parent.id;
export function classifiedRequestId(value: unknown) {
  const id = input(value).requestId;
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{24,64}$/.test(id)) throw new Error('Invalid request ID');
  return id;
}
// Older clients may omit the key; an explicitly supplied key must pass the same validation as post creation.
export function classifiedCommentRequestId(value: unknown): string | undefined {
  return input(value).requestId === undefined ? undefined : classifiedRequestId(value);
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
