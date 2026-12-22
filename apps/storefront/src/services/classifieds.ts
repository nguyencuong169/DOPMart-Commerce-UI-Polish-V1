import { apiUrl, request } from './customer';

export const CLASSIFIED_TYPES = ['Cần bán', 'Cần mua', 'Trao đổi', 'Tặng đồ', 'Chia sẻ', 'Tìm đồ thất lạc', 'Âm nhạc', 'Ăn uống'] as const;
export type ClassifiedType = (typeof CLASSIFIED_TYPES)[number];
/** Trade and lost-and-found posts need a way to reach the poster; social posts talk in the comments. */
export const CONTACT_TYPES: readonly string[] = ['Cần bán', 'Cần mua', 'Trao đổi', 'Tặng đồ', 'Tìm đồ thất lạc'];
export const CONTACT_FALLBACK = 'Nhắn trong bình luận';
export const needsContact = (type: string) => CONTACT_TYPES.includes(type);
export const CLASSIFIED_COMMENT_LIMIT = 300;
/**
 * Each chuyên mục has one extra line that makes the post useful on its own: a price for trade posts,
 * a place or time for the rest. Chia sẻ is plain talk and has none.
 */
export interface DetailSpec { label: string; placeholder: string; required: boolean }
export const CLASSIFIED_DETAIL: Readonly<Record<string, DetailSpec | undefined>> = {
  'Cần bán': { label: 'Giá bán', placeholder: '150.000đ hoặc Thương lượng', required: true },
  'Cần mua': { label: 'Ngân sách', placeholder: 'Tối đa 200.000đ', required: false },
  'Trao đổi': { label: 'Muốn đổi lấy', placeholder: 'Ví dụ: tai nghe, sách', required: true },
  'Tặng đồ': { label: 'Nhận ở đâu', placeholder: 'Tầng 3, bàn lễ tân', required: false },
  'Tìm đồ thất lạc': { label: 'Mất hoặc nhặt ở đâu', placeholder: 'Pantry tầng 2', required: true },
  'Âm nhạc': { label: 'Thời gian và địa điểm', placeholder: '17h30 thứ Sáu, phòng họp nhỏ', required: false },
  'Ăn uống': { label: 'Giờ chốt và địa điểm', placeholder: 'Chốt 15h, pantry tầng 3', required: false },
};
export const detailSpec = (type: string): DetailSpec | undefined => CLASSIFIED_DETAIL[type];
export const CLASSIFIED_REPORT_REASONS = ['Thông tin không chính xác', 'Tin trùng lặp', 'Nội dung không phù hợp'] as const;
export const CLASSIFIED_LIMITS = { title: 70, body: 500, contact: 85, detail: 80 } as const;

export interface ClassifiedDraft { type: string; title: string; body: string; contact: string; detail: string }
export interface Classified extends Omit<ClassifiedDraft, 'detail'> {
  /** Null for older posts and for chuyên mục without a detail line. */
  detail: string | null;
  id: string; own: boolean; created: number; until: number; ended: boolean; expired: boolean; version: number;
  author: string; likeCount: number; commentCount: number; liked: boolean; reaction: ClassifiedReactionKind | null; reactions: ClassifiedReactionCounts; images: ClassifiedImage[];
}
export type ClassifiedReactionKind = 'heart' | 'haha' | 'wow' | 'sad';
/** One reaction per colleague per post; the same one again takes it back. */
export const CLASSIFIED_REACTIONS: readonly { kind: ClassifiedReactionKind; emoji: string; label: string }[] = [
  { kind: 'heart', emoji: '❤️', label: 'Thả tim' },
  { kind: 'haha', emoji: '😆', label: 'Haha' },
  { kind: 'wow', emoji: '😮', label: 'Wow' },
  { kind: 'sad', emoji: '😢', label: 'Buồn' },
];
export type ClassifiedReactionCounts = Record<ClassifiedReactionKind, number>;
export interface ClassifiedReactor { author: string; reaction: ClassifiedReactionKind; own: boolean }
export interface ClassifiedImage { id: string; url: string }
export interface ClassifiedComment {
  id: string; author: string; own: boolean; body: string; created: number;
  /** Set on replies: the top-level comment they answer. */
  parentId: string | null; likeCount: number; liked: boolean;
}
export interface ClassifiedSnapshot { entries: Classified[]; mine: Classified[]; hiddenCount: number }

const DAY = 86_400_000;

