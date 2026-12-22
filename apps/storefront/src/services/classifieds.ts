import { apiUrl, request } from './customer';

import {
  CLASSIFIED_COMMENT_LIMIT, CLASSIFIED_DETAIL, CLASSIFIED_LIMITS, CLASSIFIED_REPORT_REASONS, CLASSIFIED_TYPES, CONTACT_FALLBACK, CONTACT_TYPES,
  detailSpec, draftError, draftErrors, needsContact, trimDraft, type ClassifiedDraft,
} from '../utils/classifiedRules';

// The post rules and their messages live in one place so V1, V3 and V43 cannot drift apart.
export {
  CLASSIFIED_COMMENT_LIMIT, CLASSIFIED_DETAIL, CLASSIFIED_LIMITS, CLASSIFIED_REPORT_REASONS, CLASSIFIED_TYPES, CONTACT_FALLBACK, CONTACT_TYPES,
  detailSpec, draftError, draftErrors, needsContact, trimDraft,
};
export type { ClassifiedDraft, ClassifiedType, DetailSpec, DraftField } from '../utils/classifiedRules';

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
