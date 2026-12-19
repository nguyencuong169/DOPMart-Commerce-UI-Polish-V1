import { expect, it } from "vitest";
import { buildProductImportTemplate } from "../src/utils/productImportTemplate";

it("produces a complete XLSX ZIP directory and omits managed combo categories", () => {
  const bytes = buildProductImportTemplate([
    { id: "drinks", name: "Đồ uống" }, { id: "combo", name: "Combo dành riêng" },
  ]);
  const zip = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = bytes.length - 22;
  expect(zip.getUint32(end, true)).toBe(0x06054b50);
  let offset = zip.getUint32(end + 16, true);
  const count = zip.getUint16(end + 10, true);
  expect(count).toBe(7);
  const content = new TextDecoder().decode(bytes);
  expect(content).toContain("Đồ uống");
  expect(content).not.toContain("Combo dành riêng");
  for (let index = 0; index < count; index++) {
    expect(zip.getUint32(offset, true)).toBe(0x02014b50);
    const local = zip.getUint32(offset + 42, true);
    expect(zip.getUint32(local, true)).toBe(0x04034b50);
    offset += 46 + zip.getUint16(offset + 28, true) + zip.getUint16(offset + 30, true) + zip.getUint16(offset + 32, true);
  }
  expect(offset).toBe(end);
});
