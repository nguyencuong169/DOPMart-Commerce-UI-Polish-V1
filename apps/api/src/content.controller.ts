import { voucherUsage } from './voucher-catalog';
import { promotionQuotaAvailable } from './commerce-domain';
import { Body, Patch, Post, BadRequestException, Controller, Get, NotFoundException, Param, Query, Req, UseGuards } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { announcementAudience, createAnnouncementCampaign, getAnnouncementCampaign, listAnnouncementCampaigns, loadAnnouncementWorklist, publishAnnouncementCampaign, updateAnnouncementCampaign } from './announcements';
import { PrismaService } from './prisma.service';
import { loadAdminCustomerWorklist } from './admin-customer-worklist';
import { StaffGuard, RequireRoles } from './auth';
import { orderRevenueBreakdown, type SavedOrderAmounts } from './order-revenue-breakdown';

const DAY_MS = 86_400_000;
const VIETNAM_OFFSET_MS = 7 * 3_600_000;
const REPORT_ROLES = ['SUPER_ADMIN', 'STORE_MANAGER'];

function dateRange(fromRaw: string, toRaw: string, maxDays: number) {
  // Do not let an offset-less timestamp depend on the API server's timezone.
  const parseDate = (raw: string) => {
    if (typeof raw !== 'string' || !/(?:Z|[+-]\d{2}:\d{2})$/i.test(raw)) throw new BadRequestException('Invalid dashboard date range');
    const date = new Date(raw);
    if (!Number.isFinite(+date)) throw new BadRequestException('Invalid dashboard date range');
    return date;
  };
  const from = parseDate(fromRaw), to = parseDate(toRaw);
  if (from >= to || +to - +from > maxDays * DAY_MS) throw new BadRequestException('Invalid dashboard date range');
  return { gte: from, lt: to };
}

function completedDuring(period: ReturnType<typeof dateRange>): Prisma.OrderWhereInput {
  return {
    status: 'completed',
    OR: [{ completedAt: period }, { completedAt: null, createdAt: period }],
  };
}

const completedOrderSelect = {
  id: true, createdAt: true, completedAt: true, promotionCode: true,
  subtotal: true, merchandiseDiscount: true, shippingFee: true, shippingDiscount: true, total: true,
} satisfies Prisma.OrderSelect;

type ReportRow = Prisma.OrderGetPayload<{ select: typeof completedOrderSelect }> & { cost: bigint | null };

function reportOrder(o: ReportRow) {
  const amounts = orderRevenueBreakdown(o);
  const cogs = o.cost === null ? null : Number(o.cost);
  return {
    id: o.id,
    recognizedAt: (o.completedAt ?? o.createdAt).toISOString(),
    usedCreatedAtFallback: o.completedAt === null,
    promotionCode: o.promotionCode,
    subtotal: o.subtotal, merchandiseDiscount: o.merchandiseDiscount, ...amounts,
    shippingFee: o.shippingFee, shippingDiscount: o.shippingDiscount,
    total: o.total, cogs,
    grossProfit: cogs === null || amounts.netMerchandiseRevenue === null ? null : amounts.netMerchandiseRevenue - cogs,
  };
}

function csvCell(value: string | number | boolean | null) {
  if (value === null) return '';
  if (typeof value !== 'string') return String(value);
  const safe = /^[\t\n\r]|^\s*[=+@-]/.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}

function financialQueries(db: PrismaService, completed: Prisma.OrderWhereInput) {
  return [
    db.order.findMany({ where: completed, select: {
      total: true, subtotal: true, merchandiseDiscount: true, shippingFee: true, shippingDiscount: true,
    } }),
    db.orderItem.findMany({ where: { order: completed },
      select: { orderId: true, quantity: true, unitCostAtSale: true } }),
  ] as const;
}

