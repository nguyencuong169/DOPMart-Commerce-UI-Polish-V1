import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Header,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { RequireRoles, StaffGuard } from './auth';
import { COMBO_PREFIX } from './combo-domain';
import { sanitizePublicProduct } from './commerce-domain';
import { publishDashboardChanges } from './notification-events';
import {
  normalizePartnerStorePayload,
  PARTNER_STORE_STATUSES,
  type PartnerStoreStatus,
  publicPartnerStoreSummary,
  validatePartnerStoreId,
} from './partner-store';
import { partnerDeliveredProducts, partnerDeliveredVolumes, partnerRevenueNet, partnerRevenueRange, requirePartnerPeriod, requirePartnerReportPage } from './partner-store-revenue';
import { PrismaService } from './prisma.service';
import { resolveSaleUnit, type SellableProduct } from './sale-unit';

const MANAGERS = ['SUPER_ADMIN', 'STORE_MANAGER', 'PRODUCT_MANAGER'] as const;
const REVENUE_READERS = ['SUPER_ADMIN', 'STORE_MANAGER'] as const;
const READERS = ['SUPER_ADMIN', 'STORE_MANAGER', 'PRODUCT_MANAGER', 'WAREHOUSE_STAFF', 'SALES_STAFF'] as const;

function publicPreviewListing(
  p: SellableProduct & {
    inventory: { quantity: number; reservedQuantity: number } | null;
    partnerStoreId?: string | null;
  },
  storeOpen: boolean,
) {
  const sale = resolveSaleUnit(p);
  const rawAvail = p.inventory ? Math.max(0, p.inventory.quantity - p.inventory.reservedQuantity) : 0;
  return {
    ...sanitizePublicProduct(p),
    ...(sale?.id ? { unit: sale.name, price: sale.price, oldPrice: sale.oldPrice ?? null } : {}),
    imagePath: sale?.imagePath ?? p.imagePath ?? null,
    inventory: p.inventory
      ? {
          quantity: p.inventory.quantity,
          availableQuantity: storeOpen ? rawAvail : 0,
          stockedQuantity: rawAvail,
        }
      : null,
  };
}

// An SKU is available if at least one listed sale unit fits the unreserved stock.
function hasAvailablePartnerUnit(p: SellableProduct & {
  inventory: { quantity: number; reservedQuantity: number } | null;
}) {
  const available = Math.max(0, (p.inventory?.quantity ?? 0) - (p.inventory?.reservedQuantity ?? 0));
  return p.units?.length ? p.units.some(unit => unit.multiplier > 0 && unit.multiplier <= available) : available > 0;
}

@ApiTags('Partner Stores')
@Controller('partner-stores')
export class PartnerStoreController {
  constructor(private readonly db: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'List public partner stores (active and paused) with preview products' })
  async listPublic() {
    const now = new Date();
    const stores = await this.db.partnerStore.findMany({
      where: { status: { in: ['ACTIVE', 'PAUSED'] } },
      include: {
        products: {
          where: { active: true, category: { not: 'combo' }, NOT: { id: { startsWith: COMBO_PREFIX } } },
          include: {
            inventory: true,
            units: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] },
          },
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        },
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });

    return stores.map((store) => {
      const summary = publicPartnerStoreSummary(store, now);
      const inStockCount = store.products.filter(hasAvailablePartnerUnit).length;
      return {
        ...summary,
        activeProductCount: store.products.length,
        inStockProductCount: inStockCount,
        availableProductCount: summary.isOpenNow ? inStockCount : 0,
        previewProducts: store.products.slice(0, 6).map((p) => publicPreviewListing(p, summary.isOpenNow)),
      };
    });
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a public partner store; fullMenu=1 includes every listed product' })
  async detailPublic(@Param('id') rawId: string, @Query('fullMenu') fullMenu?: string) {
    const id = validatePartnerStoreId(rawId);
    const now = new Date();
    const store = await this.db.partnerStore.findFirst({
      where: { id, status: { in: ['ACTIVE', 'PAUSED'] } },
      include: {
        products: {
          where: { active: true, category: { not: 'combo' }, NOT: { id: { startsWith: COMBO_PREFIX } } },
          include: {
            inventory: true,
            units: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] },
          },
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        },
      },
    });
    if (!store) throw new NotFoundException('Gian hàng không tồn tại hoặc đã ngừng hoạt động.');
    const summary = publicPartnerStoreSummary(store, now);
    const inStockCount = store.products.filter(hasAvailablePartnerUnit).length;
    return {
      ...summary,
      activeProductCount: store.products.length,
      inStockProductCount: inStockCount,
      availableProductCount: summary.isOpenNow ? inStockCount : 0,
      previewProducts: (fullMenu === '1' ? store.products : store.products.slice(0, 8))
        .map((p) => publicPreviewListing(p, summary.isOpenNow)),
    };
  }
}

