import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const schemaUrl = new URL("../prisma/schema.prisma", import.meta.url);
const ddlUrl = new URL("../prisma/ddl.sql", import.meta.url);
const controllerUrl = new URL("../src/commerce.controller.ts", import.meta.url);

test("Promotion.quantityLimit is represented in Prisma schema and the database baseline", async () => {
  const [schema, ddl, controller] = await Promise.all([
    readFile(schemaUrl, "utf8"),
    readFile(ddlUrl, "utf8"),
    readFile(controllerUrl, "utf8"),
  ]);
  const promotionModel = schema.match(/model Promotion\s*\{([\s\S]*?)\n\}/)?.[1] ?? "";
  assert.match(promotionModel, /quantityLimit\s+Int\s+@default\(0\)/);
  const promotionTable = ddl.match(/CREATE TABLE "Promotion"\s*\(([\s\S]*?)\n\);/)?.[1] ?? "";
  assert.match(promotionTable, /"quantityLimit"\s+INTEGER\s+NOT NULL\s+DEFAULT\s+0\s+CONSTRAINT\s+"Promotion_quantityLimit_nonnegative"\s+CHECK\s*\("quantityLimit"\s*>=\s*0\)/i);
  assert.match(controller, /async function ensurePromotionQuota/);
  const catalog = await readFile(new URL("../src/voucher-catalog.ts", import.meta.url), "utf8");
  assert.match(catalog, /effectivePromotionUsage = \{status:\{not:"cancelled"\},discount:\{gt:0\}/);
  assert.match(controller, /db\.order\.count\([\s\S]*promotionCode:[^}]+\.\.\.effectivePromotionUsage/);
  assert.match(controller, /await ensurePromotionQuota\(db,promotion\);\s*return totals;/,
    "the shared checkout quote helper must enforce quota before returning a valid quote");
  assert.match(controller, /checkoutTotals\(db,dopSubtotal,voucherEligibleSubtotal,promotion,customerId,voucherAt\)/);
  assert.match(catalog, /sellerKey:"DOP",status:\{not:"cancelled"\},discount:\{gt:0\}/);
  assert.equal((controller.match(/await checkoutBySeller\((?:this\.db|tx),\s*plan,\s*b,\s*customerId(?:,\s*b\?\.autoVoucher\s*===\s*true)?\)/g) ?? []).length, 4,
    "regular and group quote/checkout must all enforce the quota via the shared helper");
});
