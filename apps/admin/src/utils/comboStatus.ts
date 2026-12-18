import type { TicketTone } from '../types/admin';

type ComboStatusInput = {
  isActive: boolean;
  status: string;
  availabilityReason?: string;
  startDate?: string | null;
  endDate?: string | null;
  availableSets: number;
};

export type ComboStatusGroup = 'active' | 'scheduled' | 'paused' | 'unavailable';

const statusDetails = {
  available: { label: 'Đang bán', group: 'active', tone: 'neon' },
  paused: { label: 'Tạm ngừng', group: 'paused', tone: 'amber' },
  future: { label: 'Chưa đến ngày bán', group: 'scheduled', tone: 'sky' },
  scheduled: { label: 'Ngoài giờ bán', group: 'scheduled', tone: 'sky' },
  expired: { label: 'Hết hạn', group: 'unavailable', tone: 'coral' },
  limit: { label: 'Hết suất giới hạn', group: 'unavailable', tone: 'coral' },
  stock: { label: 'Thiếu tồn kho thành phần', group: 'unavailable', tone: 'coral' },
  invalid: { label: 'Cấu hình không khả dụng', group: 'unavailable', tone: 'coral' },
} as const satisfies Record<string, { label: string; group: ComboStatusGroup; tone: TicketTone }>;

export function comboSellingEnabled(combo: Pick<ComboStatusInput, 'isActive' | 'status'>) {
  return combo.isActive && combo.status === 'active';
}

export function comboStatusDetails(combo: ComboStatusInput, now = Date.now()) {
  if (!comboSellingEnabled(combo) || combo.availabilityReason === 'paused') return statusDetails.paused;
  // The API treats endDate as inclusive and combines all schedule failures in one reason.
  if (combo.endDate && Date.parse(combo.endDate) < now) return statusDetails.expired;
  if (combo.startDate && Date.parse(combo.startDate) > now) return statusDetails.future;
  switch (combo.availabilityReason) {
    case 'scheduled': return statusDetails.scheduled;
    case 'invalid': return statusDetails.invalid;
    case 'limit': return statusDetails.limit;
    case 'stock': return statusDetails.stock;
    case 'available': return statusDetails.available;
    default: return combo.availableSets > 0 ? statusDetails.available : statusDetails.stock;
  }
}

export function comboSellingToggle(combo: Pick<ComboStatusInput, 'isActive' | 'status'>) {
  const opening = !comboSellingEnabled(combo);
  return {
    opening,
    label: opening ? 'Bật bán' : 'Tắt bán',
    payload: { isActive: true, status: opening ? 'active' : 'paused' },
  };
}
