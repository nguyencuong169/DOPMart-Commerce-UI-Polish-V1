import { Body, BadRequestException, ConflictException, Controller, Get, NotFoundException, Param, Post, Req, UseGuards } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { StaffGuard, RequireRoles } from './auth';
import { retailPriceFromCost } from './commerce-domain';
import { toBaseQuantity, weightedAverageBaseCost } from './unit-of-measure';

const roles = ['SUPER_ADMIN', 'STORE_MANAGER', 'WAREHOUSE_STAFF'];
function text(v: unknown, max = 200) {
  if (typeof v !== 'string' || !v.trim() || v.trim().length > max) throw new BadRequestException('Invalid text');
  return v.trim();
}
function int(v: unknown, min = 0, max = 2147483647) {
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < min || v > max) throw new BadRequestException('Invalid number');
  return v;
}

@Controller('admin/inventory/receipts')
@UseGuards(StaffGuard)
@RequireRoles(...roles)
export class StockReceiptsController {
  constructor(private db: PrismaService) {}

  @Get() list() {
    return this.db.stockReceipt.findMany({
      include: { items: { include: { product: { select: { id: true, name: true, unit: true } }, unit: true } } },
      orderBy: { createdAt: 'desc' }, take: 100,
    });
  }

  @Get(':id') async get(@Param('id') id: string) {
    const row = await this.db.stockReceipt.findUnique({
      where: { id },
      include: { items: { include: { product: { select: { id: true, name: true, unit: true } }, unit: true } } },
    });
    if (!row) throw new NotFoundException();
    return row;
  }

  @Post() async create(@Body() b: any, @Req() req: any) {
    const reference = text(b?.reference, 80);
    const supplierName = text(b?.supplierName, 160);
    const notes = typeof b?.notes === 'string' ? b.notes.slice(0, 1000) : '';
    if (!Array.isArray(b?.items) || !b.items.length || b.items.length > 200) throw new BadRequestException('Receipt requires 1-200 items');

    const seen = new Set<string>();
    const requested = b.items.map((x: any) => {
      const productId = text(x?.productId, 100);
      const quantity = int(x?.quantity, 1, 1000000);
      const unitCost = int(x?.unitCost, 0, 2147483647);
      const unitId = x?.unitId === undefined || x?.unitId === null || x?.unitId === '' ? null : text(x.unitId, 100);
      const key = productId + ':' + (unitId ?? 'base');
      if (seen.has(key)) throw new BadRequestException('Duplicate product and unit line');
      seen.add(key);
      return { productId, quantity, unitCost, requestedUnitId: unitId };
    });

    try {
      return await this.db.$transaction(async tx => {
        const productIds = [...new Set(requested.map((x: any) => x.productId))];
        const products = await tx.product.findMany({ where: { id: { in: productIds }, active: true }, select: { id: true } });
        if (products.length !== productIds.length) throw new BadRequestException('Product missing or inactive');

        const items = [];
        for (const line of requested) {
          const unit = line.requestedUnitId
            ? await tx.productUnit.findFirst({ where: { id: line.requestedUnitId, productId: line.productId, active: true, isPurchasable: true } })
            : await tx.productUnit.findFirst({ where: { productId: line.productId, isBaseUnit: true, active: true, isPurchasable: true } });
          if (!unit) throw new BadRequestException('Purchase unit missing or inactive: ' + line.productId);
          let baseQuantity: number;
          try { baseQuantity = toBaseQuantity(line.quantity, unit.conversionRate); }
          catch { throw new BadRequestException('Invalid converted receipt quantity'); }
          items.push({
            productId: line.productId, quantity: line.quantity, unitCost: line.unitCost,
            unitId: unit.id, unitNameAtReceipt: unit.name,
            conversionRateAtReceipt: unit.conversionRate, baseQuantity,
          });
        }

        const receipt = await tx.stockReceipt.create({
          data: { reference, supplierName, notes, createdBy: req.staff.id, items: { create: items } },
          include: { items: { include: { unit: true } } },
        });
        await tx.auditLog.create({ data: { staffId: req.staff.id, action: 'STOCK_RECEIPT_DRAFT:' + receipt.id } });
        return receipt;
      });
    } catch (e: any) {
      if (e.code === 'P2002') throw new ConflictException('Receipt reference already exists');
      throw e;
    }
  }

  @Post(':id/confirm') async confirm(@Param('id') id: string, @Req() req: any) {
    try {
      return await this.db.$transaction(async tx => {
        const receipt = await tx.stockReceipt.findUnique({ where: { id }, include: { items: true } });
        if (!receipt) throw new NotFoundException();
        if (receipt.status !== 'DRAFT') throw new ConflictException('Receipt already processed');
        const changed = await tx.stockReceipt.updateMany({ where: { id, status: 'DRAFT' }, data: { status: 'CONFIRMED', confirmedAt: new Date() } });
        if (changed.count !== 1) throw new ConflictException('Receipt already processed');

        for (const line of receipt.items) {
          const unit = line.unitId
            ? await tx.productUnit.findUnique({ where: { id: line.unitId } })
            : await tx.productUnit.findFirst({ where: { productId: line.productId, isBaseUnit: true } });
          if (!unit || !line.conversionRateAtReceipt) throw new ConflictException('Receipt unit snapshot is missing');
          const baseQuantity = line.baseQuantity ?? toBaseQuantity(line.quantity, line.conversionRateAtReceipt);
          const current = await tx.inventory.findUnique({ where: { productId: line.productId }, include: { product: { select: { costPrice: true, costKnown: true } } } });
          if (!current || current.quantity > 2147483647 - baseQuantity) throw new ConflictException('Inventory missing or quantity overflow: ' + line.productId);
          const nextQuantity = current.quantity + baseQuantity;
          const nextCost = current.quantity === 0
            ? Math.floor((line.unitCost + Math.floor(line.conversionRateAtReceipt / 2)) / line.conversionRateAtReceipt)
            : current.product.costKnown
              ? weightedAverageBaseCost(current.quantity, current.product.costPrice, line.quantity, line.unitCost, line.conversionRateAtReceipt)
              : current.product.costPrice;
          const nextPrice = nextCost > 0 ? retailPriceFromCost(nextCost) : undefined;

          await tx.inventory.update({ where: { productId: line.productId }, data: { quantity: nextQuantity } });
          if (current.quantity === 0 || current.product.costKnown) {
            await tx.product.update({ where: { id: line.productId }, data: { costPrice: nextCost, costKnown: true, ...(nextPrice !== undefined ? { price: nextPrice } : {}) } });
            if (nextPrice !== undefined) {
              await tx.productUnit.updateMany({ where: { productId: line.productId, isBaseUnit: true }, data: { price: nextPrice } });
            }
          }
          await tx.stockMovement.create({
            data: { productId: line.productId, delta: baseQuantity, reason: 'Phiếu nhập ' + receipt.reference + ' (' + line.quantity + ' ' + (line.unitNameAtReceipt ?? unit.name) + ')', staffId: req.staff.id, receiptId: id },
          });
        }
        await tx.auditLog.create({ data: { staffId: req.staff.id, action: 'STOCK_RECEIPT_CONFIRM:' + id } });
        return tx.stockReceipt.findUnique({ where: { id }, include: { items: { include: { unit: true } } } });
      }, { isolationLevel: 'Serializable' });
    } catch (e: any) {
      if (e?.code === 'P2034') throw new ConflictException('Kho vừa thay đổi khi xác nhận phiếu nhập. Hãy tải lại và xác nhận lại.');
      throw e;
    }
  }
}
