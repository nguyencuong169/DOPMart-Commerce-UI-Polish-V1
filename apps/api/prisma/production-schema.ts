import type { Client } from 'pg';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// PostgreSQL 16/17 catalog after ddl.sql with search_path=pg_catalog, verified by the
// isolated integration test. Match definitions, not just names (IF NOT EXISTS).
const expected: Record<string, string> = JSON.parse(
  readFileSync(join(__dirname, 'production-schema.json'), 'utf8'),
);
const legacyChecks: Record<string, string> = {
  'PrepaidEntry.constraint.PrepaidEntry_kind_amount':
    'CHECK ((((kind = \'ISSUE\'::text) AND ("orderId" IS NULL) AND (amount > 0)) OR ((kind = \'DEBIT\'::text) AND ("orderId" IS NOT NULL) AND (amount < 0)) OR ((kind = \'REFUND\'::text) AND ("orderId" IS NOT NULL) AND (amount > 0))))',
  'PrepaidPurchase.constraint.PrepaidPurchase_confirmation':
    'CHECK ((((status = \'PENDING\'::text) AND ("paymentReference" IS NULL) AND ("confirmedAt" IS NULL) AND ("confirmedByStaffId" IS NULL)) OR ((status = \'CONFIRMED\'::text) AND ("paymentReference" IS NOT NULL) AND ("confirmedAt" IS NOT NULL) AND ("confirmedByStaffId" IS NOT NULL))))',
};
const catalog = `WITH t AS (
 SELECT oid, relname::text AS tab FROM pg_class
 WHERE relnamespace='public'::regnamespace AND relkind IN ('r','p')
), objects AS (
 SELECT tab, 'table' AS kind, tab AS obj, c.relkind::text||':'||c.relrowsecurity::text AS def
 FROM t JOIN pg_class c USING(oid)
 UNION ALL
 SELECT tab,'column',a.attname::text,
 format_type(a.atttypid,a.atttypmod)||CASE WHEN a.attnotnull THEN ' NOT NULL' ELSE '' END||
 coalesce(' DEFAULT '||pg_get_expr(d.adbin,d.adrelid),'')||a.attidentity::text||a.attgenerated::text
 FROM t JOIN pg_attribute a ON a.attrelid=t.oid
 LEFT JOIN pg_attrdef d ON (d.adrelid,d.adnum)=(a.attrelid,a.attnum)
 WHERE a.attnum>0 AND NOT a.attisdropped
 UNION ALL
 SELECT tab,'constraint',k.conname::text,pg_get_constraintdef(k.oid)||CASE WHEN k.convalidated THEN '' ELSE ' UNVALIDATED' END
 FROM t JOIN pg_constraint k ON k.conrelid=t.oid WHERE k.contype IN ('c','p','u','f','x')
 UNION ALL
 SELECT tab,'index',c.relname::text,pg_get_indexdef(c.oid)||CASE WHEN i.indisvalid AND i.indisready AND i.indislive THEN '' ELSE ' INVALID' END
 FROM t JOIN pg_index i ON i.indrelid=t.oid JOIN pg_class c ON c.oid=i.indexrelid
 UNION ALL
 SELECT tab,'trigger',g.tgname::text,g.tgenabled::text
 FROM t JOIN pg_trigger g ON g.tgrelid=t.oid WHERE NOT g.tgisinternal OR g.tgenabled<>'O'
)
SELECT tab,kind,obj,def FROM objects`;

