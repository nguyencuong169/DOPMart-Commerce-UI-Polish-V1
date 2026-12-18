import { describe, expect, it } from 'vitest';
import { comboSellingToggle, comboStatusDetails } from '../src/utils/comboStatus';

const now = Date.parse('2026-12-18T09:00:00Z');
const live = { isActive: true, status: 'active', availableSets: 4, availabilityReason: 'available' };
describe('admin combo status and sale switch', () => {
  it('keeps schedule and quota blocks separate from a manually paused combo', () => {
    expect(comboStatusDetails({ ...live, availabilityReason: 'scheduled', startDate: '2026-12-19' }, now))
      .toMatchObject({ label: 'Chưa đến ngày bán', group: 'scheduled' });
    expect(comboStatusDetails({ ...live, availabilityReason: 'scheduled' }, now).label).toBe('Ngoài giờ bán');
    expect(comboStatusDetails({ ...live, availabilityReason: 'scheduled', endDate: '2026-12-17' }, now))
      .toMatchObject({ label: 'Hết hạn', group: 'unavailable' });
    expect(comboStatusDetails({ ...live, availabilityReason: 'limit', availableSets: 0 }, now).label).toBe('Hết suất giới hạn');
    expect(comboStatusDetails({ ...live, isActive: false, availabilityReason: 'scheduled' }, now).group).toBe('paused');
  });

  it('keeps the API end date inclusive', () => {
    expect(comboStatusDetails({ ...live, endDate: new Date(now).toISOString() }, now).group).toBe('active');
  });

  it('sends the operation its label promises regardless of availability', () => {
    const scheduled = { ...live, availabilityReason: 'scheduled' };
    expect(comboSellingToggle(scheduled))
      .toEqual({ opening: false, label: 'Tắt bán', payload: { status: 'paused', isActive: true } });
    expect(comboSellingToggle({ ...live, status: 'paused' }))
      .toEqual({ opening: true, label: 'Bật bán', payload: { status: 'active', isActive: true } });
  });
});
