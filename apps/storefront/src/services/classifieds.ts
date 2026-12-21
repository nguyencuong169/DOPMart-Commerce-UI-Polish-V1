import { request } from './customer';

export const CLASSIFIED_TYPES = ['Cần bán', 'Cần mua', 'Trao đổi', 'Tặng đồ', 'Chia sẻ', 'Tìm đồ thất lạc', 'Âm nhạc', 'Ăn uống'] as const;
export type ClassifiedType = (typeof CLASSIFIED_TYPES)[number];
/** Trade and lost-and-found posts need a way to reach the poster; social posts talk in the comments. */
export const CONTACT_TYPES: readonly string[] = ['Cần bán', 'Cần mua', 'Trao đổi', 'Tặng đồ', 'Tìm đồ thất lạc'];
export const CONTACT_FALLBACK = 'Nhắn trong bình luận';
export const needsContact = (type: string) => CONTACT_TYPES.includes(type);
export const CLASSIFIED_COMMENT_LIMIT = 300;
export const CLASSIFIED_REPORT_REASONS = ['Thông tin không chính xác', 'Tin trùng lặp', 'Nội dung không phù hợp'] as const;
export const CLASSIFIED_LIMITS = { title: 70, body: 500, contact: 85 } as const;

export interface ClassifiedDraft { type: string; title: string; body: string; contact: string }
export interface Classified extends ClassifiedDraft {
  id: string; own: boolean; created: number; until: number; ended: boolean; expired: boolean; version: number;
  author: string; likeCount: number; commentCount: number; liked: boolean;
}
export interface ClassifiedComment { id: string; author: string; own: boolean; body: string; created: number }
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
  return { type: draft.type, title: draft.title.trim(), body: draft.body.trim(), contact: contact || (needsContact(draft.type) ? '' : CONTACT_FALLBACK) };
}

/** Returns a Vietnamese message for the first invalid field, or '' when the draft can be sent. */
export function draftError(draft: ClassifiedDraft): string {
  const d = trimDraft(draft);
  if (!CLASSIFIED_TYPES.some(t => t === d.type)) return 'Chọn loại tin.';
  if (!d.title) return 'Nhập tiêu đề.';
  if (d.title.length > CLASSIFIED_LIMITS.title) return `Tiêu đề tối đa ${CLASSIFIED_LIMITS.title} ký tự.`;
  if (!d.body) return 'Nhập nội dung.';
  if (d.body.length > CLASSIFIED_LIMITS.body) return `Nội dung tối đa ${CLASSIFIED_LIMITS.body} ký tự.`;
  if (!d.contact) return 'Nhập cách liên hệ, ví dụ tầng và bàn hoặc Zalo.';
  if (d.contact.length > CLASSIFIED_LIMITS.contact) return `Liên hệ tối đa ${CLASSIFIED_LIMITS.contact} ký tự.`;
  return '';
}

export function classifiedState(post: Pick<Classified, 'ended' | 'expired'>): 'active' | 'ended' | 'expired' {
  return post.ended ? 'ended' : post.expired ? 'expired' : 'active';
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
  like: (id: string) =>
    request<{ liked: boolean; likeCount: number }>(`/commerce/classifieds/${encodeURIComponent(id)}/like`, 'POST', {}),
  comments: (id: string) =>
    request<{ comments: ClassifiedComment[] }>(`/commerce/classifieds/${encodeURIComponent(id)}/comments`),
  comment: (id: string, body: string) =>
    request<ClassifiedComment>(`/commerce/classifieds/${encodeURIComponent(id)}/comments`, 'POST', { body: body.trim() }),
  removeComment: (id: string, commentId: string) =>
    request<{ ok: true }>(`/commerce/classifieds/${encodeURIComponent(id)}/comments/${encodeURIComponent(commentId)}/delete`, 'POST', {}),
  restore: () => request<{ ok: true }>('/commerce/classifieds/restore', 'POST'),
};