@ApiTags('Admin Partner Stores')
@ApiBearerAuth()
@Controller('admin/partner-stores')
@UseGuards(StaffGuard)
export class PartnerStoreAdminController {
  constructor(private readonly db: PrismaService) {}

  private formatAdminStore(
    store: Prisma.PartnerStoreGetPayload<{
      include: { products: { select: { id: true; active: true; target: true; inventory: true } } };
    }>,
    now = new Date(),
    showOperationsContact = false,
  ) {
    const summary = publicPartnerStoreSummary(store, now);
    const totalProducts = store.products.length;
    let activeProducts = 0;
    let lowStockProducts = 0;
    let outOfStockProducts = 0;
    for (const p of store.products) {
      if (!p.active) continue;
      activeProducts++;
      const qty = p.inventory?.quantity ?? 0;
      const avail = Math.max(0, qty - (p.inventory?.reservedQuantity ?? 0));
      const target = p.target > 0 ? p.target : 10;
      if (avail <= 0) outOfStockProducts++;
      if (qty < target) lowStockProducts++;
    }
    return {
      ...summary,
      selfManaged: !!store.ownerCustomerId,
      ...(showOperationsContact ? { operationsContact: store.operationsContact } : {}),
      createdAt: store.createdAt.toISOString(),
      updatedAt: store.updatedAt.toISOString(),
      totalProducts,
      activeProducts,
      lowStockProducts,
      outOfStockProducts,
    };
  }