function financialSummary(
  revenue: SavedOrderAmounts[],
  completedLines: Awaited<ReturnType<typeof financialQueries>[1]>,
) {
  const completedOrders = revenue.length;
  let completedOrderRevenue = 0, completedOrderSubtotal = 0, completedOrderMerchandiseDiscount = 0;
  let completedOrderShippingFee = 0, completedOrderShippingDiscount = 0;
  let merchandiseTotal = 0, shippingTotal = 0;
  let completedOrderUnclassifiedDiscount = 0, completedOrderUnreconciledCount = 0;
  for (const o of revenue) {
    const amounts = orderRevenueBreakdown(o);
    completedOrderRevenue += o.total;
    completedOrderSubtotal += o.subtotal;
    completedOrderMerchandiseDiscount += o.merchandiseDiscount;
    completedOrderShippingFee += o.shippingFee;
    completedOrderShippingDiscount += o.shippingDiscount;
    completedOrderUnclassifiedDiscount += amounts.unclassifiedDiscount;
    if (amounts.needsReconciliation) completedOrderUnreconciledCount++;
    merchandiseTotal += amounts.netMerchandiseRevenue ?? 0;
    shippingTotal += amounts.shippingCollected ?? 0;
  }
  const completedOrderNetMerchandiseRevenue = completedOrderUnreconciledCount ? null : merchandiseTotal;
  const completedOrderShippingCollected = completedOrderUnreconciledCount ? null : shippingTotal;
  const completedOrderCostComplete = completedLines.every(line => line.unitCostAtSale !== null)
    && new Set(completedLines.map(line => line.orderId)).size === completedOrders;
  const completedOrderCogs = completedOrderCostComplete
    ? completedLines.reduce((sum, line) => sum + line.unitCostAtSale! * line.quantity, 0) : null;
  const completedOrderGrossProfitBeforeVoucher = completedOrderCogs === null ? null : completedOrderSubtotal - completedOrderCogs;
  const completedOrderNetProfit = completedOrderCogs === null || completedOrderNetMerchandiseRevenue === null
    ? null : completedOrderNetMerchandiseRevenue - completedOrderCogs;
  return {
    completedOrders, completedOrderRevenue,
    completedOrderSubtotal, completedOrderMerchandiseDiscount, completedOrderNetMerchandiseRevenue,
    completedOrderShippingFee, completedOrderShippingDiscount, completedOrderShippingCollected,
    completedOrderUnclassifiedDiscount, completedOrderUnreconciledCount,
    completedOrderCogs, completedOrderCostComplete, completedOrderGrossProfitBeforeVoucher, completedOrderNetProfit,
  };
}

@Controller()
export class ContentController {
  constructor(private db: PrismaService) {}
  @Get('promotions') async promotions() {
    const now = new Date();
    const rows = await this.db.promotion.findMany({ where: {
      active: true, kind: { not: 'shipping' },
      AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gt: now } }] }],
    } });
    const usage = await voucherUsage(this.db, rows);
    return rows.filter(p => promotionQuotaAvailable(p.quantityLimit, usage.get(p.code) ?? 0));
  }
}

@Controller('admin')
@UseGuards(StaffGuard)
export class ContentAdminController {
  constructor(private db: PrismaService) {}

  @Get('announcement-campaigns')
  @RequireRoles('SUPER_ADMIN', 'STORE_MANAGER')
  listCampaigns() { return listAnnouncementCampaigns(this.db); }

  @Get('announcement-campaigns/worklist')
  @RequireRoles('SUPER_ADMIN', 'STORE_MANAGER')
  campaignWorklist(@Query() query: Record<string, unknown>) { return loadAnnouncementWorklist(this.db, query); }

  @Get('announcement-campaigns/:id')
  @RequireRoles('SUPER_ADMIN', 'STORE_MANAGER')
  getCampaign(@Param('id') id: string) { return getAnnouncementCampaign(this.db, id); }

  @Post('announcement-campaigns')
  @RequireRoles('SUPER_ADMIN', 'STORE_MANAGER')
  createCampaign(@Req() req: { staff: { id: string } }, @Body() body: unknown) {
    return createAnnouncementCampaign(this.db, req.staff.id, body);
  }

