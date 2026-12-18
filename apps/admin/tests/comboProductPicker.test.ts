import { describe, expect, it } from 'vitest';
import { comboProductCaption, comboProductPackage, comboProductSearchText, type ComboPickerProduct } from '../src/utils/comboProductPicker';

const milk = (id: string, measure: string): ComboPickerProduct => ({
  id, sku: id, name: 'TH true MILK ít đường', unit: 'Lốc 4 hộp', catalogUnit: `Lốc 4 hộp ${measure}`, stock: 88,
});

describe('combo product picker labels', () => {
  it('keeps the size when the default sale unit name omits it', () => {
    const small = milk('sku-00362', '110ml');
    const large = milk('sku-00355', '180 ml');
    expect(comboProductCaption(small)).toBe('TH true MILK ít đường · 110ml');
    expect(comboProductCaption(large)).toBe('TH true MILK ít đường · 180 ml');
    expect(comboProductPackage(small)).toBe('Lốc 4 hộp 110ml');
    expect(comboProductSearchText(large)).toContain('180ml');
    expect(comboProductSearchText(small)).toContain('sku-00362');
  });

  it('does not restate a volume already in the product name or show a different pack', () => {
    const product = { ...milk('x', '110ml'), name: 'Sữa 110 ml', variantLabel: '110ml', unit: 'Hộp 110ml' };
    expect(comboProductCaption(product)).toBe('Sữa 110 ml');
    expect(comboProductPackage(product)).toBe('Hộp 110ml');
  });
});