/** Same shape the API accepts for a creation key: 24–64 URL-safe characters. */
export function newClassifiedRequestId(): string {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

export function trimDraft(draft: ClassifiedDraft): ClassifiedDraft {
  const contact = draft.contact.trim();
  return {
    type: draft.type, title: draft.title.trim(), body: draft.body.trim(), contact: contact || (needsContact(draft.type) ? '' : CONTACT_FALLBACK),
    detail: detailSpec(draft.type) ? draft.detail.trim() : '',
  };
}

/** Returns a Vietnamese message for the first invalid field, or '' when the draft can be sent. */
export function draftError(draft: ClassifiedDraft): string {
  const d = trimDraft(draft);
  if (!CLASSIFIED_TYPES.some(t => t === d.type)) return 'Chọn loại tin.';
  if (!d.title) return 'Nhập tiêu đề.';
  if (d.title.length > CLASSIFIED_LIMITS.title) return `Tiêu đề tối đa ${CLASSIFIED_LIMITS.title} ký tự.`;
  if (!d.body) return 'Nhập nội dung.';
  if (d.body.length > CLASSIFIED_LIMITS.body) return `Nội dung tối đa ${CLASSIFIED_LIMITS.body} ký tự.`;
  const spec = detailSpec(d.type);
  if (spec?.required && !d.detail) return `Nhập ${spec.label.toLowerCase()}.`;
  if (d.detail.length > CLASSIFIED_LIMITS.detail) return `${spec?.label ?? 'Chi tiết'} tối đa ${CLASSIFIED_LIMITS.detail} ký tự.`;
  if (!d.contact) return 'Nhập cách liên hệ, ví dụ tầng và bàn hoặc Zalo.';
  if (d.contact.length > CLASSIFIED_LIMITS.contact) return `Liên hệ tối đa ${CLASSIFIED_LIMITS.contact} ký tự.`;
  return '';
}

export function classifiedState(post: Pick<Classified, 'ended' | 'expired'>): 'active' | 'ended' | 'expired' {
  return post.ended ? 'ended' : post.expired ? 'expired' : 'active';
}

/** Top-level comments oldest first, each with its replies; a reply whose parent is gone is shown as its own comment. */
export function commentThreads(items: readonly ClassifiedComment[]): { comment: ClassifiedComment; replies: ClassifiedComment[] }[] {
  const ids = new Set(items.map(c => c.id));
  const roots = items.filter(c => !c.parentId || !ids.has(c.parentId));
  return roots.map(comment => ({ comment, replies: items.filter(c => c.parentId === comment.id) }));
}

/** "Còn 3 ngày", "Còn dưới 1 ngày" or a closed state. */
export function classifiedRemaining(post: Pick<Classified, 'ended' | 'expired' | 'until'>, now = Date.now()): string {
  const state = classifiedState(post);
  if (state === 'ended') return 'Đã kết thúc';
  if (state === 'expired') return 'Đã hết hạn';
  const days = Math.floor((post.until - now) / DAY);
  return days >= 1 ? `Còn ${days} ngày` : 'Còn dưới 1 ngày';
}

/** Feed-style age: "Vừa xong", "5 phút trước", "2 giờ trước", "Hôm qua", "3 ngày trước". */
export function classifiedAgo(created: number, now = Date.now()): string {
  const minutes = Math.floor((now - created) / 60_000);
  if (minutes < 1) return 'Vừa xong';
  if (minutes < 60) return `${minutes} phút trước`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  return days === 1 ? 'Hôm qua' : `${days} ngày trước`;
}

export {
  BOARD_POINTS, classifiedBodyParts, classifiedEngagement, classifiedHotScore, classifiedTags, leaderboard, recentAuthors, topAuthors, trendingTags,
  type BodyPart, type RecentAuthor, type Standing, type TagCount, type TopAuthor,
} from '../utils/classifiedTrends';

/** Feed links are API-relative; an <img> needs the full address. */
export const classifiedImageSrc = (image: ClassifiedImage) => apiUrl(image.url);

export const classifiedsApi = {
  list: () => request<ClassifiedSnapshot>('/commerce/classifieds'),
  create: (draft: ClassifiedDraft, requestId: string) =>
    request<Classified>('/commerce/classifieds', 'POST', { ...trimDraft(draft), requestId }),
  edit: (id: string, version: number, draft: ClassifiedDraft) =>
    request<{ ok: true }>(`/commerce/classifieds/${encodeURIComponent(id)}`, 'PATCH', { ...trimDraft(draft), version }),
  change: (id: string, version: number, action: 'finish' | 'renew' | 'delete') =>
    request<{ ok: true }>(`/commerce/classifieds/${encodeURIComponent(id)}/${action}`, 'POST', { version }),
  report: (id: string, reason: string) =>
    request<{ ok: true }>(`/commerce/classifieds/${encodeURIComponent(id)}/report`, 'POST', { reason }),
  react: (id: string, reaction: ClassifiedReactionKind) =>
    request<{ liked: boolean; reaction: ClassifiedReactionKind | null; likeCount: number; reactions: ClassifiedReactionCounts }>(`/commerce/classifieds/${encodeURIComponent(id)}/like`, 'POST', { reaction }),
  reactors: (id: string) =>
    request<{ reactions: ClassifiedReactor[] }>(`/commerce/classifieds/${encodeURIComponent(id)}/reactions`),
  comments: (id: string) =>
    request<{ comments: ClassifiedComment[] }>(`/commerce/classifieds/${encodeURIComponent(id)}/comments`),
  comment: (id: string, body: string, parentId?: string) =>
    request<ClassifiedComment>(`/commerce/classifieds/${encodeURIComponent(id)}/comments`, 'POST', { body: body.trim(), ...(parentId ? { parentId } : {}) }),
  likeComment: (id: string, commentId: string) =>
    request<{ liked: boolean; likeCount: number }>(`/commerce/classifieds/${encodeURIComponent(id)}/comments/${encodeURIComponent(commentId)}/like`, 'POST', {}),
  removeComment: (id: string, commentId: string) =>
    request<{ ok: true }>(`/commerce/classifieds/${encodeURIComponent(id)}/comments/${encodeURIComponent(commentId)}/delete`, 'POST', {}),
  addImage: (id: string, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<ClassifiedImage>(`/commerce/classifieds/${encodeURIComponent(id)}/images`, 'POST', form);
  },
  removeImage: (id: string, imageId: string) =>
    request<{ ok: true }>(`/commerce/classifieds/${encodeURIComponent(id)}/images/${encodeURIComponent(imageId)}/delete`, 'POST', {}),
  restore: () => request<{ ok: true }>('/commerce/classifieds/restore', 'POST'),
};
