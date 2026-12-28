// Opening campaign fixtures for disposable/local databases only.
// The production manifest remains inactive; this helper never accepts a remote target.
import type { Client } from 'pg';

export const openingCampaign = {
  start: '2026-12-27T17:00:00', // 28/12 00:00 Vietnam; UTC timestamp
  end: '2026-12-30T17:00:00', // 31/12 00:00 Vietnam, exclusive
  dailyQuota: 10,
} as const;
const {start,end}=openingCampaign;

function section(sql: string, first: string, last: string) {
  const a = sql.indexOf(first), b = sql.indexOf(last, a + first.length);
  if (a < 0 || b < 0 || sql.indexOf(first, a + first.length) !== -1)
    throw new Error('Thiếu khối seed khai trương chuẩn.');
  return sql.slice(sql.indexOf("\n",a)+1,b);
}

export async function syncDemoOpeningOffers(db: Client, name: string, ddl: string, productionDml: string, fresh = false) {
  const {rows:[target]}=await db.query(`SELECT current_database() AS name,
    inet_server_addr() IN ('127.0.0.1'::inet,'::1'::inet) AS local,
    pg_get_userbyid(datdba)=current_user AS owner FROM pg_database WHERE datname=current_database()`);
  if (!target.local || !target.owner || target.name!==name ||
      !(name==='dopmart-local'||/^dopmart_(?:test|demo|qa)(?:_[a-z0-9]+)*$/.test(name)))
    throw new Error('Sai database local/test; không thay đổi dữ liệu.');
  // Apply the two additive fields from the canonical DDL on existing local schemas.
  // Never reset, seed orders or overwrite inventory in sync-only mode.
  if (!fresh) {
    await db.query('ALTER TABLE "Promotion" ADD COLUMN IF NOT EXISTS "dailyAccountGroup" TEXT; ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "promotionDailyAccountGroup" TEXT');
    const constraint = ddl.match(/CONSTRAINT "Promotion_daily_account_group_check" CHECK \([\s\S]*?\n\);/)?.[0].slice(0,-3);
    const index = ddl.match(/CREATE INDEX "Order_daily_account_usage_idx"[^;]+;/)?.[0];
    if (!constraint || !index) throw new Error('Thiếu chính sách voucher trong DDL.');
    const {rows:[state]}=await db.query(`SELECT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='"Promotion"'::regclass AND conname='Promotion_daily_account_group_check') AS has_constraint`);
    if (!state.has_constraint) await db.query('ALTER TABLE "Promotion" ADD '+constraint);
    await db.query(index.replace('CREATE INDEX ', 'CREATE INDEX IF NOT EXISTS '));
  }
  // Fresh demo only: reuse the exact pilot catalog and receipt (missing SKU rows
  // only, existing demo products and existing inventory remain unchanged).
  if (fresh) await db.query(section(productionDml,'-- 4. Active Production Products','-- BEGIN OPENING_OFFERS_PRODUCTION_DML'));
  const offerSql=section(productionDml,'-- BEGIN OPENING_OFFERS_PRODUCTION_DML','-- END OPENING_OFFERS_PRODUCTION_DML');
  const raw=offerSql.split('$opening_offers$')[1];
  if (!raw) throw new Error('Thiếu manifest khai trương.');
  const manifest=JSON.parse(raw) as {combos:{id:string;code:string}[];promotions:{id:string;code:string}[]};
  await db.query(offerSql);
  const promoIds=manifest.promotions.map(p=>p.id), comboIds=manifest.combos.map(c=>c.id);
  // Only known opening offers; deliberate expired/paused demo fixtures remain intact.
  const {rows:promotions}=await db.query(`UPDATE "Promotion" SET active=true,
    "startsAt"=$1::timestamp,"endsAt"=$2::timestamp,
    "quantityLimit"=CASE WHEN "dailyAccountGroup" IS NOT NULL AND "quantityLimit"=0 THEN $4::int ELSE "quantityLimit" END
    WHERE id=ANY($3::text[]) AND kind IN ('fixed','percent')
    RETURNING code,value,minimum,"quantityLimit",active,"startsAt","endsAt"`,[start,end,promoIds,openingCampaign.dailyQuota]);
  const {rows:combos}=await db.query(`UPDATE "Combo" AS c SET status='active',"isActive"=true,
    "startDate"=$1::timestamp,"endDate"=$2::timestamp
    WHERE c.id=ANY($3::text[]) AND (c."quantityLimit"=0 OR c."quantitySold"<c."quantityLimit")
      AND (SELECT count(*) FROM "ComboItem" WHERE "comboId"=c.id)>=2
      AND NOT EXISTS (
        SELECT 1 FROM "ComboItem" i JOIN "Product" p ON p.id=i."productId"
        LEFT JOIN "Inventory" inv ON inv."productId"=p.id
        WHERE i."comboId"=c.id AND (NOT p.active OR p."partnerStoreId" IS NOT NULL
          OR NOT EXISTS (SELECT 1 FROM "ProductUnit" u WHERE u."productId"=p.id AND u."isDefault" AND u.multiplier=1)
          OR coalesce(inv.quantity-inv."reservedQuantity",0)<i.qty))
    RETURNING code,"comboPrice","quantityLimit",status`,[start,end,comboIds]);
  return {promotions,combos,missingCombos:manifest.combos.filter(c=>!combos.some(r=>r.code===c.code)).map(c=>c.code),
    missingPromotions:manifest.promotions.filter(p=>!promotions.some(r=>r.code===p.code)).map(p=>p.code)};
}