const lifecycle = [
  'PrepaidPurchase.column.recipientId',
  'PrepaidPurchase.column.expiresAt',
  'PrepaidCard.column.linkIssuedAt',
  'PrepaidCard.column.revision',
  'PrepaidCard.column.suspended',
  'PrepaidCard.column.reversed',
];
const bounds = [
  'ProductUnit.constraint.ProductUnit_price_nonnegative',
  'ProductUnit.constraint.ProductUnit_multiplier_positive',
];
const allocation = 'GroupOrder.column.memberAllocationSnapshot';
const dailyVoucherObjects=[
  'Promotion.column.dailyAccountGroup','Promotion.constraint.Promotion_daily_account_group_check',
  'Order.column.promotionDailyAccountGroup','Order.index.Order_daily_account_usage_idx',
];
const voucherAccountObjects=['Promotion.column.accountLimit','Promotion.constraint.Promotion_accountLimit_nonnegative',
  'PartnerVoucher.column.accountLimit','PartnerVoucher.constraint.PartnerVoucher_accountLimit_nonnegative'];
const giftScope='PrepaidCard.column.fullPriceOnly';
const giftConceptObjects=['StorefrontSettings.column.giftConcept','StorefrontSettings.constraint.StorefrontSettings_gift_concept'];
const isStorefrontSettings=(k:string)=>k.startsWith('StorefrontSettings.');
const isCartRebuy=(k:string)=>k.startsWith('CartRebuy.');
const authTables=['CustomerPasskey','CustomerAuthChallenge'];
const isCustomerAuth=(k:string)=>authTables.some(t=>k.startsWith(t+'.'));
const isPartnerWallet=(k:string)=>k.startsWith('SavedPartnerVoucher.');
const isCostAdjustment = (k: string) => k.startsWith('OrderCostAdjustment.');
const isCard = (k: string) =>
  k.startsWith('Prepaid') ||
  k === 'Order.column.prepaidAmount' ||
  k === 'Order.constraint.Order_prepaidAmount_bounds';

export type Shape = {
  cards: 'absent' | 'legacy' | 'current';
  costAdjustments: 'absent' | 'current';
  tables: string[];
  missing: string[];
};

