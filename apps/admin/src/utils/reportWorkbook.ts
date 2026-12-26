import { strToU8, zipSync } from 'fflate';
import type { RevenueWorkbookData, SkuReport } from '../types/financialReport';

const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const spreadsheet = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const relationships = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const packageRelationships = 'http://schemas.openxmlformats.org/package/2006/relationships';
const workbookType = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
const excelMime = workbookType + '.sheet';
const vietnamOffset = 7 * 3_600_000;
const moneyLimit = 999_999_999_999_999n;
type SheetDate = { date: number; time: boolean };
type Cell = string | number | bigint | SheetDate | null;
type Sheet = { name: string; headings: string[]; widths: number[]; rows: Cell[][]; filter?: boolean };

function textXml(value: string) {
  // Preserve literal OOXML escape-looking text; strip XML-invalid control characters.
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/_x[0-9a-f]{4}_/gi, m => '_x005F_' + m.slice(1))
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function column(index: number) {
  let result = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    result = String.fromCharCode(65 + (n - 1) % 26) + result;
  }
  return result;
}

function excelDate(date: string, time = false): SheetDate {
  const ms = Date.parse(time ? date : date + 'T00:00:00Z');
  if (!Number.isFinite(ms)) throw new Error('Ngày báo cáo không hợp lệ');
  return { date: (ms + (time ? vietnamOffset : 0)) / 86_400_000 + 25569, time };
}

function cellXml(ref: string, value: Cell, header: boolean) {
  if (value == null) return '';
  // Excel can round integers with more than 15 digits; preserve exact values as text.
  if (typeof value === 'bigint') value = value >= -moneyLimit && value <= moneyLimit ? Number(value) : value.toString();
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) throw new Error('Số liệu báo cáo không hợp lệ');
    if (Math.abs(value) <= Number(moneyLimit)) return '<c r="' + ref + '" s="2"><v>' + value + '</v></c>';
    value = String(value);
  }
  if (typeof value === 'object') {
    return '<c r="' + ref + '" s="' + (value.time ? 3 : 4) + '"><v>' + value.date + '</v></c>';
  }
  // An inline string stays literal in Excel, including IDs beginning with =, +, - or @.
  return '<c r="' + ref + '" t="inlineStr"' + (header ? ' s="1"' : '') +
    '><is><t xml:space="preserve">' + textXml(value) + '</t></is></c>';
}

