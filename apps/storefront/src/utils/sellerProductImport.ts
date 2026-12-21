const CREATE_HEADER = 'Mã hệ thống (để trống khi tạo mới)';
const UPDATE_HEADER = 'Mã hệ thống (giữ nguyên khi cập nhật)';
const PRODUCT_FIELDS = ['Tên sản phẩm','Danh mục','Đơn vị','Giá bán (VND)','Giá gốc (VND)','Thương hiệu','Mô tả'];

export type SellerImportRow = {
  productId?: string; name: string; category: string; unit: string; price: number;
  oldPrice?: number; brand?: string; description?: string;
};
type Details = Omit<SellerImportRow,'productId'|'oldPrice'> & { oldPrice: number | null };
export type SellerImportPreview = {
  reviewToken: string | null;
  rows: { row: number; productId:string; action:'create'|'update'|'unchanged'|'error'; issue?:string; fields?:Details; before?:Details|null }[];
};

export const importActionLabels = {create:'Tạo nháp',update:'Cập nhật nháp',unchanged:'Không đổi',error:'Lỗi'} as const;
const MAX_BYTES=75*1024;

function pasteRows(text: string) {
  if (new TextEncoder().encode(text).length>MAX_BYTES) throw new Error('Bảng quá lớn. Hãy chia thành nhiều lượt.');
  const source=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  const result: {row:number; cells:string[]; issues:string[]}[]=[];
  let cells:string[]=[], cell='', quoted=false, closed=false, row=1;
  const endCell=()=>{cells.push(cell.trim());cell='';closed=false;};
  const endRow=()=>{endCell();if(cells.some(Boolean))result.push({row,cells,issues:[]});cells=[];row++;};
  for(let i=0;i<source.length;i++){
    const char=source[i];
    if(quoted){
      if(char==='"'&&source[i+1]==='"'){cell+='"';i++;}
      else if(char==='"'){quoted=false;closed=true;}
      else cell+=char;
    } else if(char==='\t') endCell();
    else if(char==='\n') endRow();
    else if(char==='"'&&!cell&&!closed) quoted=true;
    else if(closed) throw new Error('Bảng dán có ô văn bản không đúng định dạng.');
    else cell+=char;
  }
  if(quoted)throw new Error('Bảng dán có ô văn bản chưa đóng dấu ngoặc kép.');
  endRow();return result;
}

function products(records: ReturnType<typeof pasteRows>) {
  const [head,...data]=records;
  const type=head?.cells[0];
  const update=type===UPDATE_HEADER;
  const hasHeader=Boolean(head?.cells.length===PRODUCT_FIELDS.length+1 && (type===CREATE_HEADER || update) &&
    PRODUCT_FIELDS.every((field,index)=>head.cells[index+1]===field));
  if(!head || !hasHeader || head.issues.length)throw new Error('Hãy dùng mẫu mới của gian hàng và giữ nguyên hàng tiêu đề.');
  if(!data.length || data.length>100)throw new Error('Mỗi lượt cần từ 1 đến 100 dòng sản phẩm.');
  const rows=data.map(({row,cells,issues})=>{
    if(issues.length)throw new Error('Dòng '+row+': '+issues[0]);
    if(cells.slice(8).some(Boolean))throw new Error('Dòng '+row+': có cột ngoài mẫu.');
    const [productId='',name='',category='',unit='',price='',oldPrice='',brand='',description='']=cells;
    if(update&&!productId)throw new Error('Dòng '+row+': thiếu mã hệ thống. Hãy giữ mã đã điền trong tệp cập nhật.');
    if(!update&&productId)throw new Error('Dòng '+row+': mẫu tạo mới phải để trống mã. Hệ thống sẽ cấp mã khi lưu.');
    // Send a validation sentinel, not NaN (which JSON turns into null).
    const amount=(value:string)=>/^\d{1,9}$/.test(value)?Number(value):-1;
    return {...(update?{productId}:{}),name,category,unit,price:amount(price),
      ...(oldPrice?{oldPrice:amount(oldPrice)}:{}),...(brand?{brand}:{}),...(description?{description}:{})};
  });
  if(new TextEncoder().encode(JSON.stringify(rows)).length>MAX_BYTES)throw new Error('Bảng quá lớn. Hãy chia thành nhiều lượt.');
  return {rows, sheetRows: data.map(record=>record.row)};
}
export function parseSellerProductPaste(text:string){return products(pasteRows(text));}
export async function parseSellerProductFile(bytes:ArrayBuffer){
  const {parseProductImportWorkbook}=await import('../../../admin/src/utils/productImportWorkbook');
  return products(parseProductImportWorkbook(bytes));
}
export async function saveSellerImportTemplate(categories:{id:string;name:string}[], drafts?:readonly SellerImportRow[], part=1){
  const {buildSellerProductImportTemplate}=await import('../../../admin/src/utils/productImportTemplate');
  const values=drafts?.map(row=>[row.productId,row.name,row.category,row.unit,row.price,row.oldPrice??'',row.brand??'',row.description??'']);
  const blob=new Blob([buildSellerProductImportTemplate(categories,[drafts?UPDATE_HEADER:CREATE_HEADER,...PRODUCT_FIELDS],values)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  const link=document.createElement('a');link.href=URL.createObjectURL(blob);
  link.download=drafts?`dopmart-cap-nhat-gian-hang-${part}.xlsx`:'dopmart-mau-tao-san-pham-moi.xlsx';
  document.body.appendChild(link);link.click();link.remove();
  const url=link.href;window.setTimeout(()=>URL.revokeObjectURL(url),1500);
}
