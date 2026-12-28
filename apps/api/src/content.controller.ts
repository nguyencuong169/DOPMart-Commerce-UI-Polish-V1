import { GUEST_CUSTOMER_PREFIX } from './guest-checkout';
import { availablePublicVouchers, voucherUsage } from './voucher-catalog';
import { adminManagedStock } from './admin-managed-stock';
import { dopOrderScope, dopOrderSource, dopOrderItemFilter } from './dop-order-scope';
import { Body, Patch, Post, BadRequestException, Controller, Get, NotFoundException, Param, Query, Req, UseGuards } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { announcementAudience, createAnnouncementCampaign, getAnnouncementCampaign, listAnnouncementCampaigns, loadAnnouncementWorklist, publishAnnouncementCampaign, updateAnnouncementCampaign } from './announcements';
import { PrismaService } from './prisma.service';
import { loadAdminCustomerWorklist } from './admin-customer-worklist';
import { StaffGuard, RequireRoles } from './auth';
import { loadSkuReconciliation } from './sku-reconciliation';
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

const dateScope = (column:Prisma.Sql, period:ReturnType<typeof dateRange>) =>
  Prisma.sql`${column} >= (${period.gte}::timestamptz AT TIME ZONE 'UTC')
     AND ${column} < (${period.lt}::timestamptz AT TIME ZONE 'UTC')`;
const completedRows = (period:ReturnType<typeof dateRange>) =>
  Prisma.sql`o.status='completed' AND ${dateScope(Prisma.sql`COALESCE(o."completedAt",o."createdAt")`,period)}`;
const completedOrderSelect = {
  id: true, createdAt: true, completedAt: true, promotionCode: true,
  subtotal: true, merchandiseDiscount: true, shippingFee: true, shippingDiscount: true, total: true,
} satisfies Prisma.OrderSelect;

type ReportRow = Prisma.OrderGetPayload<{ select: typeof completedOrderSelect }> & { cost: bigint | null; originalCost: bigint | null; costAdjustment: bigint };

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
    ...(o.costAdjustment!==0n?{originalCogs:o.originalCost===null?null:Number(o.originalCost),costAdjustment:Number(o.costAdjustment)}:{}),
    grossProfit: cogs === null || amounts.netMerchandiseRevenue === null ? null : amounts.netMerchandiseRevenue - cogs,
  };
}

function csvCell(value: string | number | boolean | null) {
  if (value === null) return '';
  if (typeof value !== 'string') return String(value);
  const safe = /^[\t\n\r]|^\s*[=+@-]/.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}

function financialQuery(db:PrismaService,period:ReturnType<typeof dateRange>,pagination=Prisma.empty) {
  return db.$queryRaw<ReportRow[]>`
    SELECT o.id, o."createdAt", o."completedAt",o."promotionCode",o.subtotal,o."merchandiseDiscount",
      o."shippingFee",o."shippingDiscount",o.total,
      (costs."originalCost"+costs."costAdjustment")::bigint AS cost,costs."originalCost",costs."costAdjustment"
    FROM (
      SELECT o.* FROM ${dopOrderSource} o WHERE ${completedRows(period)}
      ORDER BY COALESCE(o."completedAt",o."createdAt") DESC,o.id DESC ${pagination}
    ) o
    LEFT JOIN LATERAL (
      SELECT CASE WHEN COUNT(*)>0 AND COUNT(*)=COUNT(i."unitCostAtSale")
        THEN SUM(i."unitCostAtSale"::bigint*i.quantity)::bigint END AS "originalCost",
        COALESCE(SUM((SELECT SUM(a.amount) FROM "OrderCostAdjustment" a WHERE a."orderItemId"=i.id)),0)::bigint AS "costAdjustment"
      FROM "OrderItem" i WHERE i."orderId"=o.id AND ${dopOrderItemFilter}
    ) costs ON TRUE
    ORDER BY COALESCE(o."completedAt",o."createdAt") DESC,o.id DESC`;
}

