const orderClock = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function orderTime(createdAt: string) {
  const date = new Date(createdAt);
  return Number.isFinite(date.getTime()) ? orderClock.format(date) : "Chưa xác định";
}

export function orderChannel(channel?: string | null) {
  return channel?.trim() || "Chưa xác định";
}

export function receiptUnit(item: { quantity: number; unitName?: string | null; unitMultiplier?: number }) {
  const unit = item.unitName?.trim();
  const multiplier = item.unitMultiplier ?? 1;
  if (!unit && multiplier <= 1) return `× ${item.quantity}`;
  const showsPackCount = unit?.match(/\d+/g)?.includes(String(multiplier));
  const pack = multiplier > 1 && !showsPackCount ? ` (${multiplier} đơn vị lẻ mỗi đơn vị bán)` : "";
  return `${item.quantity} × ${unit || "Gói"}${pack}`;
}
