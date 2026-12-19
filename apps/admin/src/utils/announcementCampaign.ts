export type AnnouncementKind = 'news' | 'promotions';

export interface AnnouncementDraft {
  kind: AnnouncementKind;
  title: string;
  body: string;
}

export interface AnnouncementCampaign extends AnnouncementDraft {
  id: string;
  revision: number;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  recipientCount: number | null;
}

export interface AnnouncementAudience {
  recipientCount: number;
  revision: number;
}

export const ANNOUNCEMENT_TITLE_LIMIT = 100;
export const ANNOUNCEMENT_BODY_LIMIT = 500;

export function canManageAnnouncements(role?: string) {
  return role === 'SUPER_ADMIN' || role === 'STORE_MANAGER';
}

export function announcementKindLabel(kind: AnnouncementKind) {
  return kind === 'promotions' ? 'Khuyến mãi' : 'Tin DOP Mart';
}

export function trimAnnouncementDraft(draft: AnnouncementDraft): AnnouncementDraft {
  return { kind: draft.kind, title: draft.title.trim(), body: draft.body.trim() };
}

export function announcementDraftError(draft: AnnouncementDraft) {
  if (draft.kind !== 'news' && draft.kind !== 'promotions') return 'Chọn loại thông báo hợp lệ.';
  const { title, body } = trimAnnouncementDraft(draft);
  if (!title || title.length > ANNOUNCEMENT_TITLE_LIMIT) return 'Tiêu đề cần từ 1 đến 100 ký tự.';
  if (!body || body.length > ANNOUNCEMENT_BODY_LIMIT) return 'Nội dung cần từ 1 đến 500 ký tự.';
  return '';
}
