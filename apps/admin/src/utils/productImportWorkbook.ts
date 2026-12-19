import { unzipSync } from "fflate";
import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex } from "@noble/hashes/utils";

export const workbookFingerprint = (bytes: ArrayBuffer) => bytesToHex(sha256(new Uint8Array(bytes)));

import { PRODUCT_IMPORT_MAX_BYTES, PRODUCT_IMPORT_MAX_ROWS, PRODUCT_IMPORT_SHEET } from "./productImportFormat";
const MAX_PART_BYTES = 8 * 1024 * 1024;
const MAX_COLUMNS = 64;
const workbookPart = "xl/workbook.xml";
const relationshipsPart = "xl/_rels/workbook.xml.rels";

type ProductImportRecord = { row: number; cells: string[]; issues: string[] };

const children = (node: Element, localName: string) =>
  Array.from(node.children).filter(child => child.localName === localName);
const first = (node: Element, localName: string) => children(node, localName)[0];
const xmlDecoder = new TextDecoder("utf-8", { fatal: true });
const invalid = () => new Error("Không đọc được tệp Excel. Hãy mở lại bằng Excel và lưu dưới dạng .xlsx.");

function readParts(bytes: Uint8Array, names: string[]) {
  const wanted = new Set(names);
  let entries = 0;
  const parts = unzipSync(bytes, { filter(part) {
    if (++entries > 1024) throw invalid();
    if (!wanted.has(part.name)) return false;
    wanted.delete(part.name);
    if (part.originalSize > MAX_PART_BYTES || part.size > bytes.length ||
        (part.compression === 0 && part.size !== part.originalSize)) throw invalid();
    return true;
  } });
  return (name: string, rootName: string) => {
    const data = parts[name];
    if (!data) throw invalid();
    const xml = xmlDecoder.decode(data);
    if (/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(xml)) throw invalid();
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    if (doc.documentElement.localName !== rootName || doc.getElementsByTagName("parsererror").length)
      throw invalid();
    return doc.documentElement;
  };
}

function relationshipsFor(rels: Element, kind: string) {
  return children(rels, "Relationship").filter(rel => rel.getAttribute("Type")?.split("/").pop() === kind);
}

