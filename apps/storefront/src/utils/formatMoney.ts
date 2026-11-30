export function formatMoney(value: number | null | undefined): string {
  return Number(value || 0).toLocaleString('vi-VN') + 'đ';
}
