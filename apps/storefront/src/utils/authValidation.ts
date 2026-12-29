export const authFields = ['name', 'contact', 'password'] as const;
export type AuthField = typeof authFields[number];

/** Mirror the existing customer API contract, without leaking credentials off-device. */
export function authFieldError(field: AuthField, value: string, register: boolean): string {
  const clean = value.trim();
  if (field === 'name') {
    return !clean ? 'Vui lòng nhập họ và tên.' : clean.length > 200 ? 'Họ và tên tối đa 200 ký tự.' : '';
  }
  if (field === 'contact') {
    if (!clean) return 'Vui lòng nhập email.';
    if (clean.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return 'Email chưa đúng định dạng.';
    return '';
  }
  if (!clean) return 'Vui lòng nhập mật khẩu.';
  if (value.length > 128) return 'Mật khẩu tối đa 128 ký tự.';
  if (clean.length < (register ? 12 : 6)) {
    return register ? `Mật khẩu cần tối thiểu 12 ký tự (còn thiếu ${12 - clean.length} ký tự).` : 'Mật khẩu cần tối thiểu 6 ký tự.';
  }
  return '';
}
