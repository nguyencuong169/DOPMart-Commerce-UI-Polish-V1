import { PRODUCT_IMPORT_MIME, PRODUCT_IMPORT_SHEET } from "./productImportFormat";

type TemplateCategory = { id: string; name: string };

const xmlEscape = (value: unknown) =>
  String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

function columnName(index: number) {
  let name = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  }
  return name;
}

function crc32(bytes: Uint8Array) {
  let crc = -1;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ -1) >>> 0;
}

function zipFiles(files: Record<string, string>) {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  const u16 = (v: number) => [v & 255, (v >>> 8) & 255];
  const u32 = (v: number) => [...u16(v), ...u16(v >>> 16)];
  for (const [path, content] of Object.entries(files)) {
    const name = encoder.encode(path);
    const data = encoder.encode(content);
    const crc = crc32(data);
    const local = new Uint8Array([
      ...u32(0x04034b50), ...u16(20), ...u16(0x0800), ...u16(0),
      ...u16(0), ...u16(0x21), ...u32(crc), ...u32(data.length),
      ...u32(data.length), ...u16(name.length), ...u16(0), ...name, ...data,
    ]);
    chunks.push(local);
    central.push(new Uint8Array([
      ...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0x0800),
      ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(data.length),
      ...u32(data.length), ...u16(name.length), ...u16(0), ...u16(0),
      ...u16(0), ...u16(0), ...u32(0), ...u32(offset), ...name,
    ]));
    offset += local.length;
  }
  const centralSize = central.reduce((sum, part) => sum + part.length, 0);
  const end = new Uint8Array([
    ...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(central.length),
    ...u16(central.length), ...u32(centralSize), ...u32(offset), ...u16(0),
  ]);
  const output = new Uint8Array(offset + centralSize + end.length);
  let cursor = 0;
  for (const part of [...chunks, ...central, end]) {
    output.set(part, cursor);
    cursor += part.length;
  }
  return output;
}

