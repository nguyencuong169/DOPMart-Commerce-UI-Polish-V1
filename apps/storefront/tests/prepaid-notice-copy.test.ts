import { describe, expect, it } from 'vitest';
import { isPrepaidFinancialNotice, prepaidNoticeLines, prepaidNoticeParts } from '../../prepaid-commerce';
import { prepaidPaymentLabel } from '../src/utils/prepaidCards';

describe('stored-value display without changing settlement', () => {
  it('renders exact amounts without splitting thousands separators and leaves ordinary posts alone', () => {
    const body='Đã dùng 143.750đ từ thẻ. Số dư thẻ khả dụng: 0đ. Còn trả 26.250đ khi nhận hàng. Mã đơn #…123.';
    const lines=prepaidNoticeLines(body,'order_placed');
    expect(lines).toEqual(['Đã trừ thẻ · 143.750đ','Số dư · 0đ','COD khi nhận hàng · 26.250đ','Mã đơn #…123.']);
    expect(lines.flatMap(prepaidNoticeParts).filter(x=>x.money).map(x=>x.text)).toEqual(['143.750đ','0đ','26.250đ']);
    expect(prepaidNoticeLines(body,'classified_reply')).toEqual([body]);
    expect(prepaidNoticeLines('Đã dùng hết số dư thẻ khả dụng. Không cần trả thêm.','order_placed')).toEqual(['Số dư · 0đ (đã dùng hết)','Không thu COD · 0đ']);
    expect(isPrepaidFinancialNotice('Mỗi thẻ chỉ được cấp một lần.','prepaid')).toBe(true);
    expect(isPrepaidFinancialNotice('Mở đơn để kiểm tra.','order_placed')).toBe(false);
  });
  it('does not label mixed partner COD as fully paid and recognizes refunds', () => {
    expect(prepaidPaymentLabel({payment:'prepaid',prepaidAmount:60000,remainingAmountDue:0})).toBe('Đã thanh toán bằng thẻ trả trước');
    expect(prepaidPaymentLabel({payment:'cod',prepaidAmount:60000,remainingAmountDue:30000})).toContain('COD');
    expect(prepaidPaymentLabel({payment:'cod',prepaidAmount:60000,prepaidRefunded:60000,remainingAmountDue:30000})).toBe('Khi nhận hàng (COD)');
  });
});
