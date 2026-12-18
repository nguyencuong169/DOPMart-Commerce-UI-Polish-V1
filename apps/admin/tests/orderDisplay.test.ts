import { expect, it } from "vitest";
import { orderChannel, orderDateTime, orderTime, receiptUnit } from "../src/utils/orderDisplay";

it("renders missing sales provenance explicitly instead of guessing POS", () => {
  expect(orderChannel("DOP App")).toBe("DOP App");
  expect(orderChannel("POS Quầy")).toBe("POS Quầy");
  expect(orderChannel(null)).toBe("Chưa xác định");
});

it("shows the actual creation time in Vietnam, crossing midnight", () => {
  expect(orderTime("2026-12-16T17:04:00.000Z")).toBe("00:04");
  expect(orderTime("invalid")).toBe("Chưa xác định");
  expect(orderDateTime("2026-12-16T17:04:00.000Z")).toBe("17/12/2026 · 00:04");
  expect(orderDateTime("invalid")).toBe("Chưa xác định");
});

it("uses the historical selling unit and adds pack size only when the name omits it", () => {
  expect(receiptUnit({ quantity: 1, unitName: "Lốc 4 hộp", unitMultiplier: 4 })).toBe("1 × Lốc 4 hộp");
  expect(receiptUnit({ quantity: 2, unitName: "Lốc 110ml", unitMultiplier: 4 })).toBe("2 × Lốc 110ml (4 đơn vị lẻ mỗi đơn vị bán)");
  expect(receiptUnit({ quantity: 1, unitName: "Hũ 55.1g", unitMultiplier: 1 })).toBe("1 × Hũ 55.1g");
  expect(receiptUnit({ quantity: 1 })).toBe("× 1");
});
