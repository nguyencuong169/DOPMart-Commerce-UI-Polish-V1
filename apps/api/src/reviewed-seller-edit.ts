import { BadRequestException, ConflictException } from '@nestjs/common';

/** A review describes the complete editable snapshot, never a database row or
 * an authorization grant. Compare and apply within the same serializable
 * transaction. Coupled fields (price/units, voucher kind/value/dates) are one
 * review group; unrelated fields remain untouched. */
export function requireSellerReviewFields(
  expected: Record<string, unknown>, desired: Record<string, unknown>, keys: readonly string[],
  optional: readonly string[] = [],
) {
  if (keys.some(key => !optional.includes(key) &&
      (!Object.hasOwn(expected,key) || !Object.hasOwn(desired,key)))) {
    throw new BadRequestException('Thiếu dữ liệu đối chiếu chỉnh sửa.');
  }
}

function same(a: unknown, b: unknown) { return JSON.stringify(a) === JSON.stringify(b); }

export function reviewedSellerEdit<T extends Record<string, unknown>>(
  expected: T, desired: T, current: T, coupled: readonly (readonly (keyof T)[])[] = [],
): Partial<T> {
  const keys = Object.keys(desired) as (keyof T)[];
  const groups = [...coupled, ...keys.filter(key => !coupled.some(group => group.includes(key))).map(key => [key])];
  const changes: Partial<T> = {};
  for (const group of groups) {
    if (group.every(key => same(expected[key], desired[key]))) continue;
    // A response may have been lost after this exact change was committed.
    if (group.every(key => same(current[key], desired[key]))) continue;
    if (!group.every(key => same(current[key], expected[key]))) {
      throw new ConflictException({
        code: 'SELLER_EDIT_CHANGED',
        message: 'Thông tin bạn đang sửa đã thay đổi trên thiết bị khác. Tải lại dữ liệu và kiểm tra trước khi lưu.',
      });
    }
    for (const key of group) changes[key] = desired[key];
  }
  return changes;
}