  @Patch('announcement-campaigns/:id')
  @RequireRoles('SUPER_ADMIN', 'STORE_MANAGER')
  editCampaign(@Param('id') id: string, @Body() body: unknown) {
    return updateAnnouncementCampaign(this.db, id, body);
  }

  @Get('announcement-campaigns/:id/audience')
  @RequireRoles('SUPER_ADMIN', 'STORE_MANAGER')
  campaignAudience(@Param('id') id: string) { return announcementAudience(this.db, id); }

  @Post('announcement-campaigns/:id/publish')
  @RequireRoles('SUPER_ADMIN', 'STORE_MANAGER')
  publishCampaign(@Req() req: { staff: { id: string } }, @Param('id') id: string, @Body() body: unknown) {
    return publishAnnouncementCampaign(this.db, req.staff.id, id, body);
  }

  @Get('customers')
  @RequireRoles('SUPER_ADMIN', 'STORE_MANAGER', 'SALES_STAFF')
  customers() {
    return this.db.customer.findMany({
      select: { id: true, name: true, email: true, phone: true, _count: { select: { orders: true } } },
      take: 100, orderBy: { id: 'asc' },
    });
  }

  @Get('customers/worklist')
  @RequireRoles('SUPER_ADMIN', 'STORE_MANAGER', 'SALES_STAFF')
  customerWorklist(@Query() query: Record<string, unknown>) {
    return loadAdminCustomerWorklist(this.db, query);
  }

  @Get('customers/:id/orders')
  @RequireRoles('SUPER_ADMIN', 'STORE_MANAGER', 'SALES_STAFF')
  async customerOrders(@Param('id') id: string, @Query('page') pageRaw = '1') {
    const page = Number(pageRaw);
    if (!/^\d+$/.test(pageRaw) || !Number.isSafeInteger(page) || page < 1 || page > 10000) {
      throw new BadRequestException('Trang lịch sử đơn không hợp lệ');
    }
    const pageSize = 20;
    const customer = await this.db.customer.findUnique({
      where: { id },
      select: {
        _count: { select: { orders: true } },
        orders: {
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          skip: (page - 1) * pageSize,
          take: pageSize,
          select: { id: true, status: true, total: true, createdAt: true },
        },
      },
    });
    if (!customer) throw new NotFoundException('Không tìm thấy khách hàng');
    return { page, pageSize, total: customer._count.orders, rows: customer.orders };
  }

