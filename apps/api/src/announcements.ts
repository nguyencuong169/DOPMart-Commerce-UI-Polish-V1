import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { publishCustomerInbox, publishCustomerCommerce } from './notification-events';
import type { PrismaService } from './prisma.service';

type Topic = 'news' | 'promotions';
const campaignFields = {
  id: true, kind: true, title: true, body: true, revision: true, createdAt: true,
  updatedAt: true, publishedAt: true, recipientCount: true,
} as const;
const preferences = { news: true, promotions: true } as const;
const defaultPreferences = { news: false, promotions: false } as const;

function payload(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new BadRequestException('Dữ liệu không hợp lệ.');
  return input as Record<string, unknown>;
}

function text(input: unknown, max: number, name: string) {
  if (typeof input !== 'string' || !input.trim() || input.trim().length > max)
    throw new BadRequestException(name + ' phải từ 1 đến ' + max + ' ký tự.');
  return input.trim();
}

function version(raw: unknown) {
  if (typeof raw !== 'number' || !Number.isSafeInteger(raw) || raw < 1 || raw >= 2_147_483_647)
    throw new BadRequestException('Phiên bản bản nháp không hợp lệ.');
  return raw;
}

function topic(raw: unknown): Topic {
  if (raw === 'news' || raw === 'promotions') return raw;
  throw new BadRequestException('Hãy chọn Tin DOP Mart hoặc Khuyến mãi.');
}

function draft(input: Record<string, unknown>) {
  return { kind: topic(input.kind), title: text(input.title, 100, 'Tiêu đề'), body: text(input.body, 500, 'Nội dung') };
}

const missing = () => new NotFoundException('Không tìm thấy bản tin.');
const draftChanged = () => new ConflictException({
  code: 'CAMPAIGN_CHANGED', message: 'Bản tin đã thay đổi. Hãy tải lại, xem lại người nhận và xác nhận lại.',
});

export async function notificationPreferences(db: PrismaService, customerId: string) {
  return await db.customerNotificationPreference.findUnique({ where: { customerId }, select: preferences }) ?? defaultPreferences;
}

export async function saveNotificationPreferences(db: PrismaService, customerId: string, raw: unknown) {
  const input = payload(raw);
  const keys = Object.keys(input);
  if (!keys.length || keys.some(k => (k !== 'news' && k !== 'promotions') || typeof input[k] !== 'boolean'))
    throw new BadRequestException('Chỉ chấp nhận lựa chọn bật/tắt cho Tin DOP Mart hoặc Khuyến mãi.');
  const news = input.news as boolean | undefined;
  const promotions = input.promotions as boolean | undefined;
  // Independent patches from two devices must not reset the other topic.
  // A native UPSERT covers simultaneous first-time opt-ins as well.
  return db.$transaction(async tx=>{
    const [result] = await tx.$queryRaw<{ news: boolean; promotions: boolean }[]>`
    INSERT INTO "CustomerNotificationPreference" ("customerId", "news", "promotions", "updatedAt")
    VALUES (${customerId}, COALESCE(${news ?? null}::boolean, false), COALESCE(${promotions ?? null}::boolean, false), CURRENT_TIMESTAMP)
    ON CONFLICT ("customerId") DO UPDATE SET
      "news" = COALESCE(${news ?? null}::boolean, "CustomerNotificationPreference"."news"),
      "promotions" = COALESCE(${promotions ?? null}::boolean, "CustomerNotificationPreference"."promotions"),
      "updatedAt" = CURRENT_TIMESTAMP
    RETURNING "news", "promotions"
  `;
    await publishCustomerCommerce(tx,customerId,"preferences");
    return result;
  });
}

export function listAnnouncementCampaigns(db: PrismaService) {
  return db.announcementCampaign.findMany({
    orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }], take: 50, select: campaignFields,
  });
}

const WORKLIST_PAGE_SIZE = 20;
const combiningMarks = Array.from({ length: 0x70 }, (_, i) => String.fromCharCode(0x300 + i)).join('');

export async function getAnnouncementCampaign(db: PrismaService, id: string) {
  const campaign = await db.announcementCampaign.findUnique({ where: { id }, select: campaignFields });
  if (!campaign) throw missing();
  return campaign;
}

