import { request } from './customer';

export const CLASSIFIED_TYPES = ['Cần bán', 'Cần mua', 'Trao đổi', 'Tặng đồ'] as const;
export const CLASSIFIED_REPORT_REASONS = ['Thông tin không chính xác', 'Tin trùng lặp', 'Nội dung không phù hợp'] as const;
export const CLASSIFIED_LIMITS = { title: 70, body: 500, contact: 85 } as const;

export interface ClassifiedDraft { type: string; title: string; body: string; contact: string }
export interface Classified extends ClassifiedDraft {
  id: string; own: boolean; created: number; until: number; ended: boolean; expired: boolean; version: number;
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
  return { type: draft.type, title: draft.title.trim(), body: draft.body.trim(), contact: draft.contact.trim() };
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
  restore: () => request<{ ok: true }>('/commerce/classifieds/restore', 'POST'),
};