function financialSummary(revenue:(SavedOrderAmounts & {cost:bigint|null; originalCost:bigint|null; costAdjustment:bigint})[]) {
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
  const completedOrderCostComplete = revenue.every(row=>row.cost!==null);
  const completedOrderCogs = completedOrderCostComplete
    ? Number(revenue.reduce((sum,row)=>sum+(row.cost??0n),0n)) : null;
  const completedOrderGrossProfitBeforeVoucher = completedOrderCogs === null ? null : completedOrderSubtotal - completedOrderCogs;
  const completedOrderNetProfit = completedOrderCogs === null || completedOrderNetMerchandiseRevenue === null
    ? null : completedOrderNetMerchandiseRevenue - completedOrderCogs;
  const costAdjustment=revenue.reduce((sum,row)=>sum+row.costAdjustment,0n);
  const hasAdjustments=revenue.some(row=>row.costAdjustment!==0n);
  return {
    ...(hasAdjustments?{completedOrderOriginalCogs:completedOrderCostComplete?Number(revenue.reduce((sum,row)=>sum+(row.originalCost??0n),0n)):null,completedOrderCostAdjustment:Number(costAdjustment)}:{}),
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
    return availablePublicVouchers(rows, await voucherUsage(this.db, rows), now).map(({dailyAccountGroup,...row})=>
      ({...row,...(dailyAccountGroup?{dailyAccountLimited:true}:{})}));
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
      where:{NOT:{id:{startsWith:GUEST_CUSTOMER_PREFIX}}},
      select: { id: true, name: true, email: true, phone: true, _count: { select: { orders: { where: dopOrderScope } } } },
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
    return this.db.$transaction(async tx => {
      const customer = await tx.customer.findUnique({
        where: { id }, select: { _count: { select: { orders: { where: dopOrderScope } } } },
      });
      if (!customer) throw new NotFoundException('Không tìm thấy khách hàng');
      const rows = await tx.$queryRaw<{id:string; status:string; total:number; createdAt:Date}[]>`
        SELECT o.id, o.status, o.total, o."createdAt" FROM ${dopOrderSource} o
        WHERE o."customerId" = ${id}
        ORDER BY o."createdAt" DESC, o.id DESC
        LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}
      `;
      return { page, pageSize, total: customer._count.orders, rows };
    }, { isolationLevel: 'RepeatableRead' });
  }

  @Get('dashboard')
  @RequireRoles(...REPORT_ROLES)
  async dashboard(
    @Query('from') fromRaw: string, @Query('to') toRaw: string,
    @Query('chartFrom') chartFromRaw: string, @Query('chartTo') chartToRaw: string,
  ) {
    const period = dateRange(fromRaw, toRaw, 366);
    const chartPeriod = dateRange(chartFromRaw,chartToRaw,10);
    const [products, customers, counts, dailyRows, revenue] = await this.db.$transaction([
      this.db.product.count({ where: { active: true, ...adminManagedStock } }),
      this.db.customer.count({where:{NOT:{id:{startsWith:GUEST_CUSTOMER_PREFIX}}}}),
      this.db.$queryRaw<{count:number}[]>`SELECT count(*)::int count FROM ${dopOrderSource} o WHERE ${dateScope(Prisma.sql`o."createdAt"`,period)}`,
      financialQuery(this.db,chartPeriod),
      financialQuery(this.db,period),
    ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    const orders=counts[0]?.count??0;
    const dailyCompletedOrders = dailyRows
      .map(o => ({
        createdAt: (o.completedAt ?? o.createdAt).toISOString(), // Compatibility with existing bar consumers.
        total: o.total,
        netMerchandiseRevenue: orderRevenueBreakdown(o).netMerchandiseRevenue,
      }))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return { products, customers, orders, ordersCreatedInPeriod: orders, dailyCompletedOrders,
      ...financialSummary(revenue) };
  }

  @Get('reports/sku')
  @RequireRoles(...REPORT_ROLES)
  skuReport(@Query() q: Record<string,unknown>) {
    const period=dateRange(q.from as string,q.to as string,366);
    const page=q.page===undefined?1:Number(q.page);
    if(!Number.isSafeInteger(page)||page<1||page>1_000_000||
      (q.q!==undefined&&(typeof q.q!=='string'||q.q.length>200))||
      (q.sort!==undefined&&q.sort!=='net'&&q.sort!=='profit')||
      (q.incomplete!==undefined&&q.incomplete!=='1')||
      (q.format!==undefined&&q.format!=='workbook-data')) throw new BadRequestException('Invalid SKU report filters');
    return this.db.$transaction(tx=>loadSkuReconciliation(tx,period,{page,q:(q.q as string)??'',sort:(q.sort as string)??'net',incomplete:q.incomplete==='1',all:q.format==='workbook-data'}),{isolationLevel:'RepeatableRead'});
  }

  @Get('reports/sku/:id')
  @RequireRoles(...REPORT_ROLES)
  skuDetail(@Param('id') id:string,@Query('from') from:string,@Query('to') to:string,@Query('page') raw='1'){
    const period=dateRange(from,to,366),page=Number(raw);
    if(!id||id.length>200||!Number.isSafeInteger(page)||page<1||page>1_000_000)throw new BadRequestException('Invalid SKU detail filters');
    return this.db.$transaction(tx=>loadSkuReconciliation(tx,period,{page,q:'',sort:'net',incomplete:false,all:false,productId:id}),{isolationLevel:'RepeatableRead'});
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
    const pagination=format!==undefined ? Prisma.empty : Prisma.sql`LIMIT ${pageSize} OFFSET ${(page-1)*pageSize}`;
    const detailQuery=financialQuery(this.db,period,pagination);
    if (format === 'csv') {
      const rows = (await detailQuery).map(reportOrder);
      const hasAdjustments=rows.some(o=>o.costAdjustment!==undefined);
      const headings = [
        'Mã đơn', 'Ngày ghi nhận (giờ Việt Nam)', 'Dùng ngày tạo thay thế', 'Voucher',
        'Tiền hàng trước voucher', 'Giảm tiền hàng', 'Doanh thu thuần tiền hàng',
        'Phí giao', 'Giảm phí giao', 'Phí giao thu', 'Tổng tiền đơn', 'Giá vốn', 'Lãi gộp sau giảm giá', 'Giảm chưa phân loại', 'Cần đối chiếu',
        ...(hasAdjustments?['Giá vốn gốc','Điều chỉnh giá vốn']:[]),
      ];
      const cells = rows.map(o => [
        o.id, new Date(+new Date(o.recognizedAt) + VIETNAM_OFFSET_MS).toISOString().slice(0, 19).replace('T', ' '),
        o.usedCreatedAtFallback ? 'Có' : 'Không', o.promotionCode,
        o.subtotal, o.merchandiseDiscount, o.netMerchandiseRevenue, o.shippingFee, o.shippingDiscount,
        o.shippingCollected, o.total, o.cogs, o.grossProfit,
        o.unclassifiedDiscount || null, o.needsReconciliation ? 'Có' : 'Không',
        ...(hasAdjustments?[o.originalCogs===undefined?o.cogs:o.originalCogs,o.costAdjustment??0]:[]),
      ]);
      return { csv: [headings, ...cells].map(row => row.map(csvCell).join(',')).join('\r\n') };
    }
    const [rows, revenue] = await this.db.$transaction([
      detailQuery, financialQuery(this.db,period),
    ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    return { page, pageSize, total: revenue.length, rows: rows.map(reportOrder), summary: financialSummary(revenue) };
  }
}