export async function inspectSchema(db: Client, indexSql: string): Promise<Shape> {
  const { rows } = await db.query(catalog);
  const actual = new Map<string, string>(rows.map((r) => [r.tab + '.' + r.kind + '.' + r.obj, r.def]));
  const keys = Object.keys(expected);
  const indexes = [...indexSql.matchAll(/CREATE INDEX IF NOT EXISTS "(\w+)" ON "(\w+)"/g)].map(
    ([, index, table]) => table + '.index.' + index,
  );
  if (new Set(indexes).size !== 15 || indexes.some((k) => !expected[k]))
    throw new Error('Danh sách index không khớp hợp đồng schema.');
  const absent = ![...actual.keys()].some(isCard);
  const legacy =
    lifecycle.every((k) => !actual.has(k)) && Object.entries(legacyChecks).every(([k, v]) => actual.get(k) === v);
  // A relation of the same name with an incomplete schema is not an absent
  // feature: never try to repair it with IF NOT EXISTS or discard audit rows.
  const costAbsent = ![...actual.keys()].some(isCostAdjustment);
  if (costAbsent && (await db.query(`SELECT to_regclass('public."OrderCostAdjustment"') IS NOT NULL AS occupied`)).rows[0].occupied)
    throw new Error('OrderCostAdjustment không phải bảng đúng cấu trúc; dừng đồng bộ.');
  const walletAbsent=![...actual.keys()].some(isPartnerWallet);
  if(walletAbsent&&(await db.query(`SELECT to_regclass('public."SavedPartnerVoucher"') IS NOT NULL AS occupied`)).rows[0].occupied)
    throw new Error('SavedPartnerVoucher không phải bảng đúng cấu trúc; dừng đồng bộ.');
  const settingsAbsent=![...actual.keys()].some(isStorefrontSettings);
  if(settingsAbsent&&(await db.query(`SELECT to_regclass('public."StorefrontSettings"') IS NOT NULL AS occupied`)).rows[0].occupied)
    throw new Error('StorefrontSettings không phải bảng đúng cấu trúc; dừng đồng bộ.');
  const rebuyAbsent=![...actual.keys()].some(isCartRebuy);
  if(rebuyAbsent&&(await db.query(`SELECT to_regclass('public."CartRebuy"') IS NOT NULL AS occupied`)).rows[0].occupied)
    throw new Error('CartRebuy không phải bảng đúng cấu trúc; dừng đồng bộ.');
  const customerAuthAbsent=![...actual.keys()].some(isCustomerAuth);
  if(customerAuthAbsent){
    for(const table of authTables){
      if((await db.query('SELECT to_regclass($1) IS NOT NULL AS occupied',['public."'+table+'"'])).rows[0].occupied)
        throw new Error(table+' không phải bảng đúng cấu trúc; dừng đồng bộ.');
    }
  }
  const allowed = new Set([...bounds, allocation, ...indexes]);
  if(customerAuthAbsent)keys.filter(isCustomerAuth).forEach(k=>allowed.add(k));
  if(settingsAbsent)keys.filter(isStorefrontSettings).forEach(k=>allowed.add(k));
  if(giftConceptObjects.every(k=>!actual.has(k)))giftConceptObjects.forEach(k=>allowed.add(k));
  if(rebuyAbsent)keys.filter(isCartRebuy).forEach(k=>allowed.add(k));
  if(walletAbsent)keys.filter(isPartnerWallet).forEach(k=>allowed.add(k));
  if (dailyVoucherObjects.every(k=>!actual.has(k))) dailyVoucherObjects.forEach(k=>allowed.add(k));
  if(voucherAccountObjects.every(k=>!actual.has(k)))voucherAccountObjects.forEach(k=>allowed.add(k));
  if(!actual.has(giftScope))allowed.add(giftScope);
  if (costAbsent) keys.filter(isCostAdjustment).forEach((k) => allowed.add(k));
  if (absent) keys.filter(isCard).forEach((k) => allowed.add(k));
  if (legacy) lifecycle.forEach((k) => allowed.add(k));
  const missing = keys.filter((k) => !actual.has(k));
  const drift = [
    ...missing.filter((k) => !allowed.has(k)),
    ...[...actual].filter(([k, v]) => expected[k] !== v && !(legacy && legacyChecks[k] === v)).map(([k]) => k),
  ];
  if (drift.length) throw new Error('Schema không hỗ trợ hoặc nâng cấp dở: ' + drift.slice(0, 12).join(', '));
  const tables = keys.filter((k) => k.includes('.table.') && actual.has(k)).map((k) => k.split('.')[0]);
  if (tables.length !== (absent ? 45 : 49) - (customerAuthAbsent ? 2 : 0) - (costAbsent ? 1 : 0) - (walletAbsent ? 1 : 0) - (rebuyAbsent ? 1 : 0) - (settingsAbsent ? 1 : 0)) throw new Error('Sai số bảng trong hợp đồng schema.');
  return { cards: absent ? 'absent' : legacy ? 'legacy' : 'current',
    costAdjustments: costAbsent ? 'absent' : 'current', tables, missing };
}

