import {describe,it,expect} from 'vitest';
import {parseSellerProductPaste} from '../src/utils/sellerProductImport';

const header=['Mã hệ thống (để trống khi tạo mới)','Tên sản phẩm','Danh mục','Đơn vị','Giá bán (VND)','Giá gốc (VND)','Thương hiệu','Mô tả'].join('\t');
describe('seller draft import pasted ranges',()=>{
  it('keeps text keys, quoted multi-line values and source row for validation',()=>{
    const updateHeader=header.replace('để trống khi tạo mới','giữ nguyên khi cập nhật');
    const result=parseSellerProductPaste(updateHeader+'\r\n\r\n0007\tTrà\tdrinks\tChai\t19000\t\t\t"Trà ""mơ""\nít đường"');
    expect(result.sheetRows).toEqual([3]);
    expect(result.rows).toEqual([{productId:'0007',name:'Trà',category:'drinks',unit:'Chai',price:19000,description:'Trà "mơ"\nít đường'}]);
  });
  it('reports invalid amounts to the server and does not read inventory columns',()=>{
    expect(parseSellerProductPaste(header+'\n\tTrà\tdrinks\tChai\t19.000').rows[0]?.price).toBe(-1);
    expect(()=>parseSellerProductPaste(header+'\n\tTrà\tdrinks\tChai\t19000\t\t\t\t25')).toThrow(/cột ngoài mẫu/);
  });
  it('requires a generated reference only in update templates',()=>{
    const row='\tTrà\tdrinks\tChai\t19000';
    expect(parseSellerProductPaste(header+'\n'+row).rows[0]).not.toHaveProperty('productId');
    expect(()=>parseSellerProductPaste(header+'\nMANUAL'+row)).toThrow(/phải để trống mã/);
    expect(()=>parseSellerProductPaste(header.replace('để trống khi tạo mới','giữ nguyên khi cập nhật')+'\n'+row)).toThrow(/thiếu mã hệ thống/);
  });
  it('rejects unexpected headers, unfinished rows and overlarge batches',()=>{
    expect(()=>parseSellerProductPaste('SKU\tTên\nA\tTrà')).toThrow(/tiêu đề/);
    expect(()=>parseSellerProductPaste(header+'\n\t"Trà')).toThrow(/chưa đóng/);
    expect(()=>parseSellerProductPaste([header,...Array(101).fill('\tTrà\tdrinks\tChai\t19000')].join('\n'))).toThrow(/100 dòng/);
  });
});
