import { describe, expect, it } from 'vitest';
import { announcementDraftError, canManageAnnouncements, trimAnnouncementDraft } from '../src/utils/announcementCampaign';

describe('DOP Mart announcement editor', () => {
  it('shares a management permission check with navigation', () => {
    expect(canManageAnnouncements('SUPER_ADMIN')).toBe(true);
    expect(canManageAnnouncements('STORE_MANAGER')).toBe(true);
    for (const role of ['PRODUCT_MANAGER', 'WAREHOUSE_STAFF', 'SALES_STAFF', 'STAFF', undefined]) {
      expect(canManageAnnouncements(role)).toBe(false);
    }
  });

  it('trims saved content without collapsing preview line breaks', () => {
    const draft = { kind: 'news' as const, title: ' Tin mới ', body: ' Món 1\nMón 2\n ' };
    expect(announcementDraftError(draft)).toBe('');
    expect(trimAnnouncementDraft(draft)).toEqual({ kind: 'news', title: 'Tin mới', body: 'Món 1\nMón 2' });
  });

  it('matches server nonempty and maximum-length requirements', () => {
    const good = { kind: 'promotions' as const, title: 'x'.repeat(100), body: 'y'.repeat(500) };
    expect(announcementDraftError(good)).toBe('');
    expect(announcementDraftError({ ...good, title: ' ' })).toMatch(/Tiêu đề/);
    expect(announcementDraftError({ ...good, title: good.title + 'x' })).toMatch(/Tiêu đề/);
    expect(announcementDraftError({ ...good, body: '\n  ' })).toMatch(/Nội dung/);
    expect(announcementDraftError({ ...good, body: good.body + 'y' })).toMatch(/Nội dung/);
  });
});
