import { describe, expect, it } from 'vitest';
import { voucherStatus } from '../src/utils/voucherStatus';

const now = Date.parse('2026-12-18T12:00:00Z');
const voucher = { kind: 'percent', active: true, startsAt: null, endsAt: null, quantityLimit: 0, usedCount: 0 };

describe('admin voucher status', () => {
  it('distinguishes exact quota exhaustion from unlimited use', () => {
    expect(voucherStatus({ ...voucher, quantityLimit: 1, usedCount: 1 }, now)).toBe('exhausted');
    expect(voucherStatus({ ...voucher, quantityLimit: 2, usedCount: 1 }, now)).toBe('active');
    expect(voucherStatus({ ...voucher, usedCount: 12 }, now)).toBe('active');
  });
  it('matches the API start and end boundaries', () => {
    expect(voucherStatus({ ...voucher, startsAt: new Date(now + 1).toISOString() }, now)).toBe('scheduled');
    expect(voucherStatus({ ...voucher, startsAt: new Date(now).toISOString() }, now)).toBe('active');
    expect(voucherStatus({ ...voucher, endsAt: new Date(now).toISOString() }, now)).toBe('expired');
  });
  it('keeps manually disabled and legacy shipping vouchers distinct', () => {
    expect(voucherStatus({ ...voucher, active: false }, now)).toBe('paused');
    expect(voucherStatus({ ...voucher, kind: 'shipping', active: false }, now)).toBe('unsupported');
  });
});