  @Get('dashboard')
  @RequireRoles(...REPORT_ROLES)
  async dashboard(
    @Query('from') fromRaw: string, @Query('to') toRaw: string,
    @Query('chartFrom') chartFromRaw: string, @Query('chartTo') chartToRaw: string,
  ) {
    const period = dateRange(fromRaw, toRaw, 366);
    const completedPeriodWhere = completedDuring(period);
    const completedChartWhere = completedDuring(dateRange(chartFromRaw, chartToRaw, 10));
    // Counters, daily bars and costs must reconcile even during a concurrent delivery.
    const [products, customers, orders, dailyRows, revenue, completedLines] = await this.db.$transaction([
      this.db.product.count({ where: { active: true } }),
      this.db.customer.count(),
      this.db.order.count({ where: { createdAt: period } }),
      this.db.order.findMany({ where: completedChartWhere, select: completedOrderSelect }),
      ...financialQueries(this.db, completedPeriodWhere),
    ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    const dailyCompletedOrders = dailyRows
      .map(o => ({
        createdAt: (o.completedAt ?? o.createdAt).toISOString(), // Compatibility with existing bar consumers.
        total: o.total,
        netMerchandiseRevenue: orderRevenueBreakdown(o).netMerchandiseRevenue,
      }))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return { products, customers, orders, ordersCreatedInPeriod: orders, dailyCompletedOrders,
      ...financialSummary(revenue, completedLines) };
  }

  @Get('reports/revenue')
  @RequireRoles(...REPORT_ROLES)
  async revenueReport(
    @Query('from') from: string, @Query('to') to: string,
    @Query('page') pageRaw?: string, @Query('format') format?: string,
  ) {
    const period = dateRange(from, to, 366);
    const page = pageRaw === undefined ? 1 : Number(pageRaw);
    if (!Number.isSafeInteger(page) || page < 1 || page > 1_000_000 || (format !== undefined && format !== 'csv' && format !== 'workbook-data'))
      throw new BadRequestException('Invalid report page or format');
    const pageSize = 20;
    // Match the same inclusive-start / exclusive-end and legacy fallback used by dashboard.
    // Explicit UTC conversion compares Prisma's UTC-stored timestamp columns without using the database session timezone.
    const dateClause = Prisma.sql`
      WHERE o.status = 'completed'
      AND (
        (o."completedAt" >= (${period.gte}::timestamptz AT TIME ZONE 'UTC')
          AND o."completedAt" < (${period.lt}::timestamptz AT TIME ZONE 'UTC'))
        OR (o."completedAt" IS NULL AND o."createdAt" >= (${period.gte}::timestamptz AT TIME ZONE 'UTC')
          AND o."createdAt" < (${period.lt}::timestamptz AT TIME ZONE 'UTC'))
      )
    `;
    const pagination = format !== undefined ? Prisma.empty : Prisma.sql`LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`;
    const detailQuery = this.db.$queryRaw<ReportRow[]>`
      SELECT o.id, o."createdAt", o."completedAt", o."promotionCode",
             o.subtotal, o."merchandiseDiscount", o."shippingFee", o."shippingDiscount", o.total,
             costs.cost
      FROM (
        SELECT o.* FROM "Order" o ${dateClause}
        ORDER BY COALESCE(o."completedAt", o."createdAt") DESC, o.id DESC
        ${pagination}
      ) o
      LEFT JOIN LATERAL (
        SELECT CASE WHEN COUNT(*) > 0 AND COUNT(*) = COUNT(i."unitCostAtSale")
          THEN SUM(i."unitCostAtSale"::bigint * i.quantity)::bigint END AS cost
        FROM "OrderItem" i WHERE i."orderId" = o.id
      ) costs ON TRUE
      ORDER BY COALESCE(o."completedAt", o."createdAt") DESC, o.id DESC
    `;
    if (format === 'csv') {
      const rows = (await detailQuery).map(reportOrder);
      const headings = [
        'Mã đơn', 'Ngày ghi nhận (giờ Việt Nam)', 'Dùng ngày tạo thay thế', 'Voucher',
        'Tiền hàng trước voucher', 'Giảm tiền hàng', 'Doanh thu thuần tiền hàng',
        'Phí giao', 'Giảm phí giao', 'Phí giao thu', 'Tổng tiền đơn', 'Giá vốn', 'Lãi gộp sau giảm giá', 'Giảm chưa phân loại', 'Cần đối chiếu',
      ];
      const cells = rows.map(o => [
        o.id, new Date(+new Date(o.recognizedAt) + VIETNAM_OFFSET_MS).toISOString().slice(0, 19).replace('T', ' '),
        o.usedCreatedAtFallback ? 'Có' : 'Không', o.promotionCode,
        o.subtotal, o.merchandiseDiscount, o.netMerchandiseRevenue, o.shippingFee, o.shippingDiscount,
        o.shippingCollected, o.total, o.cogs, o.grossProfit,
        o.unclassifiedDiscount || null, o.needsReconciliation ? 'Có' : 'Không',
      ]);
      return { csv: [headings, ...cells].map(row => row.map(csvCell).join(',')).join('\r\n') };
    }
    const [rows, revenue, completedLines] = await this.db.$transaction([
      detailQuery, ...financialQueries(this.db, completedDuring(period)),
    ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    return { page, pageSize, total: revenue.length, rows: rows.map(reportOrder), summary: financialSummary(revenue, completedLines) };
  }
}
