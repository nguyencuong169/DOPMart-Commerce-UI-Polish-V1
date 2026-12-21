import { describe, expect, it } from 'vitest';
import { CLASSIFIED_TYPES, CONTACT_FALLBACK, classifiedAgo, classifiedRemaining, classifiedState, draftError, needsContact, newClassifiedRequestId, trimDraft } from '../src/services/classifieds';

const ok = { type: 'Cần bán', title: 'Bàn phím cơ', body: 'Còn mới 95%', contact: 'Tầng 3, bàn B02' };

describe('classifieds draft', () => {
  it('accepts a complete draft and trims it', () => {
    expect(draftError(ok)).toBe('');
    expect(trimDraft({ ...ok, title: '  Bàn phím  ' }).title).toBe('Bàn phím');
  });
  it('names the first invalid field', () => {
    expect(draftError({ ...ok, type: 'Khác' })).toMatch(/loại tin/);
    expect(draftError({ ...ok, title: '   ' })).toMatch(/tiêu đề/i);
    expect(draftError({ ...ok, title: 'a'.repeat(71) })).toMatch(/70/);
    expect(draftError({ ...ok, body: 'a'.repeat(501) })).toMatch(/500/);
    expect(draftError({ ...ok, contact: '' })).toMatch(/liên hệ/);
    expect(draftError({ ...ok, contact: 'a'.repeat(86) })).toMatch(/85/);
  });
  it('creates request ids the API accepts', () => {
    const id = newClassifiedRequestId();
    expect(id).toMatch(/^[a-zA-Z0-9_-]{24,64}$/);
    expect(newClassifiedRequestId()).not.toBe(id);
  });
});

describe('classifieds lifetime', () => {
  const now = Date.UTC(2026, 11, 20, 12);
  it('reports closed states before the countdown', () => {
    expect(classifiedState({ ended: true, expired: true })).toBe('ended');
    expect(classifiedRemaining({ ended: false, expired: true, until: now - 1 }, now)).toBe('Đã hết hạn');
    expect(classifiedRemaining({ ended: true, expired: false, until: now + 9e9 }, now)).toBe('Đã kết thúc');
  });
  it('counts whole days left', () => {
    expect(classifiedRemaining({ ended: false, expired: false, until: now + 3 * 86_400_000 + 5 }, now)).toBe('Còn 3 ngày');
    expect(classifiedRemaining({ ended: false, expired: false, until: now + 3_600_000 }, now)).toBe('Còn dưới 1 ngày');
  });
});

describe('classifieds social feed', () => {
  it('offers the eight categories', () => {
    expect([...CLASSIFIED_TYPES]).toEqual(['Cần bán', 'Cần mua', 'Trao đổi', 'Tặng đồ', 'Chia sẻ', 'Tìm đồ thất lạc', 'Âm nhạc', 'Ăn uống']);
  });
  it('asks for contact only on trade-style categories', () => {
    for (const t of ['Cần bán', 'Cần mua', 'Trao đổi', 'Tặng đồ', 'Tìm đồ thất lạc']) expect(needsContact(t)).toBe(true);
    for (const t of ['Chia sẻ', 'Âm nhạc', 'Ăn uống']) expect(needsContact(t)).toBe(false);
  });
  it('fills the contact fallback for social categories only', () => {
    const social = { type: 'Âm nhạc', title: 'Hát acoustic', body: 'Chiều thứ Sáu', contact: '' };
    expect(trimDraft(social).contact).toBe(CONTACT_FALLBACK);
    expect(draftError(social)).toBe('');
    expect(draftError({ ...social, type: 'Cần bán' })).toMatch(/liên hệ/);
  });
  it('words the post age like a feed', () => {
    const now = Date.UTC(2026, 11, 20, 12);
    expect(classifiedAgo(now - 20_000, now)).toBe('Vừa xong');
    expect(classifiedAgo(now - 5 * 60_000, now)).toBe('5 phút trước');
    expect(classifiedAgo(now - 2 * 3_600_000, now)).toBe('2 giờ trước');
    expect(classifiedAgo(now - 30 * 3_600_000, now)).toBe('Hôm qua');
    expect(classifiedAgo(now - 3 * 86_400_000, now)).toBe('3 ngày trước');
  });
});
