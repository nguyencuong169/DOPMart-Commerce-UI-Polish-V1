import { describe, expect, it } from 'vitest';
import {
  CLASSIFIED_DETAIL, CLASSIFIED_LIMITS, CLASSIFIED_REPORT_REASONS, CLASSIFIED_TYPES, draftError, draftErrors, trimDraft, type ClassifiedDraft,
} from '../src/utils/classifiedRules';
import {
  CLASSIFIED_DETAIL as API_DETAIL, CLASSIFIED_TYPES as API_TYPES, REPORT_REASONS as API_REASONS, classifiedDraft,
} from '../../api/src/classifieds-domain';

const ok: ClassifiedDraft = { type: 'Cần bán', title: 'Bàn phím cơ', body: 'Còn mới 95%', contact: 'Tầng 3', detail: '300.000đ' };

describe('shared classified rules', () => {
  it('agree with the API on categories, detail lines and report reasons', () => {
    expect([...CLASSIFIED_TYPES]).toEqual([...API_TYPES]);
    expect([...CLASSIFIED_REPORT_REASONS]).toEqual([...API_REASONS]);
    for (const type of CLASSIFIED_TYPES) expect(CLASSIFIED_DETAIL[type]?.required, type).toBe(API_DETAIL[type]?.required);
  });

  it('accept and refuse the same lengths as the API', () => {
    const send = (patch: Partial<ClassifiedDraft>) => { const d = trimDraft({ ...ok, ...patch }); return classifiedDraft({ ...d, requestId: 'x'.repeat(24) }, true); };
    for (const [field, limit] of Object.entries(CLASSIFIED_LIMITS) as ['title' | 'body' | 'contact' | 'detail', number][]) {
      const edge = { [field]: 'a'.repeat(limit) }, over = { [field]: 'a'.repeat(limit + 1) };
      expect(draftErrors({ ...ok, ...edge })[field], `${field} at limit`).toBeUndefined();
      expect(() => send(edge), `API ${field} at limit`).not.toThrow();
      expect(draftErrors({ ...ok, ...over })[field], `${field} over limit`).toMatch(/tối đa/);
      expect(() => send(over), `API ${field} over limit`).toThrow();
    }
  });

  it('require a detail line only where the API does, and a contact only for trade posts', () => {
    expect(draftErrors({ ...ok, detail: ' ' }).detail).toBe('Nhập giá bán.');
    expect(draftErrors({ ...ok, type: 'Trao đổi', detail: '' }).detail).toBe('Nhập muốn đổi lấy.');
    expect(draftErrors({ ...ok, type: 'Cần mua', detail: '' })).toEqual({});
    expect(draftErrors({ ...ok, contact: ' ' }).contact).toMatch(/^Nhập cách liên hệ/);
    expect(draftErrors({ ...ok, type: 'Chia sẻ', detail: '', contact: '' })).toEqual({});
    expect(trimDraft({ ...ok, type: 'Chia sẻ', detail: 'bỏ qua', contact: '' })).toMatchObject({ detail: '', contact: 'Nhắn trong bình luận' });
  });

  it('report the first problem in form order', () => {
    expect(draftError({ type: '', title: '', body: '', contact: '', detail: '' })).toBe('Chọn loại tin.');
    expect(draftError({ ...ok, title: '' })).toBe('Nhập tiêu đề.');
    expect(draftError(ok)).toBe('');
  });
});
