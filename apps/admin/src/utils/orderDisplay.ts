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

const orderCalendar = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

export function orderDateTime(createdAt: string) {
  const date = new Date(createdAt);
  return Number.isFinite(date.getTime())
    ? `${orderCalendar.format(date)} · ${orderClock.format(date)}`
    : "Chưa xác định";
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

export function orderItemName(item: { productId: string; productNameAtSale?: string | null }) {
  return item.productNameAtSale?.trim() || item.productId;
}

export function orderItemNames(order: {
  items: { productId: string; productNameAtSale?: string | null; sourceComboId?: string | null }[];
  combos?: { comboId: string; name: string }[];
}): string[] {
  const comboIds = new Set(order.combos?.map((combo) => combo.comboId));
  return [
    ...(order.combos?.map((combo) => combo.name.trim() || combo.comboId) ?? []),
    ...order.items.filter((item) => !item.sourceComboId || !comboIds.has(item.sourceComboId)).map(orderItemName),
  ];
}
