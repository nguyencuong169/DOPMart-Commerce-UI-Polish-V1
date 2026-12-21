import { resolveSaleUnit } from './sale-unit';
import { Controller, Get, Post, Put, Patch, Delete, Param, Body, NotFoundException, BadRequestException, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { comboAvailable, comboHoursValid, comboAvailabilityReason } from './combo-domain';
import { PrismaService } from './prisma.service';
import { assertConfiguredComboPrice, readComboSellingStatus, setComboSellingStatus } from './combo-selling';
import { StaffGuard, RequireRoles } from './auth';
import { requireAdminManagedStock } from './admin-managed-stock';

const managers = ['SUPER_ADMIN', 'STORE_MANAGER', 'PRODUCT_MANAGER'];

class CreateComboDto {
  name!: string;
  desc?: string;
  items!: { productId: string; qty: number; discountPct?: number }[];
  comboPrice!: number;
  discountPct?: number;
  quantityLimit?: number;
  startDate?: string;
  endDate?: string;
  dailyHours?: string;
  status?: string;
}

class UpdateComboDto {
  name?: string;
  desc?: string;
  status?: string;
  comboPrice?: number;
  discountPct?: number;
  quantityLimit?: number;
  startDate?: string;
  endDate?: string;
  dailyHours?: string;
  isActive?: boolean;
  items?: { productId: string; qty: number; discountPct?: number }[];
}

function validateSchedule(data:CreateComboDto|UpdateComboDto){
 if(data.quantityLimit!==undefined&&(!Number.isSafeInteger(data.quantityLimit)||data.quantityLimit<0||data.quantityLimit>2147483647))throw new BadRequestException('Invalid combo limit');
 if(data.dailyHours!==undefined&&(typeof data.dailyHours!=='string'||(data.dailyHours.trim()&&!comboHoursValid(data.dailyHours))))throw new BadRequestException('Invalid daily hours');
 for(const d of [data.startDate,data.endDate])if(d!==undefined&&(typeof d!=='string'||(d.trim()&&!Number.isFinite(new Date(d).getTime()))))throw new BadRequestException('Invalid combo dates');
 if(data.startDate&&data.endDate&&new Date(data.startDate)>new Date(data.endDate))throw new BadRequestException('Invalid combo date range');
}

@ApiTags('Combo Admin')
@ApiBearerAuth()
@Controller('admin/combos')
@UseGuards(StaffGuard)
export class ComboAdminController {
  constructor(private readonly db: PrismaService) {}

  @Get()
  @RequireRoles(...managers)
  @ApiOperation({ summary: 'List non-archived combos with items resolved' })
  async list() {
    const combos = await this.db.combo.findMany({
      where: { isActive: true },
      include: {
        items: {
          include: {
            product: { include: { inventory: true, units:{orderBy:[{sortOrder:"asc"},{id:"asc"}]} } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return combos.map((c: any) => this.resolveCombo(c));
  }

  @Get(':id')
  @RequireRoles(...managers)
  @ApiOperation({ summary: 'Get combo by id with items resolved' })
  async detail(@Param('id') id: string) {
    const combo = await this.db.combo.findUnique({
      where: { id },
      include: {
        items: {
          include: {
            product: { include: { inventory: true, units:{orderBy:[{sortOrder:"asc"},{id:"asc"}]} } },
          },
        },
      },
    });
    if (!combo) throw new NotFoundException('Combo not found');
    return this.resolveCombo(combo);
  }

  @Post()
  @RequireRoles(...managers)
  @ApiOperation({ summary: 'Create new combo' })
  async create(@Body() data: CreateComboDto) {
    const { name, desc, items, comboPrice, discountPct, quantityLimit, startDate, endDate, dailyHours, status } = data;
    if(typeof name!=='string'||!name.trim()||name.trim().length>200)throw new BadRequestException('Tên Combo không hợp lệ');
    if(desc!==undefined&&(typeof desc!=='string'||desc.length>2000))throw new BadRequestException('Mô tả Combo không hợp lệ');
    if(status!==undefined&&!['active','paused'].includes(status))throw new BadRequestException('Trạng thái Combo không hợp lệ');
    if(discountPct!==undefined&&(!Number.isSafeInteger(discountPct)||discountPct<0||discountPct>100))throw new BadRequestException('Mức giảm Combo không hợp lệ');
    validateSchedule(data);


    if (!Array.isArray(items) || items.length < 2 || items.length > 100 || items.some(i=>!i || typeof i.productId!=='string' || !Number.isSafeInteger(i.qty) || i.qty<1 || i.qty>99 || (i.discountPct!==undefined&&(!Number.isInteger(i.discountPct)||i.discountPct<0||i.discountPct>100)))) {
      throw new BadRequestException('Combo cần ít nhất 2 sản phẩm');
    }

    const productIds = items.map((i) => i.productId);
    const uniqueIds = new Set(productIds);
    if (productIds.length !== uniqueIds.size) {
      throw new BadRequestException('Sản phẩm trong combo không được trùng lặp');
    }

    for (const item of items) {
      await requireAdminManagedStock(this.db, item.productId);
      const product = await this.db.product.findUnique({ where: { id: item.productId }, include:{units:{orderBy:[{sortOrder:"asc"},{id:"asc"}]}} });
      if (!product) throw new BadRequestException(`Sản phẩm ${item.productId} không tồn tại`);
      if (!product.active || product.category==='combo') throw new BadRequestException(`Sản phẩm ${product.name} không hoạt động`);
    }

    if (items.every(item => item.discountPct !== undefined)) {
      let calculated = 0;
      for (const item of items) {
        const product = await this.db.product.findUniqueOrThrow({ where: { id: item.productId }, include:{units:{orderBy:[{sortOrder:"asc"},{id:"asc"}]}} });
        calculated += Math.round(resolveSaleUnit(product)!.price * item.qty * (100 - item.discountPct!) / 100);
      }
      if (calculated !== comboPrice) throw new BadRequestException('Giá combo không khớp tổng giá sau khi áp dụng % giảm từng sản phẩm');
    }
    if (!Number.isSafeInteger(comboPrice) || comboPrice <= 0 || comboPrice > 2_000_000_000) throw new BadRequestException('Giá combo phải lớn hơn 0');

    const combo = await this.db.$transaction(async tx => {
      await tx.$queryRaw`SELECT 1::int AS locked FROM pg_advisory_xact_lock(742019, 2)`;
      const existing = await tx.combo.findMany({where:{code:{startsWith:'COMBO-ID'}},select:{code:true}});
      let max=0n;
      for(const row of existing){const match=/^COMBO-ID(\d+)$/.exec(row.code);if(match){const n=BigInt(match[1]);if(n>max)max=n;}}
      const code='COMBO-ID'+String(max+1n).padStart(2,'0');
      return tx.combo.create({
      data: {
        code,
        name: name.trim(),
        desc,
        status: status || 'active',
        comboPrice,
        discountPct: discountPct || 0,
        quantityLimit: quantityLimit || 0,
        startDate: startDate ? new Date(startDate) : null,
        endDate: endDate ? new Date(endDate) : null,
        dailyHours,
        items: {
          create: items.map((item) => ({
            productId: item.productId,
            qty: item.qty || 1,
            discountPct: item.discountPct ?? null,
          })),
        },
      },
      include: {
        items: { include: { product: { include: { inventory: true, units:{orderBy:[{sortOrder:"asc"},{id:"asc"}]} } } } },
      },
      });
    });

    return this.resolveCombo(combo);
  }

  @Patch(':id/selling-status')
  @RequireRoles(...managers)
  @ApiOperation({ summary: 'Enable or pause selling without modifying combo configuration' })
  async updateSellingStatus(@Param('id') id: string, @Body() data: unknown) {
    const status = readComboSellingStatus(data);
    if (!status) throw new BadRequestException('Chỉ chấp nhận trạng thái bán active hoặc paused');
    return this.resolveCombo(await setComboSellingStatus(this.db, id, status));
  }

  @Put(':id')
  @RequireRoles(...managers)
  @ApiOperation({ summary: 'Update combo' })
  async update(@Param('id') id: string, @Body() data: UpdateComboDto) {
    const status = readComboSellingStatus(data, true);
    if (status) return this.resolveCombo(await setComboSellingStatus(this.db, id, status));
    const existing = await this.db.combo.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Combo not found');
    if (!existing.isActive && data.isActive === true) {
      throw new NotFoundException('Combo không tồn tại hoặc đã lưu trữ');
    }


    validateSchedule(data);
    if(data.name!==undefined&&(typeof data.name!=='string'||!data.name.trim()||data.name.trim().length>200))throw new BadRequestException('Tên Combo không hợp lệ');
    if(data.desc!==undefined&&(typeof data.desc!=='string'||data.desc.length>2000))throw new BadRequestException('Mô tả Combo không hợp lệ');
    if(data.status!==undefined&&!['active','paused'].includes(data.status))throw new BadRequestException('Trạng thái Combo không hợp lệ');
    if(data.discountPct!==undefined&&(!Number.isSafeInteger(data.discountPct)||data.discountPct<0||data.discountPct>100))throw new BadRequestException('Mức giảm Combo không hợp lệ');
    if(data.isActive!==undefined&&typeof data.isActive!=='boolean')throw new BadRequestException('Cờ hoạt động Combo không hợp lệ');
    const effectiveStart=data.startDate!==undefined?(data.startDate?new Date(data.startDate):null):existing.startDate;
    const effectiveEnd=data.endDate!==undefined?(data.endDate?new Date(data.endDate):null):existing.endDate;
    if(effectiveStart&&effectiveEnd&&effectiveStart>effectiveEnd)throw new BadRequestException('Invalid combo date range');
    if (data.comboPrice!==undefined && (!Number.isSafeInteger(data.comboPrice)||data.comboPrice<=0||data.comboPrice>2_000_000_000)) throw new BadRequestException('Invalid combo price');
    if (data.items) {
      if (!Array.isArray(data.items) || data.items.length < 2 || data.items.length > 100 || data.items.some(i=>!i || typeof i.productId!=='string' || !Number.isSafeInteger(i.qty) || i.qty<1 || i.qty>99 || (i.discountPct!==undefined&&(!Number.isInteger(i.discountPct)||i.discountPct<0||i.discountPct>100)))) {
        throw new BadRequestException('Combo cần ít nhất 2 sản phẩm');
      }
      const productIds = data.items.map((i) => i.productId);
      const uniqueIds = new Set(productIds);
      if (productIds.length !== uniqueIds.size) {
        throw new BadRequestException('Sản phẩm trong combo không được trùng lặp');
      }
      for (const item of data.items) {
        const product = await this.db.product.findUnique({ where: { id: item.productId }, include:{units:{orderBy:[{sortOrder:"asc"},{id:"asc"}]}} });
        if (!product || !product.active || product.category==='combo') throw new BadRequestException(`Sản phẩm ${item.productId} không khả dụng`);
      }

    }

    // Metadata and schedule edits must not revalidate published prices against today's catalog.
    if (data.items !== undefined || data.comboPrice !== undefined || data.status === 'active' || data.isActive === true) {
      const effectiveItems = data.items ?? await this.db.comboItem.findMany({
        where: { comboId: id }, select: { productId: true, qty: true, discountPct: true },
      });
      for (const { productId } of effectiveItems) await requireAdminManagedStock(this.db, productId);
      if (effectiveItems.length && effectiveItems.every(item => item.discountPct != null)) {
        const configuredItems = await Promise.all(effectiveItems.map(async item => ({
          ...item,
          product: await this.db.product.findUniqueOrThrow({
            where: { id: item.productId },
            include: { units: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] } },
          }),
        })));
        assertConfiguredComboPrice(configuredItems, data.comboPrice ?? existing.comboPrice);
      }
    }

    const combo = await this.db.combo.update({
      where: { id },
      data: {
        name: data.name!==undefined?data.name.trim():undefined,
        desc: data.desc,
        status: data.status,
        comboPrice: data.comboPrice,
        discountPct: data.discountPct,
        quantityLimit: data.quantityLimit,
        startDate: data.startDate !== undefined ? (data.startDate ? new Date(data.startDate) : null) : undefined,
        endDate: data.endDate !== undefined ? (data.endDate ? new Date(data.endDate) : null) : undefined,
        dailyHours: data.dailyHours,
        isActive: data.isActive,
        items: data.items ? {
          deleteMany: {},
          create: data.items.map((item) => ({
            productId: item.productId,
            qty: item.qty || 1,
            discountPct: item.discountPct ?? null,
          })),
        } : undefined,
      },
      include: {
        items: { include: { product: { include: { inventory: true, units:{orderBy:[{sortOrder:"asc"},{id:"asc"}]} } } } },
      },
    });

    return this.resolveCombo(combo);
  }

  @Delete(':id')
  @RequireRoles(...managers)
  @ApiOperation({ summary: 'Delete combo (soft delete: isActive=false)' })
  async delete(@Param('id') id: string) {
    const existing = await this.db.combo.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Combo not found');
    await this.db.combo.update({ where: { id }, data: { isActive: false } });
    return { success: true };
  }

  private resolveCombo(combo: any) {
    const itemsResolved = combo.items.map((item: any) => {
      const product = item.product;
      const qty = item.qty;
      const sale=resolveSaleUnit(product)!;
      const retailPrice = sale.price;
      const lineGross = retailPrice * qty;
      const discountPct = item.discountPct;
      const stock = Math.max(0, (product.inventory?.quantity ?? 0) - (product.inventory?.reservedQuantity ?? 0));
      const maxBundlesBySku = qty > 0 ? Math.floor(stock / (qty * sale.multiplier)) : 0;
      return {
        productId: product.id,
        sku: product.id,
        name: product.name,
        unit: sale.name,
        unitMultiplier:sale.multiplier,
        qty,
        retailPrice,
        costPrice: product.costKnown ? product.costPrice * sale.multiplier : null,
        costKnown: Boolean(product.costKnown),
        lineGross,
        lineCost: product.costKnown ? product.costPrice * sale.multiplier * qty : null,
        discountPct,
        lineDiscount: discountPct === null || discountPct === undefined ? 0 : Math.round(lineGross * discountPct / 100),
        lineNet: discountPct === null || discountPct === undefined ? lineGross : lineGross - Math.round(lineGross * discountPct / 100),
        maxBundlesBySku,
        imagePath: sale.imagePath ?? product.imagePath,
      };
    });

    const totalRetail = itemsResolved.reduce((s: number, x: any) => s + x.lineGross, 0);
    const explicitDiscounts = itemsResolved.every((x: any) => x.discountPct !== null && x.discountPct !== undefined);
    const totalDiscount = Math.max(0, totalRetail - combo.comboPrice);
    const allocationWeights = itemsResolved.map((item: any) =>
      explicitDiscounts ? item.lineNet : item.lineGross,
    );
    const allocationBase = allocationWeights.reduce((sum: number, weight: number) => sum + weight, 0);
    let allocatedSum = 0;
    const lines = itemsResolved.map((item: any, idx: number) => {
      const lineNet = idx === itemsResolved.length - 1
        ? combo.comboPrice - allocatedSum
        : Number(BigInt(combo.comboPrice) * BigInt(allocationWeights[idx] || (allocationBase ? 0 : 1)) / BigInt(allocationBase || itemsResolved.length));
      allocatedSum += lineNet;
      return { ...item, lineNet, lineDiscount: item.lineGross - lineNet };
    });

    const savePct = totalRetail > 0 ? Math.round((totalDiscount / totalRetail) * 100) : 0;
    const availableSets = comboAvailable(combo);

    return {
      ...combo,
      itemsResolved: lines,
      totalRetail,
      totalDiscount,
      savePct,
      availableSets,
      availabilityReason: comboAvailabilityReason(combo),
      quantityRemaining: combo.quantityLimit > 0 ? Math.max(0, combo.quantityLimit - combo.quantitySold) : availableSets,
    };
  }
}