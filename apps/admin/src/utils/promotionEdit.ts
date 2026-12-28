import type { Promotion, PromotionUpsert } from "../types/admin";

export function promotionTerms(p: PromotionUpsert): PromotionUpsert {
  const {kind, value, minimum, quantityLimit, accountLimit, active, startsAt, endsAt} = p;
  return {kind, value, minimum, quantityLimit, ...(accountLimit===undefined?{}:{accountLimit}), active, startsAt, endsAt};
}

const vietnamDateTime = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit",
  day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

export function vietnamDateTimeInput(iso: string | null) {
  if (!iso) return "";
  const parts = Object.fromEntries(vietnamDateTime.formatToParts(new Date(iso)).map(({type, value}) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

export function promotionDateValue(input: string, original: string | null) {
  if (input === vietnamDateTimeInput(original)) return original;
  if (!input) return null;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input)) throw new Error("Thời gian không hợp lệ");
  const date = new Date(input + ":00+07:00");
  if (!Number.isFinite(+date) || vietnamDateTimeInput(date.toISOString()) !== input) throw new Error("Thời gian không hợp lệ");
  return date.toISOString();
}

export function promotionChanges(before: Promotion, after: PromotionUpsert): Partial<PromotionUpsert> {
  return Object.fromEntries(Object.entries(promotionTerms(after)).filter(([key, value]) => before[key as keyof PromotionUpsert] !== value));
}