function sheetXml(rows: unknown[][], firstDataRow = 0) {
  const rowXml = rows.map((row, rowIndex) => {
    const cells = row.map((value, colIndex) => {
      const ref = columnName(colIndex) + (rowIndex + 1);
      if (typeof value === "number") return `<c r="${ref}"><v>${value}</v></c>`;
      return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`;
    }).join("");
    return `<row r="${rowIndex + 1}">${cells}</row>`;
  }).join("");
  const validationXml = firstDataRow
    ? `<dataValidations count="1"><dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="Danh mục không hợp lệ" error="Hãy chọn danh mục trong danh sách" sqref="C${firstDataRow}:C502"><formula1>CategoryOptions</formula1></dataValidation></dataValidations>`
    : "";
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetViews><sheetView showGridLines="1" workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="20"/><sheetData>${rowXml}</sheetData>${validationXml}</worksheet>`;
}

export function buildProductImportTemplate(categories: TemplateCategory[]) {
  const activeCategories = categories.filter((category) => category.id && category.id !== "combo" && category.name);
  const inputRows: unknown[][] = [
    ["SKU", "Tên sản phẩm", "Danh mục", "Giá bán (VND)", "Giá vốn ban đầu (VND)", "Đơn vị", "Thương hiệu", "Xuất xứ", "Mô tả", "Định mức tồn", "Số lượng tồn", "Ghi chú"],
    ["__EXAMPLE__", "Nước suối 500ml", activeCategories[0]?.name ?? "", 7000, 4500, "Chai 500ml", "Thương hiệu mẫu", "Việt Nam", "Mô tả ngắn về sản phẩm", 10, 25, "DÒNG MẪU - XÓA TRƯỚC KHI IMPORT"],
  ];
  const categoryRows: unknown[][] = [
    ["Tên danh mục (dùng trong dropdown)", "Category ID (hệ thống)"],
    ...activeCategories.map((category) => [category.name, category.id]),
  ];
  const guideRows: unknown[][] = [
    ["HƯỚNG DẪN NHẬP SẢN PHẨM HÀNG LOẠT"],
    ["Cột", "Bắt buộc", "Giải thích / cách nhập", "Ví dụ"],
    ["SKU", "Không", "Để trống để hệ thống tự cấp SKU-IDxx khi tạo mới. Chỉ nhập SKU đang tồn tại để cập nhật; mã không tồn tại bị báo lỗi.", "SKU-ID01 (cập nhật)"],
    ["Tên sản phẩm", "Có", "Tên hiển thị trên hệ thống. Tên trùng SKU khác sẽ được cảnh báo.", "Nước suối 500ml"],
    ["Danh mục", "Có", "Chọn từ dropdown. Danh sách được lấy từ hệ thống tại thời điểm tải file.", activeCategories[0]?.name ?? "Chọn danh mục"],
    ["Giá bán (VND)", "Có", "Giá bán của quy cách cơ sở (hệ số 1). Không đổi giá các lốc/vỉ/thùng.", "7000"],
    ["Giá vốn ban đầu (VND)", "Không", "Giá nhập/giá vốn của tồn kho ban đầu. Để trống nếu chưa xác định; giá vốn sẽ được cập nhật từ phiếu nhập đã xác nhận.", "4500"],
    ["Đơn vị", "Không", "Tên quy cách cơ sở. Để trống khi cập nhật để giữ tên hiện tại.", "Chai 500ml"],
    ["Thương hiệu", "Không", "Tên thương hiệu.", "La Vie"],
    ["Xuất xứ", "Không", "Nơi sản xuất / xuất xứ.", "Việt Nam"],
    ["Mô tả", "Không", "Mô tả sản phẩm, tối đa 5.000 ký tự.", "Nước khoáng thiên nhiên"],
    ["Lưu ý", "", "Dòng __EXAMPLE__ là dòng minh họa và tự động bỏ qua. Xóa dòng này trước khi nhập dữ liệu thật.", ""],
    ["Định mức tồn", "Không", "Số nguyên từ 1 đến 1.000.000; mặc định 10 khi tạo mới, giữ nguyên khi cập nhật nếu bỏ trống.", "10"],
    ["Số lượng tồn", "Không", "Số nguyên từ 0 đến 1.000.000. Khi tạo mới: mặc định 0 nếu để trống. Khi cập nhật SKU: bắt buộc để trống để giữ tồn hiện tại. Muốn đổi tồn, dùng Phiếu nhập hoặc Điều chỉnh tồn.", "25"],
    ["Lưu ý", "", "Nhập trực tiếp tệp .xlsx, chỉ đọc sheet Nhap san pham. Tối đa 500 dòng sản phẩm và 5 MB.", ""],
    ["Lưu ý", "", "Giữ nguyên tiêu đề cột. Dán giá trị thay cho công thức; ô tùy chọn bỏ trống sẽ giữ dữ liệu của SKU hiện có.", ""],
  ];
  return encodeImportTemplate(inputRows, categoryRows, guideRows);
}

export function buildSellerProductImportTemplate(categories: TemplateCategory[], columns: string[], drafts?: unknown[][]) {
  const categoryRows=[['Tên danh mục','Mã danh mục'],
    ...categories.filter(c=>c.id && c.id!=='combo').map(c=>[c.name,c.id])];
  return encodeImportTemplate([columns,...(drafts??[])],categoryRows,[
    ['Mỗi tệp tối đa 100 sản phẩm. Giữ nguyên tên và thứ tự các cột.'],
    [drafts?'Không sửa hoặc xóa mã hệ thống đã điền sẵn. Chỉ sửa thông tin của dòng cần cập nhật.':'Để trống cột mã hệ thống. Mã được cấp tự động sau khi lưu.'],
    ['Dòng mới được lưu ẩn với tồn bằng 0. Chỉ cập nhật sản phẩm đang ẩn.'],
    ['Ô giá gốc, thương hiệu, mô tả để trống sẽ giữ lại giá trị cũ. Giá nhập bằng số nguyên VND, không dấu phân cách.'],
    ['Không ghi số tồn hay ảnh trong bảng. Cập nhật riêng sau khi lưu.'],
  ],2);
}

function encodeImportTemplate(inputRows: unknown[][], categoryRows: unknown[][], guideRows: unknown[][], firstDataRow=3) {
  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets><sheet name="${PRODUCT_IMPORT_SHEET}" sheetId="1" r:id="rId1"/><sheet name="Danh muc" sheetId="2" r:id="rId2"/><sheet name="Huong dan" sheetId="3" r:id="rId3"/></sheets><definedNames><definedName name="CategoryOptions">'Danh muc'!$A$2:$A$${Math.max(2, categoryRows.length)}</definedName></definedNames></workbook>`;
  const files: Record<string, string> = {
    "[Content_Types].xml": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    "_rels/.rels": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    "xl/workbook.xml": workbook,
    "xl/_rels/workbook.xml.rels": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/></Relationships>',
    "xl/worksheets/sheet1.xml": sheetXml(inputRows, firstDataRow),
    "xl/worksheets/sheet2.xml": sheetXml(categoryRows),
    "xl/worksheets/sheet3.xml": sheetXml(guideRows),
  };
  return zipFiles(files);
}

export function downloadProductImportTemplate(categories: TemplateCategory[]) {
  const blob = new Blob([buildProductImportTemplate(categories)], { type: PRODUCT_IMPORT_MIME });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "dopmart-product-import-template.xlsx";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