// Only definitions from the pinned contract are executable, never live metadata.
export async function migrate(db: Client, shape: Shape, cardSql: string, costAdjustmentSql: string,partnerWalletSql:string,cartRebuySql:string,customerAuthSql:string,storefrontSettingsSql:string) {
  if(shape.missing.includes('StorefrontSettings.table.StorefrontSettings')){
    await db.query(storefrontSettingsSql);
    await db.query(`INSERT INTO public."StorefrontSettings" ("id") VALUES (1) ON CONFLICT ("id") DO NOTHING`);
  }
  else if(shape.missing.includes(giftConceptObjects[0])){
    await db.query(`ALTER TABLE public."StorefrontSettings" ADD COLUMN "giftConcept" ${expected[giftConceptObjects[0]]};
      ALTER TABLE public."StorefrontSettings" ADD CONSTRAINT "StorefrontSettings_gift_concept" ${expected[giftConceptObjects[1]]}`);
  }
  if(shape.missing.includes('CustomerPasskey.table.CustomerPasskey'))await db.query(customerAuthSql);
  if(shape.missing.includes('CartRebuy.table.CartRebuy'))await db.query(cartRebuySql);
  if (shape.costAdjustments === 'absent') await db.query(costAdjustmentSql);
  if(shape.missing.includes('SavedPartnerVoucher.table.SavedPartnerVoucher'))await db.query(partnerWalletSql);
  // Preserve terms of old codes (0 = reusable); new codes default to one use.
  for(const table of ['Promotion','PartnerVoucher']){
    if(!shape.missing.includes(table+'.column.accountLimit'))continue;
    await db.query(`ALTER TABLE public."${table}" ADD COLUMN "accountLimit" INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE public."${table}" ALTER COLUMN "accountLimit" SET DEFAULT 1;
      ALTER TABLE public."${table}" ADD CONSTRAINT "${table}_accountLimit_nonnegative" CHECK ("accountLimit" >= 0)`);
  }
  // Already issued Gift cards retain their original terms.
  if(shape.cards!=='absent'&&shape.missing.includes(giftScope))
    await db.query('ALTER TABLE public."PrepaidCard" ADD COLUMN "fullPriceOnly" BOOLEAN NOT NULL DEFAULT FALSE');
  // A wholly absent daily voucher policy is the only supported legacy state.
  // Existing order/promotion history receives nullable snapshots, never guessed retroactively.
  for (const key of dailyVoucherObjects) {
    if (!shape.missing.includes(key)) continue;
    const [table,kind,name]=key.split('.');
    if(kind==='column')await db.query(`ALTER TABLE public."${table}" ADD COLUMN "${name}" ${expected[key]}`);
    else if(kind==='constraint')await db.query(`ALTER TABLE public."${table}" ADD CONSTRAINT "${name}" ${expected[key]}`);
    else await db.query(expected[key]);
  }
  for (const key of bounds) {
    if (shape.missing.includes(key))
      await db.query(`ALTER TABLE public."ProductUnit" ADD CONSTRAINT "${key.split('.')[2]}" ${expected[key]}`);
  }
  if (shape.cards === 'absent') {
    await db.query(cardSql);
  } else if (shape.cards === 'legacy') {
    for (const key of lifecycle) {
      const [table, , column] = key.split('.');
      await db.query(`ALTER TABLE public."${table}" ADD COLUMN "${column}" ${expected[key]}`);
    }
    await db.query(`UPDATE public."PrepaidCard" SET "linkIssuedAt" = CURRENT_TIMESTAMP AT TIME ZONE 'UTC'
      WHERE "ownerCustomerId" IS NULL`);
    await db.query(`UPDATE public."PrepaidPurchase" SET "expiresAt" = (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') + interval '24 hours'
      WHERE status='PENDING'`);
    for (const key of Object.keys(legacyChecks)) {
      const [table, , name] = key.split('.');
      await db.query(
        `ALTER TABLE public."${table}" DROP CONSTRAINT "${name}", ADD CONSTRAINT "${name}" ${expected[key]}`,
      );
    }
  }
}

export async function verifyLifecycle(db: Client) {
  const {
    rows: [{ bad }],
  } = await db.query(`SELECT
    EXISTS (SELECT FROM public."PrepaidPurchase" WHERE "recipientId" IS NOT NULL OR
      "expiresAt" IS DISTINCT FROM CASE WHEN status='PENDING'
        THEN ((CURRENT_TIMESTAMP AT TIME ZONE 'UTC') + interval '24 hours')::timestamp(3) END)
    OR EXISTS (SELECT FROM public."PrepaidCard" WHERE suspended OR reversed OR revision<>0 OR
      "linkIssuedAt" IS DISTINCT FROM CASE WHEN "ownerCustomerId" IS NULL
        THEN (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::timestamp(3) END) AS bad`);
  if (bad) throw new Error('Sai giá trị khởi tạo vòng đời thẻ.');
}
