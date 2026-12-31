import { apiUrl, request } from './customer';

import {
  CLASSIFIED_COMMENT_LIMIT, CLASSIFIED_DETAIL, CLASSIFIED_LIMITS, CLASSIFIED_REPORT_REASONS, CLASSIFIED_TYPES, CONTACT_FALLBACK, CONTACT_TYPES,
  detailSpec, draftError, draftErrors, needsContact, trimDraft, type ClassifiedDraft,
} from '../utils/classifiedRules';
export { classifiedAgo, classifiedRemaining, classifiedShortName, classifiedState } from '../utils/classifiedTime';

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
  author: string; mentionRef?: string; likeCount: number; commentCount: number; liked: boolean; reaction: ClassifiedReactionKind | null; reactions: ClassifiedReactionCounts; images: ClassifiedImage[];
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
export interface ClassifiedReactor { author: string; mentionRef?: string; reaction: ClassifiedReactionKind; own: boolean }
export interface ClassifiedImage { id: string; url: string }
export interface ClassifiedComment {
  id: string; author: string; mentionRef?: string; own: boolean; body: string; created: number;
  /** Set on replies: the top-level comment they answer. */
  parentId: string | null; likeCount: number; liked: boolean;
}
export interface ClassifiedSnapshot { entries: Classified[]; mine: Classified[]; hiddenCount: number }


/** Same shape the API accepts for a creation key: 24–64 URL-safe characters. */
export function newClassifiedRequestId(): string {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

/** An exact comment intent keeps its original idempotency key until acknowledgement. */
export interface ClassifiedCommentOperation { intent: string; requestId: string }
export function classifiedCommentOperation(previous: ClassifiedCommentOperation | undefined, text: string, parentId?: string, refs: readonly string[] = []): ClassifiedCommentOperation {
  const intent = JSON.stringify([text.trim(), parentId ?? null, [...refs].sort()]);
  return previous?.intent === intent ? previous : { intent, requestId: newClassifiedRequestId() };
}

/** Top-level comments oldest first, each with its replies; a reply whose parent is gone is shown as its own comment. */
export function commentThreads(items: readonly ClassifiedComment[]): { comment: ClassifiedComment; replies: ClassifiedComment[] }[] {
  const ids = new Set(items.map(c => c.id));
  const roots = items.filter(c => !c.parentId || !ids.has(c.parentId));
  return roots.map(comment => ({ comment, replies: items.filter(c => c.parentId === comment.id) }));
}


export {
  BOARD_POINTS, classifiedBodyParts, classifiedEngagement, classifiedHotScore, classifiedTags, hotPostIds, leaderboard, recentAuthors, topAuthors, trendingTags,
  type BodyPart, type RecentAuthor, type Standing, type TagCount, type TopAuthor,
} from '../utils/classifiedTrends';

/** Feed links are API-relative; an <img> needs the full address. */
export const classifiedImageSrc = (image: ClassifiedImage) => apiUrl(image.url);

export const classifiedsApi = {
  list: () => request<ClassifiedSnapshot>('/commerce/classifieds'),
  detail: (id: string) => request<Classified>(`/commerce/classifieds/${encodeURIComponent(id)}`),
  createdRequest: (requestId: string) => request<{ post: Classified | null; removed: boolean }>(`/commerce/classifieds/requests/${encodeURIComponent(requestId)}`),
  operationState: (id: string) => request<{ post: Classified | null; removed: boolean; hidden: boolean }>(`/commerce/classifieds/${encodeURIComponent(id)}/operation-state`),
  hiddenState: () => request<{ hiddenCount: number }>('/commerce/classifieds/hidden-state'),
  photoRequest: (id: string, requestId: string) => request<{ image: ClassifiedImage | null; removed: boolean }>(`/commerce/classifieds/${encodeURIComponent(id)}/images/requests/${encodeURIComponent(requestId)}`),
  create: (draft: ClassifiedDraft, requestId: string) =>
    request<Classified>('/commerce/classifieds', 'POST', { ...trimDraft(draft), requestId }),
  edit: (id: string, version: number, draft: ClassifiedDraft) =>
    request<{ ok: true }>(`/commerce/classifieds/${encodeURIComponent(id)}`, 'PATCH', { ...trimDraft(draft), version }),
  change: (id: string, version: number, action: 'finish' | 'renew' | 'delete') =>
    request<{ ok: true }>(`/commerce/classifieds/${encodeURIComponent(id)}/${action}`, 'POST', { version }),
  report: (id: string, reason: string) =>
    request<{ ok: true }>(`/commerce/classifieds/${encodeURIComponent(id)}/report`, 'POST', { reason }),
  react: (id: string, reaction: ClassifiedReactionKind, desiredReaction?: ClassifiedReactionKind | null) =>
    request<{ liked: boolean; reaction: ClassifiedReactionKind | null; likeCount: number; reactions: ClassifiedReactionCounts }>(`/commerce/classifieds/${encodeURIComponent(id)}/like`, 'POST', { reaction, ...(desiredReaction !== undefined ? { desiredReaction } : {}) }),
  reactors: (id: string) =>
    request<{ reactions: ClassifiedReactor[] }>(`/commerce/classifieds/${encodeURIComponent(id)}/reactions`),
  comments: (id: string, focus?: string) =>
    request<{ comments: ClassifiedComment[]; commentCount?: number }>(`/commerce/classifieds/${encodeURIComponent(id)}/comments${focus ? '?focus=' + encodeURIComponent(focus) : ''}`),
  comment: (id: string, body: string, parentId?: string, mentionRefs?: string[], requestId?: string) =>
    request<ClassifiedComment & { commentCount?: number }>(`/commerce/classifieds/${encodeURIComponent(id)}/comments`, 'POST', { body: body.trim(), ...(parentId ? { parentId } : {}), ...(mentionRefs?.length ? { mentionRefs } : {}), ...(requestId ? { requestId } : {}) }),
  likeComment: (id: string, commentId: string, desiredLiked?: boolean) =>
    request<{ liked: boolean; likeCount: number }>(`/commerce/classifieds/${encodeURIComponent(id)}/comments/${encodeURIComponent(commentId)}/like`, 'POST', desiredLiked === undefined ? {} : { desiredLiked }),
  removeComment: (id: string, commentId: string) =>
    request<{ ok: true; commentCount?: number }>(`/commerce/classifieds/${encodeURIComponent(id)}/comments/${encodeURIComponent(commentId)}/delete`, 'POST', {}),
  addImage: (id: string, file: File, replaceId?: string, requestId?: string) => {
    const form = new FormData();
    form.append('file', file);
    const query = new URLSearchParams();
    if (replaceId) query.set('replace', replaceId);
    if (requestId) query.set('requestId', requestId);
    return request<ClassifiedImage>(`/commerce/classifieds/${encodeURIComponent(id)}/images${query.size ? '?' + query.toString() : ''}`, 'POST', form);
  },
  removeImage: (id: string, imageId: string) =>
    request<{ ok: true }>(`/commerce/classifieds/${encodeURIComponent(id)}/images/${encodeURIComponent(imageId)}/delete`, 'POST', {}),
  restore: () => request<{ ok: true }>('/commerce/classifieds/restore', 'POST'),
};
