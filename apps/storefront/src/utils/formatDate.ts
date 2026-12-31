const VN_TIME_ZONE = 'Asia/Ho_Chi_Minh';

export const viDateTimeShort = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: VN_TIME_ZONE,
});

export const viDateShort = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeZone: VN_TIME_ZONE,
});

export const viDateLong = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'long',
  timeZone: VN_TIME_ZONE,
});

export const viTimeShort = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: VN_TIME_ZONE,
});

export const vnDayKey = new Intl.DateTimeFormat('sv-SE', {
  timeZone: VN_TIME_ZONE,
});

export function formatViDateTime(value: string): string {
  const ts = Date.parse(value);
  return Number.isFinite(ts) ? viDateTimeShort.format(new Date(ts)) : '';
}
