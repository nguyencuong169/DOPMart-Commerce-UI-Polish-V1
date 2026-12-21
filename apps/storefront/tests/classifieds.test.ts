import { describe, expect, it } from 'vitest';
import { classifiedRemaining, classifiedState, draftError, newClassifiedRequestId, trimDraft } from '../src/services/classifieds';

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
