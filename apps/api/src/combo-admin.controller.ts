import { Controller, Get, Post, Put, Delete, Param, Body, NotFoundException, BadRequestException, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { comboAvailable, comboHoursValid, comboAvailabilityReason } from './combo-domain';
import { PrismaService } from './prisma.service';
import { StaffGuard, RequireRoles } from './auth';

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
  @ApiOperation({ summary: 'List all combos with items resolved' })
  async list() {
    const combos = await this.db.combo.findMany({
      where: { isActive: true },
      include: {
        items: {
          include: {
            product: { include: { inventory: true } },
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
            product: { include: { inventory: true } },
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
      const product = await this.db.product.findUnique({ where: { id: item.productId } });
      if (!product) throw new BadRequestException(`Sản phẩm ${item.productId} không tồn tại`);
      if (!product.active || product.category==='combo') throw new BadRequestException(`Sản phẩm ${product.name} không hoạt động`);
    }

    if (items.every(item => item.discountPct !== undefined)) {
      let calculated = 0;
      for (const item of items) {
        const product = await this.db.product.findUniqueOrThrow({ where: { id: item.productId } });
        calculated += Math.round(product.price * item.qty * (100 - item.discountPct!) / 100);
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
        items: { include: { product: { include: { inventory: true } } } },
      },
      });
    });

    return this.resolveCombo(combo);
  }

  @Put(':id')
  @RequireRoles(...managers)
  @ApiOperation({ summary: 'Update combo' })
  async update(@Param('id') id: string, @Body() data: UpdateComboDto) {
    const existing = await this.db.combo.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Combo not found');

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
        const product = await this.db.product.findUnique({ where: { id: item.productId } });
        if (!product || !product.active || product.category==='combo') throw new BadRequestException(`Sản phẩm ${item.productId} không khả dụng`);
      }

    }

    const effectiveItems = data.items ?? await this.db.comboItem.findMany({where:{comboId:id},select:{productId:true,qty:true,discountPct:true}});
    const effectiveComboPrice = data.comboPrice ?? existing.comboPrice;
    if (effectiveItems.length && effectiveItems.every(item => item.discountPct !== null && item.discountPct !== undefined)) {
      let calculated = 0;
      for (const item of effectiveItems) {
        const product = await this.db.product.findUniqueOrThrow({ where: { id: item.productId } });
        calculated += Math.round(product.price * item.qty * (100 - item.discountPct!) / 100);
      }
      if (calculated !== effectiveComboPrice) {
        throw new BadRequestException('Giá combo không khớp tổng giá sau khi áp dụng % giảm từng sản phẩm');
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
        items: { include: { product: { include: { inventory: true } } } },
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
      const retailPrice = product.price;
      const lineGross = retailPrice * qty;
      const discountPct = item.discountPct;
      const stock = product.inventory?.quantity ?? 0;
      const maxBundlesBySku = qty > 0 ? Math.floor(stock / qty) : 0;
      return {
        productId: product.id,
        sku: product.id,
        name: product.name,
        unit: product.unit,
        qty,
        retailPrice,
        costPrice: product.costKnown ? product.costPrice : null,
        costKnown: Boolean(product.costKnown),
        lineGross,
        lineCost: product.costKnown ? product.costPrice * qty : null,
        discountPct,
        lineDiscount: discountPct === null || discountPct === undefined ? 0 : Math.round(lineGross * discountPct / 100),
        lineNet: discountPct === null || discountPct === undefined ? lineGross : lineGross - Math.round(lineGross * discountPct / 100),
        maxBundlesBySku,
        imageData: product.imageData,
        artType: product.artType,
      };
    });

    const totalRetail = itemsResolved.reduce((s: number, x: any) => s + x.lineGross, 0);
    const explicitDiscounts = itemsResolved.every((x: any) => x.discountPct !== null && x.discountPct !== undefined);
    const totalDiscount = explicitDiscounts
      ? itemsResolved.reduce((n: number, x: any) => n + x.lineDiscount, 0)
      : Math.max(0, totalRetail - combo.comboPrice);
    const availableSets = comboAvailable(combo,new Date(),Number.MAX_SAFE_INTEGER);

    let allocatedSum = 0;
    const lines = itemsResolved.map((item: any, idx: number) => {
      if (explicitDiscounts) return { ...item, lineNet: item.lineGross - item.lineDiscount };
      let lineDiscount = 0;
      if (totalRetail > 0 && totalDiscount > 0) {
        if (idx === itemsResolved.length - 1) {
          lineDiscount = Math.max(0, totalDiscount - allocatedSum);
        } else {
          lineDiscount = Math.round((totalDiscount * item.lineGross) / totalRetail);
          allocatedSum += lineDiscount;
        }
      }
      const lineNet = Math.max(0, item.lineGross - lineDiscount);
      return { ...item, lineDiscount, lineNet };
    });

    const savePct = totalRetail > 0 ? Math.round((totalDiscount / totalRetail) * 100) : 0;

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