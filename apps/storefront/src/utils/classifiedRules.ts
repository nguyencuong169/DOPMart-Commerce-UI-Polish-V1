/**
 * Rules for a Rao vặt post, shared by the V1/V3 feed and the V43 drawer so every version accepts the same
 * posts and says the same thing when one is refused. Pure data and functions: no browser or API calls.
 * The API keeps its own copy in apps/api/src/classifieds-domain.ts; tests/classifiedRules.test.ts checks they agree.
 */
export const CLASSIFIED_TYPES = ['Cần bán', 'Cần mua', 'Trao đổi', 'Tặng đồ', 'Chia sẻ', 'Tìm đồ thất lạc', 'Âm nhạc', 'Ăn uống'] as const;
export type ClassifiedType = (typeof CLASSIFIED_TYPES)[number];
/** Trade and lost-and-found posts need a way to reach the poster; social posts talk in the comments. */
export const CONTACT_TYPES: readonly string[] = ['Cần bán', 'Cần mua', 'Trao đổi', 'Tặng đồ', 'Tìm đồ thất lạc'];
export const CONTACT_FALLBACK = 'Nhắn trong bình luận';
export const needsContact = (type: string) => CONTACT_TYPES.includes(type);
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
export const CLASSIFIED_COMMENT_LIMIT = 300;

export interface ClassifiedDraft { type: string; title: string; body: string; contact: string; detail: string }
export type DraftField = keyof ClassifiedDraft;

export function trimDraft(draft: ClassifiedDraft): ClassifiedDraft {
  const contact = draft.contact.trim();
  return {
    type: draft.type, title: draft.title.trim(), body: draft.body.trim(), contact: contact || (needsContact(draft.type) ? '' : CONTACT_FALLBACK),
    detail: detailSpec(draft.type) ? draft.detail.trim() : '',
  };
}

/** One Vietnamese message per invalid field, in form order; an empty object means the draft can be sent. */
export function draftErrors(draft: ClassifiedDraft): Partial<Record<DraftField, string>> {
  const d = trimDraft(draft), errors: Partial<Record<DraftField, string>> = {};
  if (!CLASSIFIED_TYPES.some(t => t === d.type)) errors.type = 'Chọn loại tin.';
  if (!d.title) errors.title = 'Nhập tiêu đề.';
  else if (d.title.length > CLASSIFIED_LIMITS.title) errors.title = `Tiêu đề tối đa ${CLASSIFIED_LIMITS.title} ký tự.`;
  if (!d.body) errors.body = 'Nhập nội dung.';
  else if (d.body.length > CLASSIFIED_LIMITS.body) errors.body = `Nội dung tối đa ${CLASSIFIED_LIMITS.body} ký tự.`;
  const spec = detailSpec(d.type);
  if (spec?.required && !d.detail) errors.detail = `Nhập ${spec.label.toLowerCase()}.`;
  else if (d.detail.length > CLASSIFIED_LIMITS.detail) errors.detail = `${spec?.label ?? 'Chi tiết'} tối đa ${CLASSIFIED_LIMITS.detail} ký tự.`;
  if (!d.contact) errors.contact = 'Nhập cách liên hệ, ví dụ tầng và bàn hoặc Zalo.';
  else if (d.contact.length > CLASSIFIED_LIMITS.contact) errors.contact = `Liên hệ tối đa ${CLASSIFIED_LIMITS.contact} ký tự.`;
  return errors;
}

/** Returns the message for the first invalid field, or '' when the draft can be sent. */
export function draftError(draft: ClassifiedDraft): string {
  const errors = draftErrors(draft);
  return errors.type ?? errors.title ?? errors.body ?? errors.detail ?? errors.contact ?? '';
}