function partPath(rel: Element) {
  const target = rel.getAttribute("Target") ?? "";
  if (rel.getAttribute("TargetMode") === "External" || !target || /[\\:%?#]/.test(target))
    throw invalid();
  const path = target.startsWith("/") ? target.slice(1) : "xl/" + target;
  if (!path.startsWith("xl/") || !path.endsWith(".xml") || path.split("/").some(segment => !segment || segment === "." || segment === ".."))
    throw invalid();
  return path;
}

// Read only actual text runs, not phonetic annotations. Excel may encode control
// characters as _xHHHH_; a single pass also honors escaped literal sequences.
function cellText(element: Element) {
  return Array.from(element.children).flatMap(child =>
    child.localName === "t" ? [child] : child.localName === "r" ? children(child, "t") : [],
  ).map(node => node.textContent ?? "").join("")
    .replace(/_x([0-9a-f]{4})_/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\r\n?/g, "\n");
}

function cellColumn(reference: string, row: number) {
  const match = /^([A-Z]{1,3})([1-9][0-9]*)$/.exec(reference);
  if (!match || Number(match[2]) !== row) throw invalid();
  return Array.from(match[1]!).reduce((column, letter) => column * 26 + letter.charCodeAt(0) - 64, 0);
}

/** Read the product sheet of ordinary, unencrypted .xlsx files. No formulas are evaluated. */
export function parseProductImportWorkbook(input: ArrayBuffer | Uint8Array): ProductImportRecord[] {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.length > PRODUCT_IMPORT_MAX_BYTES)
    throw new Error("Tệp Excel vượt quá 5 MB. Hãy chia thành nhiều tệp nhỏ hơn.");
  if (bytes.length < 22 || bytes[0] !== 0x50 || bytes[1] !== 0x4b || bytes[2] !== 3 || bytes[3] !== 4)
    throw invalid();

  try {
    const openMeta = readParts(bytes, [workbookPart, relationshipsPart]);
    const sheets = first(openMeta(workbookPart, "workbook"), "sheets");
    if (!sheets) throw invalid();
    const rels = openMeta(relationshipsPart, "Relationships");
    const sheetRels = relationshipsFor(rels, "worksheet");
    const choices = children(sheets, "sheet").filter(s => !["hidden", "veryHidden"].includes(s.getAttribute("state") ?? "")).flatMap(sheet => {
      const id = Array.from(sheet.attributes).find(a => a.localName === "id" && a.namespaceURI?.endsWith("/relationships"))?.value;
      const relation = id && sheetRels.find(rel => rel.getAttribute("Id") === id);
      return relation ? [{ title: sheet.getAttribute("name") ?? "", relation }] : [];
    });
    const selected = choices.find(s => s.title === PRODUCT_IMPORT_SHEET)
      ?? choices.find(s => !["Danh muc", "Huong dan"].includes(s.title));
    if (!selected) throw new Error("Không tìm thấy sheet nhập sản phẩm trong tệp Excel.");
    const sheetPart = partPath(selected.relation);
    const stringsRel = relationshipsFor(rels, "sharedStrings")[0];
    const stringsPart = stringsRel ? partPath(stringsRel) : undefined;
    const openData = readParts(bytes, stringsPart ? [sheetPart, stringsPart] : [sheetPart]);
    const sheetData = first(openData(sheetPart, "worksheet"), "sheetData");
    if (!sheetData) return [];
    const strings = stringsPart ? children(openData(stringsPart, "sst"), "si").map(cellText) : [];

    let previousRow = 0;
    const records: ProductImportRecord[] = [];
    for (const node of children(sheetData, "row")) {
      const row = Number(node.getAttribute("r") ?? previousRow + 1);
      if (!Number.isSafeInteger(row) || row <= previousRow || row > 1048576) throw invalid();
      previousRow = row;
      const cells: string[] = [];
      const issues: string[] = [];
      let previousColumn = 0;
      for (const cell of children(node, "c")) {
        const ref = cell.getAttribute("r");
        const column = ref ? cellColumn(ref, row) : previousColumn + 1;
        if (column <= previousColumn) throw invalid();
        previousColumn = column;
        const type = cell.getAttribute("t") ?? "n";
        const raw = first(cell, "v")?.textContent ?? "";
        const inline = first(cell, "is");
        const formula = first(cell, "f");
        if (!raw && !inline && !formula) continue; // blank / formatting-only cell
        if (column > MAX_COLUMNS) {
          if (!issues.includes("Chỉ hỗ trợ dữ liệu trong 64 cột đầu tiên."))
            issues.push("Chỉ hỗ trợ dữ liệu trong 64 cột đầu tiên.");
          continue;
        }
        let value = "";
        if (formula) {
          issues.push(`Ô ${ref ?? "ở cột " + column} chứa công thức. Hãy dán giá trị trước khi nhập.`);
        } else if (type === "s") {
          const index = Number(raw);
          if (!/^\d+$/.test(raw) || !Number.isSafeInteger(index) || strings[index] === undefined) throw invalid();
          value = strings[index];
        } else if (type === "inlineStr" && inline) {
          value = cellText(inline);
        } else if (type === "n" || type === "str") {
          value = raw;
        } else {
          issues.push(`Ô ${ref ?? "ở cột " + column} không phải ô văn bản hoặc ô số hợp lệ.`);
        }
        cells[column - 1] = value.trim();
      }
      if (cells.some(Boolean) || issues.length) {
        records.push({ row, cells, issues });
        if (records.length > PRODUCT_IMPORT_MAX_ROWS + 2) throw new Error("Mỗi tệp chỉ được nhập tối đa 500 dòng sản phẩm.");
      }
    }
    return records;
  } catch (error) {
    if (error instanceof Error && /^(Không đọc được tệp Excel|Không tìm thấy sheet|Mỗi tệp)/.test(error.message)) throw error;
    throw invalid();
  }
}