export async function loadAnnouncementWorklist(db: PrismaService, query: Record<string, unknown>) {
  const { q = '', page = '1' } = query;
  if (typeof q !== 'string' || q.length > 200 || q.includes('\0') ||
      typeof page !== 'string' || !/^\d{1,7}$/.test(page) || Number(page) < 1) {
    throw new BadRequestException('Tham số danh sách bản tin không hợp lệ.');
  }
  const keyword = q.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('vi').replace(/đ/g, 'd').trim();
  const match = keyword ? Prisma.sql`WHERE strpos(
    translate(lower(normalize(concat_ws(' ', title, body,
      CASE kind WHEN 'news' THEN 'Tin DOP Mart' ELSE 'Khuyến mãi' END
    ), NFD)), ${'đĐ' + combiningMarks}, 'dd'), ${keyword}
  ) > 0` : Prisma.empty;

  // Search before paging; count and rows must agree even while another admin saves.
  type Dates = { createdAt: string; updatedAt: string; publishedAt: string | null };
  type Row = Omit<Prisma.AnnouncementCampaignGetPayload<{ select: typeof campaignFields }>, keyof Dates> & Dates;
  const [result] = await db.$queryRaw<{ page: number; totalPages: number; rows: Row[] }[]>`
    WITH filtered AS (
      SELECT id, kind, title, body, revision, "recipientCount",
        "createdAt" AT TIME ZONE 'UTC' AS "createdAt",
        "updatedAt" AT TIME ZONE 'UTC' AS "updatedAt",
        "publishedAt" AT TIME ZONE 'UTC' AS "publishedAt"
      FROM "AnnouncementCampaign" ${match}
    ), limits AS (
      SELECT GREATEST(1, (count(*) + ${WORKLIST_PAGE_SIZE} - 1) / ${WORKLIST_PAGE_SIZE}) AS "totalPages"
      FROM filtered
    ), paging AS (
      SELECT LEAST(${Number(page)}, "totalPages") AS page, "totalPages" FROM limits
    ), page_rows AS (
      SELECT * FROM filtered ORDER BY "updatedAt" DESC, id DESC
      LIMIT ${WORKLIST_PAGE_SIZE} OFFSET (SELECT (page - 1) * ${WORKLIST_PAGE_SIZE} FROM paging)
    )
    SELECT page::integer, "totalPages"::integer,
      COALESCE((SELECT jsonb_agg(to_jsonb(r) ORDER BY r."updatedAt" DESC, r.id DESC)
        FROM page_rows r), '[]'::jsonb) AS rows
    FROM paging
  `;
  return result;
}

export function createAnnouncementCampaign(db: PrismaService, staffId: string, raw: unknown) {
  return db.announcementCampaign.create({
    data: { ...draft(payload(raw)), createdById: staffId }, select: campaignFields,
  });
}

export async function updateAnnouncementCampaign(db: PrismaService, id: string, raw: unknown) {
  const input = payload(raw);
  const revision = version(input.revision);
  const fields = draft(input);
  return db.$transaction(async tx => {
    const changed = await tx.announcementCampaign.updateMany({
      where: { id, revision, publishedAt: null },
      data: { ...fields, revision: { increment: 1 } },
    });
    const row = await tx.announcementCampaign.findUnique({ where: { id }, select: campaignFields });
    if (!row) throw missing();
    if (!changed.count) throw draftChanged();
    return row;
  });
}

export function announcementAudience(db: PrismaService, id: string) {
  return db.$transaction(async tx => {
    const row = await tx.announcementCampaign.findUnique({ where: { id }, select: campaignFields });
    if (!row) throw missing();
    if (row.publishedAt) throw draftChanged();
    const category = topic(row.kind);
    const recipientCount = await tx.customerNotificationPreference.count({ where: { [category]: true } });
    return { recipientCount, revision: row.revision };
  }, { isolationLevel: 'RepeatableRead' });
}

export async function publishAnnouncementCampaign(db: PrismaService, staffId: string, id: string, raw: unknown) {
  const input = payload(raw);
  const revision = version(input.revision);
  const expectedCount = input.recipientCount;
  if (typeof expectedCount !== 'number' || !Number.isSafeInteger(expectedCount) || expectedCount < 1)
    throw new BadRequestException('Cần xác nhận số người nhận lớn hơn 0.');
  try {
    return await db.$transaction(async tx => {
      const row = await tx.announcementCampaign.findUnique({ where: { id }, select: campaignFields });
      if (!row) throw missing();
      // An identical retry after the commit returns the result without another send.
      if (row.publishedAt && row.revision === revision + 1 && row.recipientCount === expectedCount) return row;
      if (row.publishedAt || row.revision !== revision) throw draftChanged();

      const category = topic(row.kind);
      const field = category === 'news' ? Prisma.sql`"news"` : Prisma.sql`"promotions"`;
      // Lock opted-in rows in a consistent order with consent updates. An
      // unsubscribe that committed before the selection is never targeted.
      const recipients = await tx.$queryRaw<{ customerId: string }[]>`
        SELECT "customerId" FROM "CustomerNotificationPreference" WHERE ${field}
        ORDER BY "customerId" FOR UPDATE
      `;
      if (recipients.length !== expectedCount) throw new ConflictException({
        code: 'CAMPAIGN_AUDIENCE_CHANGED', message: 'Số người nhận đã đổi. Hãy xem lại và xác nhận lại trước khi phát hành.',
      });
      const changed = await tx.announcementCampaign.updateMany({
        where: { id, revision, publishedAt: null },
        data: { publishedAt: new Date(), publishedById: staffId, recipientCount: recipients.length, revision: { increment: 1 } },
      });
      if (changed.count !== 1) throw draftChanged();

      for (let i = 0; i < recipients.length; i += 500) {
        const batch = recipients.slice(i, i + 500);
        await tx.customerNotification.createMany({
          data: batch.map(({ customerId }) => ({
            customerId, campaignId: id, kind: category === 'news' ? 'announcement_news' : 'announcement_promotions',
            title: row.title, body: row.body, href: category === 'promotions' ? '/deals' : null,
          })),
        });
        await publishCustomerInbox(tx, batch.map(item => item.customerId));
      }
      await tx.auditLog.create({ data: { staffId, action: 'ANNOUNCEMENT_PUBLISHED:' + id } });
      return tx.announcementCampaign.findUniqueOrThrow({ where: { id }, select: campaignFields });
    }, { isolationLevel: 'Serializable', timeout: 30_000 });
  } catch (error) {
    if ((error as { code?: string })?.code === 'P2034') throw draftChanged();
    throw error;
  }
}
