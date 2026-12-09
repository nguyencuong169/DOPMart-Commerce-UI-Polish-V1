import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const schemaUrl = new URL("../prisma/schema.prisma", import.meta.url);
const migrationUrl = new URL("../prisma/migrations/20261208153000_voucher_quantity_limit/migration.sql", import.meta.url);
const controllerUrl = new URL("../src/commerce.controller.ts", import.meta.url);

test("Promotion.quantityLimit is represented in Prisma schema and its committed migration", async () => {
  const [schema, migration, controller] = await Promise.all([
    readFile(schemaUrl, "utf8"),
    readFile(migrationUrl, "utf8"),
    readFile(controllerUrl, "utf8"),
  ]);
  const promotionModel = schema.match(/model Promotion\s*\{([\s\S]*?)\n\}/)?.[1] ?? "";
  assert.match(promotionModel, /quantityLimit\s+Int\s+@default\(0\)/);
  assert.match(migration, /ALTER TABLE\s+"Promotion"\s+ADD COLUMN\s+"quantityLimit"\s+INTEGER\s+NOT NULL\s+DEFAULT\s+0/i);
  assert.match(migration, /Promotion_quantityLimit_nonnegative/);
  assert.match(migration, /quantityLimit"\s*>=\s*0/);
  assert.match(controller, /async function ensurePromotionQuota/);
  assert.match(controller, /db\.order\.count\([\s\S]*promotionCode:[^}]+status:\s*\{\s*not:\s*"cancelled"/);
  assert.equal((controller.match(/await ensurePromotionQuota\(/g) ?? []).length, 4, "regular and group quote/checkout must all enforce the quota");
});
