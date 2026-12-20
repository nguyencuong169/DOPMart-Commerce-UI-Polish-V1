import { describe, expect, it } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import { inventoryWorkbook } from '../src/utils/reportWorkbook';

describe('reportWorkbook', () => {
  it('preserves blank cells, zero values, and literal text without formulas or rounding', () => {
    const row = { name: '=Tên & <hàng>', count: 1, cost: null, retail: 0n,
      profit: 1234567890123456n, unknownCostCount: 1, unknownBasePriceCount: 0 };
    const files = unzipSync(inventoryWorkbook([row], row, '2026-12-20'));
    const detail = strFromU8(files['xl/worksheets/sheet2.xml']!);
    expect(detail).toContain('<c r="A2" t="inlineStr"><is><t xml:space="preserve">=Tên &amp; &lt;hàng&gt;</t>');
    expect(detail).not.toContain('<f>');
    expect(detail).not.toContain('r="C2"');
    expect(detail).toContain('<c r="D2" s="2"><v>0</v></c>');
    expect(detail).toContain('<c r="E2" t="inlineStr"><is><t xml:space="preserve">1234567890123456</t>');
    expect(strFromU8(files['xl/worksheets/sheet1.xml']!)).toMatch(/r="B2" s="4"><v>\d+<\/v>/);
  });
});