function sheetXml(sheet: Sheet) {
  if (sheet.rows.length >= 1_048_576) throw new Error('Quá nhiều dòng. Hãy chọn kỳ ngắn hơn.');
  const rows = [sheet.headings, ...sheet.rows];
  const columns = sheet.widths.map((width, i) => '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + width + '" customWidth="1"/>').join('');
  const data = rows.map((r, i) => '<row r="' + (i + 1) + '"' + (i === 0 ? ' ht="30" customHeight="1"' : '') + '>' +
    r.map((cell, j) => cellXml(column(j) + (i + 1), cell, i === 0)).join('') + '</row>').join('');
  return xml + '<worksheet xmlns="' + spreadsheet + '"><sheetViews><sheetView workbookViewId="0">' +
    '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
    '<sheetFormatPr defaultRowHeight="17"/><cols>' + columns + '</cols><sheetData>' + data + '</sheetData>' +
    (sheet.filter ? '<autoFilter ref="A1:' + column(sheet.headings.length - 1) + rows.length + '"/>' : '') + '</worksheet>';
}

const styles = xml + '<styleSheet xmlns="' + spreadsheet + '">' +
  '<numFmts count="3"><numFmt numFmtId="164" formatCode="#,##0;[Red](#,##0);0"/>' +
  '<numFmt numFmtId="165" formatCode="dd/mm/yyyy hh:mm:ss"/><numFmt numFmtId="166" formatCode="dd/mm/yyyy"/></numFmts>' +
  '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font>' +
  '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>' +
  '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
  '<fill><patternFill patternType="solid"><fgColor rgb="FF164436"/><bgColor indexed="64"/></patternFill></fill></fills>' +
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
  '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>' +
  [164, 165, 166].map(id => '<xf numFmtId="' + id + '" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>').join('') +
  '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

function makeWorkbook(sheets: Sheet[]) {
  const files: Record<string, string> = {
    '[Content_Types].xml': xml + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="' + excelMime + '.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="' + workbookType + '.styles+xml"/>' +
      sheets.map((_, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="' + workbookType + '.worksheet+xml"/>').join('') + '</Types>',
    '_rels/.rels': xml + '<Relationships xmlns="' + packageRelationships + '"><Relationship Id="rId1" Type="' +
      relationships + '/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': xml + '<workbook xmlns="' + spreadsheet + '" xmlns:r="' + relationships +
      '"><bookViews><workbookView activeTab="0"/></bookViews><sheets>' +
      sheets.map((s, i) => '<sheet name="' + textXml(s.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets></workbook>',
    'xl/_rels/workbook.xml.rels': xml + '<Relationships xmlns="' + packageRelationships + '">' +
      sheets.map((_, i) => '<Relationship Id="rId' + (i + 1) + '" Type="' + relationships + '/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') +
      '<Relationship Id="rIdStyles" Type="' + relationships + '/styles" Target="styles.xml"/></Relationships>',
    'xl/styles.xml': styles,
  };
  sheets.forEach((s, i) => { files['xl/worksheets/sheet' + (i + 1) + '.xml'] = sheetXml(s); });
  return zipSync(Object.fromEntries(Object.entries(files).map(([path, data]) => [path, strToU8(data)])), { level: 3 });
}

export function revenueWorkbook(data: RevenueWorkbookData, firstDay: string, lastDay: string) {
  const s = data.summary;
  const adjusted = data.rows.some(o => o.costAdjustment !== undefined);
  return makeWorkbook([
    { name: 'Tổng hợp', headings: ['Chỉ tiêu', 'Giá trị'], widths: [48, 23], rows: [
      ['Từ ngày (VN)', excelDate(firstDay)], ['Đến hết ngày (VN)', excelDate(lastDay)],
      ['Đơn đã giao', s.completedOrders], ['Tiền hàng trước voucher (VND)', s.completedOrderSubtotal],
      ['Voucher giảm tiền hàng (VND)', -s.completedOrderMerchandiseDiscount],
      ['Doanh thu thuần tiền hàng (VND)', s.completedOrderNetMerchandiseRevenue],
      ['Phí giao sau ưu đãi (VND)', s.completedOrderShippingCollected], ['Tổng tiền đơn (VND)', s.completedOrderRevenue],
      ['Giá vốn hàng bán (VND)', s.completedOrderCogs],
      ...(adjusted ? [['Giá vốn gốc (VND)', s.completedOrderOriginalCogs ?? null], ['Điều chỉnh giá vốn (VND)', s.completedOrderCostAdjustment ?? 0]] as [string, number | null][] : []), ['Lãi gộp sau giảm giá (VND)', s.completedOrderNetProfit],
      ['Giảm chưa phân loại (VND)', -s.completedOrderUnclassifiedDiscount], ['Đơn cần đối chiếu', s.completedOrderUnreconciledCount],
    ] },
    { name: 'Đơn hàng', headings: ['Mã đơn', 'Ngày ghi nhận (giờ Việt Nam)', 'Dùng ngày tạo thay thế', 'Voucher',
      'Tiền hàng trước voucher', 'Giảm tiền hàng', 'Doanh thu thuần tiền hàng', 'Phí giao', 'Giảm phí giao',
      'Phí giao thu', 'Tổng tiền đơn', 'Giá vốn', 'Lãi gộp sau giảm giá', 'Giảm chưa phân loại', 'Cần đối chiếu', ...(adjusted ? ['Giá vốn gốc', 'Điều chỉnh giá vốn'] : [])],
      widths: [30, 25, 20, 22, 24, 18, 25, 16, 16, 16, 16, 16, 22, 22, 16, ...(adjusted ? [20, 22] : [])], filter: true,
      rows: data.rows.map(o => [o.id, excelDate(o.recognizedAt, true), o.usedCreatedAtFallback ? 'Có' : 'Không', o.promotionCode,
        o.subtotal, o.merchandiseDiscount, o.netMerchandiseRevenue, o.shippingFee, o.shippingDiscount, o.shippingCollected,
        o.total, o.cogs, o.grossProfit, o.unclassifiedDiscount || null, o.needsReconciliation ? 'Có' : 'Không', ...(adjusted ? [o.originalCogs===undefined?o.cogs:o.originalCogs,o.costAdjustment??0] : [])]) },
  ]);
}

export type InventoryWorkbookRow = {
  name: string; count: number; cost: bigint | null; retail: bigint | null; profit: bigint | null;
  unknownCostCount: number; unknownBasePriceCount: number;
};
export function inventoryWorkbook(rows: InventoryWorkbookRow[], total: InventoryWorkbookRow, day: string) {
  return makeWorkbook([
    { name: 'Tổng hợp', headings: ['Chỉ tiêu theo bộ lọc', 'Giá trị'], widths: [42, 24], rows: [
      ['Ngày xuất (VN)', excelDate(day)], ['Số danh mục', rows.length], ['Số sản phẩm', total.count],
      ['Giá trị tồn theo giá vốn (VND)', total.cost], ['Giá trị tồn theo giá bán (VND)', total.retail],
      ['Lãi gộp tiềm năng (VND)', total.profit], ['SKU thiếu giá vốn', total.unknownCostCount],
      ['SKU thiếu giá bán cơ sở', total.unknownBasePriceCount],
    ] },
    { name: 'Tồn kho', headings: ['Danh mục', 'Số sản phẩm', 'Giá trị tồn theo giá vốn', 'Giá trị tồn theo giá bán',
      'Lãi gộp tiềm năng', 'SKU thiếu giá vốn', 'SKU thiếu giá bán cơ sở'],
      widths: [35, 16, 24, 24, 23, 20, 22], filter: true,
      rows: rows.map(r => [r.name, r.count, r.cost, r.retail, r.profit, r.unknownCostCount, r.unknownBasePriceCount]) },
  ]);
}

export function skuWorkbook(data:SkuReport,firstDay:string,lastDay:string,search:string,incomplete:boolean) {
  const amount=(s:string|null)=>s===null?null:BigInt(s);
  return makeWorkbook([
    {name:'Tổng hợp',headings:['Chỉ tiêu toàn kỳ','Giá trị'],widths:[46,30],rows:[
      ['Từ ngày (VN)',excelDate(firstDay)],['Đến ngày (VN)',excelDate(lastDay)],['Bộ lọc tìm kiếm',search||'Tất cả'],['Cần đối soát',incomplete?'Có':'Tất cả'],['SKU toàn kỳ',data.summary.skuCount],['Đơn toàn kỳ',data.summary.orderCount],['Doanh thu thuần',amount(data.summary.net)],['Giá vốn gốc',amount(data.summary.originalCost)],['Điều chỉnh',amount(data.summary.adjustment)],['Giá vốn hiệu lực',amount(data.summary.cost)],['Lãi/lỗ gộp',amount(data.summary.profit)],['Dòng chưa đủ dữ liệu',data.summary.incompleteLines],['Đơn chưa phân bổ',data.summary.unallocatedOrders],['Doanh thu báo cáo đơn',amount(data.summary.orderNet)],['Khớp doanh thu',data.summary.revenueReconciled?'Có':'Chưa đối soát'],['Phương pháp','Phân bổ giảm theo tỷ trọng giá trị dòng bán; không tính phí giao.'],
    ]},
    {name:'Chi tiết SKU',headings:['SKU','Sản phẩm','Đã bán (cơ sở)','Đơn','Tiền hàng','Giảm phân bổ','Tiền hàng thuần','Giá vốn gốc','Điều chỉnh','Giá vốn hiệu lực','Lãi/lỗ gộp','Dòng cần đối soát'],widths:[23,36,20,12,21,21,21,21,21,21,21,21],filter:true,rows:data.rows.map(r=>[r.productId,r.productName,amount(r.quantity),r.orderCount,amount(r.gross),amount(r.discount),amount(r.net),amount(r.originalCost),amount(r.adjustment),amount(r.cost),amount(r.profit),r.incompleteLines])},
  ]);
}

export function saveReportWorkbook(filename: string, bytes: Uint8Array) {
  const url = URL.createObjectURL(new Blob([Uint8Array.from(bytes)], { type: excelMime }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
