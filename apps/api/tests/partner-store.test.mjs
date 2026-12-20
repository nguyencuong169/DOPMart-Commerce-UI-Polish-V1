import assert from 'node:assert/strict';
import { test } from 'node:test';
import { comboAvailable, comboIsVisible } from '../src/combo-domain.ts';
import {
  normalizePartnerStorePayload,
  partnerStoreAvailability,
  partnerStoreIsOpen,
  publicPartnerStoreSummary,
  validatePartnerStoreId,
  withinPartnerStoreHours,
} from '../src/partner-store.ts';

// 2026-12-20T03:00:00Z = 10:00 Vietnam local time (UTC+7)
const morningVn = new Date('2026-12-20T03:00:00Z');
// 2026-12-20T12:30:00Z = 19:30 Vietnam local time (UTC+7)
const eveningVn = new Date('2026-12-20T12:30:00Z');

test('partner store availability respects status and Vietnam UTC+7 daily hours', () => {
  assert.equal(partnerStoreAvailability(null, morningVn), 'open');
  assert.equal(partnerStoreIsOpen({ status: 'ACTIVE', dailyHours: null }, morningVn), true);
  assert.equal(partnerStoreAvailability({ status: 'PAUSED', dailyHours: null }, morningVn), 'paused');
  assert.equal(partnerStoreAvailability({ status: 'ARCHIVED', dailyHours: null }, morningVn), 'archived');

  assert.equal(withinPartnerStoreHours('08:30 - 17:30', morningVn), true);
  assert.equal(withinPartnerStoreHours('08:30 - 17:30', eveningVn), false);
  assert.equal(partnerStoreAvailability({ status: 'ACTIVE', dailyHours: '08:30 - 17:30' }, eveningVn), 'outside_hours');
  assert.equal(partnerStoreIsOpen({ status: 'ACTIVE', dailyHours: '08:30 - 17:30' }, eveningVn), false);

  // Overnight shift (e.g. 18:00 - 02:00)
  assert.equal(withinPartnerStoreHours('18:00 - 02:00', eveningVn), true);
  assert.equal(withinPartnerStoreHours('18:00 - 02:00', morningVn), false);
});

test('publicPartnerStoreSummary normalizes tone and exposes availability', () => {
  const summary = publicPartnerStoreSummary(
    {
      id: 'bep-nha-may',
      name: 'Bếp Nhà Mây',
      tagline: 'Cơm nhà & ăn vặt văn phòng',
      description: 'Món nóng chuẩn bị mỗi sáng.',
      ownerName: 'Chị Mây',
      contactInfo: 'Ext 204',
      themeTone: 'unknown-tone',
      status: 'ACTIVE',
      dailyHours: '08:00 - 18:00',
      sortOrder: 10,
    },
    morningVn,
  );
  assert.equal(summary.themeTone, 'orange');
  assert.equal(summary.availability, 'open');
  assert.equal(summary.isOpenNow, true);
});

test('validatePartnerStoreId and normalizePartnerStorePayload enforce slug and payload rules', () => {
  assert.equal(validatePartnerStoreId('  Bep-Nha-May-01 '), 'bep-nha-may-01');
  assert.throws(() => validatePartnerStoreId('a'));
  assert.throws(() => validatePartnerStoreId('bep_nha_may'));
  assert.throws(() => validatePartnerStoreId('bếp-nhà-mây'));

  const created = normalizePartnerStorePayload(
    {
      name: '  Bếp Nhà Mây  ',
      tagline: ' Ăn vặt ngon ',
      themeTone: 'green',
      status: 'active',
      dailyHours: '08:30–17:30',
      sortOrder: 20,
    },
    'create',
  );
  assert.deepEqual(created, {
    name: 'Bếp Nhà Mây',
    tagline: 'Ăn vặt ngon',
    description: '',
    ownerName: '',
    contactInfo: '',
    themeTone: 'green',
    status: 'ACTIVE',
    dailyHours: '08:30 - 17:30',
    sortOrder: 20,
  });

  assert.throws(() =>
    normalizePartnerStorePayload({ name: 'Quầy lưu trữ', status: 'ARCHIVED' }, 'create'),
  );
  assert.throws(() =>
    normalizePartnerStorePayload({ name: 'Quầy lỗi giờ', dailyHours: '8:30 - 17:30' }, 'create'),
  );
});

test('managed combos automatically hide when a component belongs to a paused or closed partner store', () => {
  const baseCombo = {
    id: 'combo-office',
    name: 'Combo xế chiều',
    desc: null,
    comboPrice: 45000,
    isActive: true,
    status: 'active',
    startDate: null,
    endDate: null,
    quantityLimit: 0,
    quantitySold: 0,
    items: [
      {
        productId: 'sku-1',
        qty: 1,
        product: {
          id: 'sku-1',
          name: 'Bánh tráng',
          price: 25000,
          active: true,
          category: 'snacks',
          partnerStore: { status: 'ACTIVE', dailyHours: '08:30 - 17:30' },
          inventory: { quantity: 10 },
        },
      },
      {
        productId: 'sku-2',
        qty: 1,
        product: {
          id: 'sku-2',
          name: 'Trà tắc',
          price: 25000,
          active: true,
          category: 'beverages',
          partnerStore: null,
          inventory: { quantity: 10 },
        },
      },
    ],
  };

  assert.equal(comboIsVisible(baseCombo, morningVn), true);
  assert.equal(comboAvailable(baseCombo, morningVn), 10);

  // Outside partner store hours -> combo becomes hidden & unavailable
  assert.equal(comboIsVisible(baseCombo, eveningVn), false);
  assert.equal(comboAvailable(baseCombo, eveningVn), 0);

  // Paused partner store -> combo becomes hidden & unavailable even during hours
  const pausedCombo = structuredClone(baseCombo);
  pausedCombo.items[0].product.partnerStore = { status: 'PAUSED', dailyHours: '08:30 - 17:30' };
  assert.equal(comboIsVisible(pausedCombo, morningVn), false);
  assert.equal(comboAvailable(pausedCombo, morningVn), 0);
});
