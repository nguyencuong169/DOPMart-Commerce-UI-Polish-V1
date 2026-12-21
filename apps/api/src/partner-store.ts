import { BadRequestException } from '@nestjs/common';

export function partnerHoursValid(hours: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d\s*[-–—]\s*([01]\d|2[0-3]):[0-5]\d$/.test(hours.trim());
}

export const PARTNER_STORE_TONES = ['orange', 'navy', 'green', 'purple', 'community'] as const;
export type PartnerStoreTone = (typeof PARTNER_STORE_TONES)[number];

export const PARTNER_STORE_STATUSES = ['ACTIVE', 'PAUSED', 'ARCHIVED'] as const;
export type PartnerStoreStatus = (typeof PARTNER_STORE_STATUSES)[number];

export type PartnerStoreAvailability = 'open' | 'paused' | 'outside_hours' | 'archived' | 'pending';

export interface PartnerStoreStateLike {
  id: string;
  logoPath?: string | null;
  name: string;
  tagline: string;
  description: string;
  ownerName: string;
  contactInfo: string;
  themeTone: string;
  status: string;
  dailyHours?: string | null;
  sortOrder: number;
  ownerCustomerId?: string | null;
  ownerPaused?: boolean;
}

export function withinPartnerStoreHours(hours: string | null | undefined, now = new Date()): boolean {
  if (!hours?.trim()) return true;
  if (!partnerHoursValid(hours)) return false;
  const [start, end] = hours.trim().split(/\s*[-–—]\s*/).map((t) => {
    const [h, m] = t.split(':').map(Number);
    return h * 60 + m;
  });
  const local = new Date(now.getTime() + 7 * 3_600_000);
  const minute = local.getUTCHours() * 60 + local.getUTCMinutes();
  return start <= end ? minute >= start && minute <= end : minute >= start || minute <= end;
}

export function partnerStoreAvailability(
  store: Pick<PartnerStoreStateLike, 'status' | 'dailyHours' | 'ownerPaused'> | null | undefined,
  now = new Date(),
): PartnerStoreAvailability {
  if (!store) return 'open';
  if (store.status === 'ARCHIVED') return 'archived';
  if (store.status === 'PENDING') return 'pending';
  if (store.status !== 'ACTIVE' || store.ownerPaused) return 'paused';
  if (!withinPartnerStoreHours(store.dailyHours, now)) return 'outside_hours';
  return 'open';
}

export function partnerStoreIsOpen(
  store: Pick<PartnerStoreStateLike, 'status' | 'dailyHours' | 'ownerPaused'> | null | undefined,
  now = new Date(),
): boolean {
  return partnerStoreAvailability(store, now) === 'open';
}

export function publicPartnerStoreSummary(store: PartnerStoreStateLike, now = new Date()) {
  const availability = partnerStoreAvailability(store, now);
  return {
    id: store.id,
    name: store.name,
    logoPath: store.logoPath ?? null,
    selfFulfilled: !!store.ownerCustomerId,
    voucherEligible: !!store.ownerCustomerId,
    tagline: store.tagline,
    description: store.description,
    ownerName: store.ownerName,
    contactInfo: store.contactInfo,
    themeTone: PARTNER_STORE_TONES.includes(store.themeTone as PartnerStoreTone) ? store.themeTone : 'orange',
    status: store.status,
    dailyHours: store.dailyHours ?? null,
    sortOrder: store.sortOrder,
    availability,
    isOpenNow: availability === 'open',
  };
}

export function validatePartnerStoreId(raw: unknown): string {
  if (typeof raw !== 'string') throw new BadRequestException('Mã gian hàng không hợp lệ.');
  const id = raw.trim().toLowerCase();
  if (!id || id.length < 2 || id.length > 64 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
    throw new BadRequestException('Mã gian hàng chỉ gồm chữ thường không dấu, số và dấu gạch ngang (2–64 ký tự).');
  }
  return id;
}

function cleanText(raw: unknown, field: string, maxLength: number, required = false): string {
  if (raw === undefined || raw === null) {
    if (required) throw new BadRequestException(`Vui lòng nhập ${field}.`);
    return '';
  }
  if (typeof raw !== 'string') throw new BadRequestException(`${field} không hợp lệ.`);
  const trimmed = raw.trim();
  if (required && !trimmed) throw new BadRequestException(`Vui lòng nhập ${field}.`);
  if (trimmed.length > maxLength) throw new BadRequestException(`${field} không vượt quá ${maxLength} ký tự.`);
  return trimmed;
}

export function normalizePartnerStorePayload(raw: unknown, mode: 'create' | 'update') {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new BadRequestException('Dữ liệu gian hàng không hợp lệ.');
  }
  const body = raw as Record<string, unknown>;
  const data: Record<string, unknown> = {};

  if (mode === 'create' || body.name !== undefined) {
    data.name = cleanText(body.name, 'tên gian hàng', 120, true);
  }
  if (mode === 'create' || body.tagline !== undefined) {
    data.tagline = cleanText(body.tagline, 'khẩu hiệu / mô tả ngắn', 180, false);
  }
  if (mode === 'create' || body.description !== undefined) {
    data.description = cleanText(body.description, 'giới thiệu gian hàng', 1500, false);
  }
  if (mode === 'create' || body.ownerName !== undefined) {
    data.ownerName = cleanText(body.ownerName, 'người phụ trách / chủ quầy', 120, false);
  }
  if (mode === 'create' || body.contactInfo !== undefined) {
    data.contactInfo = cleanText(body.contactInfo, 'thông tin liên hệ', 180, false);
  }
  if (mode === 'create' || body.themeTone !== undefined) {
    const tone = typeof body.themeTone === 'string' ? body.themeTone.trim() : 'orange';
    if (!PARTNER_STORE_TONES.includes(tone as PartnerStoreTone)) {
      throw new BadRequestException('Tông màu sân khấu không hợp lệ.');
    }
    data.themeTone = tone;
  }
  if (mode === 'create' || body.status !== undefined) {
    const status = typeof body.status === 'string' ? body.status.trim().toUpperCase() : 'ACTIVE';
    if (!PARTNER_STORE_STATUSES.includes(status as PartnerStoreStatus)) {
      throw new BadRequestException('Trạng thái gian hàng không hợp lệ.');
    }
    if (mode === 'create' && status === 'ARCHIVED') {
      throw new BadRequestException('Không tạo gian hàng mới ở trạng thái Lưu trữ.');
    }
    data.status = status;
  }
  if (mode === 'create' || body.dailyHours !== undefined) {
    if (body.dailyHours === null || body.dailyHours === undefined || String(body.dailyHours).trim() === '') {
      data.dailyHours = null;
    } else {
      if (typeof body.dailyHours !== 'string' || !partnerHoursValid(body.dailyHours)) {
        throw new BadRequestException('Khung giờ mở bán phải theo định dạng HH:MM - HH:MM (ví dụ: 08:30 - 17:30).');
      }
      data.dailyHours = body.dailyHours.trim().replace(/\s*[-–—]\s*/, ' - ');
    }
  }
  if (mode === 'create' || body.sortOrder !== undefined) {
    const sortOrder = body.sortOrder === undefined ? 0 : body.sortOrder;
    if (typeof sortOrder !== 'number' || !Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 100000) {
      throw new BadRequestException('Thứ tự hiển thị phải là số nguyên từ 0 đến 100000.');
    }
    data.sortOrder = sortOrder;
  }

  return data;
}
