import { describe, expect, it } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import { inventoryWorkbook, revenueWorkbook, skuWorkbook } from '../src/utils/reportWorkbook';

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
  it('exports original and adjusted COGS separately without changing saved revenue', () => {
    const data = {total:1,page:1,pageSize:20,summary:{
      completedOrders:1,completedOrderRevenue:345000,completedOrderSubtotal:345000,
      completedOrderMerchandiseDiscount:0,completedOrderNetMerchandiseRevenue:345000,
      completedOrderShippingFee:0,completedOrderShippingDiscount:0,completedOrderShippingCollected:0,
      completedOrderUnclassifiedDiscount:0,completedOrderUnreconciledCount:0,
      completedOrderCogs:360000,completedOrderOriginalCogs:300000,completedOrderCostAdjustment:60000,
      completedOrderCostComplete:true,completedOrderGrossProfitBeforeVoucher:-15000,completedOrderNetProfit:-15000
    },rows:[{id:'qa-order',recognizedAt:'2026-12-26T02:00:00Z',usedCreatedAtFallback:false,promotionCode:null,
      subtotal:345000,merchandiseDiscount:0,netMerchandiseRevenue:345000,shippingCollected:0,
      unclassifiedDiscount:0,needsReconciliation:false,total:345000,cogs:360000,originalCogs:300000,
      costAdjustment:60000,grossProfit:-15000,shippingFee:0,shippingDiscount:0}]};
    const files = unzipSync(revenueWorkbook(data,'2026-12-26','2026-12-26'));
    const detail = strFromU8(files['xl/worksheets/sheet2.xml']!);
    expect(detail).toContain('Điều chỉnh giá vốn');
    expect(detail).toContain('<v>345000</v>');
    expect(detail).toContain('<v>360000</v>');
    expect(detail).toContain('<v>300000</v>');
    expect(detail).toContain('<v>60000</v>');
    expect(detail).toContain('<v>-15000</v>');
  });
  it('exports scoped SKU details and unknown amounts as blank cells',()=>{
    const row={productId:'sku-a',productName:'Red Bull',quantity:'30',orderCount:1,lineCount:1,incompleteLines:1,gross:'345000',discount:'0',net:'345000',originalCost:null,adjustment:'60000',cost:null,profit:null};
    const files=unzipSync(skuWorkbook({page:1,pageSize:20,total:1,rows:[row],summary:{...row,skuCount:1,unallocatedOrders:0,orderNet:'345000',revenueReconciled:true}},'2026-12-26','2026-12-26','Red',true));
    const sheet=strFromU8(files['xl/worksheets/sheet2.xml']!);
    expect(sheet).toContain('sku-a');expect(sheet).toContain('<v>345000</v>');expect(sheet).toContain('<v>60000</v>');expect(sheet).not.toContain('r="H2"');expect(sheet).not.toContain('r="K2"');
    expect(strFromU8(files['xl/worksheets/sheet1.xml']!)).toContain('Red');
  });

});