  @Get()
  @RequireRoles(...READERS)
  async listAdmin(@Req() req: { staff: { role: string } }) {
    const now = new Date();
    const rows = await this.db.partnerStore.findMany({
      include: {
        products: {
          where: { NOT: { id: { startsWith: COMBO_PREFIX } } },
          select: { id: true, active: true, target: true, inventory: true },
        },
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    const showOperationsContact = MANAGERS.some(role => role === req.staff.role);
    return rows.map((row) => this.formatAdminStore(row, now, showOperationsContact));
  }

  @Get('revenue')
  @Header('Cache-Control', 'private, no-store')
  @RequireRoles(...REVENUE_READERS)
  async revenue(@Query('period') raw: unknown) {
    const period = requirePartnerPeriod(raw);
    const now = new Date();
    const { from, to } = partnerRevenueRange(period, now);
    const rows = await this.db.$transaction(async tx => {
      const report = await tx.sellerOrder.groupBy({
        by: ['partnerStoreId'],
        where: {
          managedBySeller: true,
          partnerStoreId: { not: null },
          status: 'completed',
          completedAt: { gte: from, lt: to, lte: now },
        },
        _count: { _all: true },
        _sum: { subtotal: true, discount: true },
      });
      const stores = await tx.partnerStore.findMany({
        where: { OR: [
          { ownerCustomerId: { not: null }, status: { not: 'PENDING' } },
          { id: { in: report.flatMap(row => row.partnerStoreId ? [row.partnerStoreId] : []) } },
        ] },
        select: { id: true, name: true },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
      });
      const volumes = await partnerDeliveredVolumes(tx, from, to, now);
      const byStore = new Map(report.map(row => [row.partnerStoreId, row]));
      return stores.map(store => {
        const row = byStore.get(store.id);
        return {
          partnerStoreId: store.id,
          name: store.name,
          completedOrders: row?._count._all ?? 0,
          baseUnits: volumes.get(store.id) ?? 0,
          netMerchandiseRevenue: partnerRevenueNet(row?._sum.subtotal ?? null, row?._sum.discount ?? null),
        };
      }).sort((a, b) => b.netMerchandiseRevenue - a.netMerchandiseRevenue || b.completedOrders - a.completedOrders || a.name.localeCompare(b.name, 'vi'));
    }, { isolationLevel: 'RepeatableRead' });
    return {
      from: from.toISOString(), to: to.toISOString(), rows,
      totals: rows.reduce((totals, row) => ({
        completedOrders: totals.completedOrders + row.completedOrders,
        baseUnits: totals.baseUnits + row.baseUnits,
        netMerchandiseRevenue: totals.netMerchandiseRevenue + row.netMerchandiseRevenue,
      }), { completedOrders: 0, baseUnits: 0, netMerchandiseRevenue: 0 }),
    };
  }

  @Get('revenue/:id/products')
  @Header('Cache-Control', 'private, no-store')
  @RequireRoles(...REVENUE_READERS)
  async revenueProducts(@Param('id') rawId: string, @Query('period') rawPeriod: unknown, @Query('page') rawPage: unknown) {
    const id = validatePartnerStoreId(rawId);
    const period = requirePartnerPeriod(rawPeriod);
    const page = requirePartnerReportPage(rawPage);
    const now = new Date();
    const { from, to } = partnerRevenueRange(period, now);
    return this.db.$transaction(async tx => {
      const store = await tx.partnerStore.findUnique({ where: { id }, select: { ownerCustomerId: true, status: true } });
      if (!store || store.status === 'PENDING' || (!store.ownerCustomerId && !await tx.sellerOrder.count({ where: { partnerStoreId: id, managedBySeller: true } }))) {
        throw new NotFoundException('Không tìm thấy báo cáo gian hàng tự vận hành.');
      }
      return partnerDeliveredProducts(tx, id, from, to, now, page);
    }, { isolationLevel: 'RepeatableRead' });
  }

  @Post()
  @RequireRoles(...MANAGERS)
  async create(@Body() body: unknown, @Req() req: { staff: { id: string } }) {
    const raw = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
    const id = validatePartnerStoreId(raw.id);
    const payload = normalizePartnerStorePayload(raw, 'create');

    try {
      const created = await this.db.$transaction(async (tx) => {
        if (await tx.partnerStore.findUnique({ where: { id } })) {
          throw new ConflictException(`Mã gian hàng “${id}” đã tồn tại.`);
        }
        const row = await tx.partnerStore.create({
          data: { id, ...(payload as any) },
          include: {
            products: {
              where: { NOT: { id: { startsWith: COMBO_PREFIX } } },
              select: { id: true, active: true, target: true, inventory: true },
            },
          },
        });
        await tx.auditLog.create({
          data: { staffId: req.staff.id, action: `PARTNER_STORE_CREATE:${id}` },
        });
        return row;
      });
      return this.formatAdminStore(created);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(`Mã gian hàng “${id}” đã tồn tại.`);
      }
      throw error;
    }
  }

  @Patch(':id')
  @RequireRoles(...MANAGERS)
  async update(@Param('id') rawId: string, @Body() body: unknown, @Req() req: { staff: { id: string } }) {
    const id = validatePartnerStoreId(rawId);
    const raw = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
    const payload = normalizePartnerStorePayload(raw, 'update');
    if (!Object.keys(payload).length) {
      throw new BadRequestException('Không có thông tin nào thay đổi.');
    }
    const expectedStatus = typeof raw.expectedStatus === 'string' ? raw.expectedStatus.trim().toUpperCase() : undefined;

    const updated = await this.db.$transaction(async (tx) => {
      const existing = await tx.partnerStore.findUnique({ where: { id } });
      if (!existing) throw new NotFoundException('Không tìm thấy gian hàng.');
      if (existing.ownerCustomerId) {
        throw new ConflictException('Gian hàng tự vận hành: chủ quầy tự cập nhật hồ sơ. DOP chỉ duyệt hoặc quản lý trạng thái.');
      }
      if (expectedStatus && existing.status !== expectedStatus) {
        throw new ConflictException('Trạng thái gian hàng vừa được thay đổi ở phiên khác. Vui lòng tải lại trước khi lưu.');
      }
      const changed = await tx.partnerStore.updateMany({
        where: { id, status: existing.status, ownerCustomerId: null },
        data: payload,
      });
      if (changed.count !== 1) {
        throw new ConflictException('Trạng thái gian hàng vừa được thay đổi ở phiên khác. Vui lòng tải lại trước khi lưu.');
      }
      const row = await tx.partnerStore.findUniqueOrThrow({
        where: { id },
        include: {
          products: {
            where: { NOT: { id: { startsWith: COMBO_PREFIX } } },
            select: { id: true, active: true, target: true, inventory: true },
          },
        },
      });
      await tx.auditLog.create({
        data: { staffId: req.staff.id, action: `PARTNER_STORE_UPDATE:${id}` },
      });
      await publishDashboardChanges(tx, 'stock');
      return row;
    });
    return this.formatAdminStore(updated);
  }

  @Patch(':id/status')
  @RequireRoles(...MANAGERS)
  async updateStatus(@Param('id') rawId: string, @Body() body: unknown, @Req() req: { staff: { id: string } }) {
    const id = validatePartnerStoreId(rawId);
    const raw = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
    const nextStatus = typeof raw.status === 'string' ? raw.status.trim().toUpperCase() : '';
    if (!PARTNER_STORE_STATUSES.includes(nextStatus as PartnerStoreStatus)) {
      throw new BadRequestException('Trạng thái gian hàng không hợp lệ.');
    }
    const expectedStatus = typeof raw.expectedStatus === 'string' ? raw.expectedStatus.trim().toUpperCase() : undefined;

    const updated = await this.db.$transaction(async (tx) => {
      const existing = await tx.partnerStore.findUnique({ where: { id } });
      if (!existing) throw new NotFoundException('Không tìm thấy gian hàng.');
      if ((expectedStatus && existing.status !== expectedStatus) ||
          (existing.status === 'PENDING' && expectedStatus !== 'PENDING')) {
        throw new ConflictException('Trạng thái gian hàng vừa thay đổi. Vui lòng tải lại danh sách rồi thử lại.');
      }
      if (existing.status === 'PENDING' && !(existing.ownerCustomerId && (nextStatus === 'ACTIVE' || nextStatus === 'ARCHIVED'))) {
        throw new BadRequestException('Đơn chờ duyệt chỉ có thể duyệt mở gian hàng hoặc lưu trữ.');
      }
      const changed = await tx.partnerStore.updateMany({
        where: { id, status: existing.status }, data: { status: nextStatus },
      });
      if (changed.count !== 1) {
        throw new ConflictException('Trạng thái gian hàng vừa thay đổi. Vui lòng tải lại danh sách rồi thử lại.');
      }
      const row = await tx.partnerStore.findUniqueOrThrow({
        where: { id },
        include: {
          products: {
            where: { NOT: { id: { startsWith: COMBO_PREFIX } } },
            select: { id: true, active: true, target: true, inventory: true },
          },
        },
      });
      await tx.auditLog.create({
        data: { staffId: req.staff.id, action: existing.status === 'PENDING' && nextStatus === 'ACTIVE'
          ? `PARTNER_STORE_APPROVE:${id}` : `PARTNER_STORE_STATUS:${id}:${nextStatus}` },
      });
      await publishDashboardChanges(tx, 'stock');
      return row;
    });
    return this.formatAdminStore(updated, new Date(), true);
  }

  @Delete(':id')
  @RequireRoles(...MANAGERS)
  async remove(@Param('id') rawId: string, @Req() req: { staff: { id: string } }) {
    const id = validatePartnerStoreId(rawId);
    try {
      await this.db.$transaction(
        async (tx) => {
          const existing = await tx.partnerStore.findUnique({ where: { id } });
          if (!existing) throw new NotFoundException('Không tìm thấy gian hàng.');
          if (existing.ownerCustomerId || await tx.sellerOrder.count({ where: { partnerStoreId: id } }) ||
              await tx.partnerVoucher.count({ where: { partnerStoreId: id } })) {
            throw new ConflictException('Không thể xóa gian hàng đã gắn tài khoản hoặc phát sinh lịch sử. Hãy lưu trữ gian hàng.');
          }
          const linked = await tx.product.count({ where: { partnerStoreId: id } });
          if (linked > 0) {
            throw new ConflictException(
              `Gian hàng “${existing.name}” còn ${linked} sản phẩm liên kết (kể cả SKU đã ngừng bán). Hãy gỡ liên kết các SKU hoặc chuyển gian hàng sang trạng thái Tạm nghỉ / Lưu trữ.`,
            );
          }
          await tx.partnerStore.delete({ where: { id } });
          await tx.auditLog.create({
            data: { staffId: req.staff.id, action: `PARTNER_STORE_DELETE:${id}` },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && (error.code === 'P2034' || error.code === 'P2003')) {
        throw new ConflictException('Dữ liệu gian hàng vừa thay đổi hoặc còn liên kết. Vui lòng tải lại và thử lại.');
      }
      throw error;
    }
    return { ok: true };
  }
}
