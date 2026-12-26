import { comboInclude } from './combo-offers';
import { resolveSaleUnit } from './sale-unit';
import { Controller, Get, Post, Put, Delete, Param, Body, NotFoundException, BadRequestException, ConflictException, UseGuards } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { StaffGuard, RequireRoles } from './auth';
import { comboHoursValid, comboSummary } from './combo-domain';
import { sanitizePublicProduct } from './commerce-domain';
import { PrismaService } from './prisma.service';
import { assertConfiguredComboPrice, readComboSellingStatus, setComboSellingStatus } from './combo-selling';

type ComboPriceProduct = Prisma.ProductGetPayload<{include:{units:true}}>;

class CreateComboDto {
  code!: string;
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

@ApiTags('Combo')
@Controller('combos')
export class ComboController {
  constructor(private readonly db: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'List all combos with items resolved' })
  async list() {
    const combos = await this.db.combo.findMany({
      where: { isActive: true },
      include: comboInclude,
      orderBy: { createdAt: 'desc' },
    });
    return combos.map(c=>this.resolveCombo(c));
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get combo by id with items resolved' })
  async detail(@Param('id') id: string) {
    const combo = await this.db.combo.findUnique({
      where: { id },
      include: comboInclude,
    });
    if (!combo) throw new NotFoundException('Combo not found');
    return this.resolveCombo(combo);
  }

  @Post()
  @UseGuards(StaffGuard)
  @RequireRoles('SUPER_ADMIN','STORE_MANAGER','PRODUCT_MANAGER')
  @ApiOperation({ summary: 'Create new combo' })
  async create(@Body() data: CreateComboDto) {
    const { code, name, desc, items, comboPrice, discountPct, quantityLimit, startDate, endDate, dailyHours, status } = data;
    if(typeof code!=='string'||!code.trim()||code.trim().length>100||typeof name!=='string'||!name.trim()||name.trim().length>200)throw new BadRequestException('Invalid combo name or code');
    validateSchedule(data);
    if(desc!==undefined&&(typeof desc!=='string'||desc.length>2000))throw new BadRequestException('Invalid combo description');
    if(status!==undefined&&!['active','paused'].includes(status))throw new BadRequestException('Invalid combo status');
    if(discountPct!==undefined&&(!Number.isSafeInteger(discountPct)||discountPct<0||discountPct>100))throw new BadRequestException('Invalid combo discount');

    if (!Array.isArray(items) || items.length < 2 || items.length > 100 || items.some(i=>!i || typeof i.productId!=='string' || !Number.isSafeInteger(i.qty) || i.qty<1 || i.qty>99 || (i.discountPct!==undefined&&(!Number.isInteger(i.discountPct)||i.discountPct<0||i.discountPct>100)))) {
      throw new BadRequestException('Combo cần ít nhất 2 sản phẩm');
    }

    const productIds = items.map(i => i.productId);
    const uniqueIds = new Set(productIds);
    if (productIds.length !== uniqueIds.size) {
      throw new BadRequestException('Sản phẩm trong combo không được trùng lặp');
    }

    if (!Number.isSafeInteger(comboPrice) || comboPrice <= 0 || comboPrice > 2_000_000_000) throw new BadRequestException('Giá combo phải lớn hơn 0');
    const normalizedCode = code.trim().toUpperCase();
    try {
      const combo = await this.db.$transaction(async (tx) => {
        const products = await tx.product.findMany({
          where: { id: { in: productIds } },
          include: { units: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] } },
        });
        const productById = new Map(products.map(p => [p.id, p]));
        for (const item of items) {
          const product = productById.get(item.productId);
          if (!product) throw new BadRequestException(`Sản phẩm ${item.productId} không tồn tại`);
          if (!product.active || product.category === 'combo') throw new BadRequestException(`Sản phẩm ${product.name} không hoạt động`);
        }
        if (items.every(item => item.discountPct !== undefined)) {
          let calculated = 0;
          for (const item of items) {
            const product = productById.get(item.productId)!;
            const unit = resolveSaleUnit(product);
            if (!unit) throw new BadRequestException(`Sản phẩm ${product.name} không có quy cách bán hợp lệ`);
            calculated += Math.round(unit.price * item.qty * (100 - item.discountPct!) / 100);
          }
          if (calculated !== comboPrice) throw new BadRequestException('Giá combo không khớp tổng giá sau khi áp dụng % giảm từng sản phẩm');
        }
        const existing = await tx.combo.findUnique({ where: { code: normalizedCode } });
        if (existing) throw new ConflictException('Mã combo đã tồn tại');
        return tx.combo.create({
          data: {
            code: normalizedCode,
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
          include: comboInclude,
        });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      return this.resolveCombo(combo);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') throw new ConflictException('Mã combo đã tồn tại');
        if (error.code === 'P2034') throw new ConflictException('Dữ liệu combo vừa thay đổi, vui lòng thử lại');
      }
      throw error;
    }
  }

  @Put(':id')
  @UseGuards(StaffGuard)
  @RequireRoles('SUPER_ADMIN','STORE_MANAGER','PRODUCT_MANAGER')
  @ApiOperation({ summary: 'Update combo' })
  async update(@Param('id') id: string, @Body() data: UpdateComboDto) {
    const status = readComboSellingStatus(data, true);
    if (status) return this.resolveCombo(await setComboSellingStatus(this.db, id, status));
    validateSchedule(data);
    if(data.name!==undefined&&(typeof data.name!=='string'||!data.name.trim()||data.name.trim().length>200))throw new BadRequestException('Invalid combo name');
    if(data.desc!==undefined&&(typeof data.desc!=='string'||data.desc.length>2000))throw new BadRequestException('Invalid combo description');
    if(data.status!==undefined&&!['active','paused'].includes(data.status))throw new BadRequestException('Invalid combo status');
    if(data.discountPct!==undefined&&(!Number.isSafeInteger(data.discountPct)||data.discountPct<0||data.discountPct>100))throw new BadRequestException('Invalid combo discount');
    if(data.isActive!==undefined&&typeof data.isActive!=='boolean')throw new BadRequestException('Invalid combo active flag');
    if (data.comboPrice!==undefined && (!Number.isSafeInteger(data.comboPrice)||data.comboPrice<=0||data.comboPrice>2_000_000_000)) throw new BadRequestException('Invalid combo price');
    if (data.items) {
      if (!Array.isArray(data.items) || data.items.length < 2 || data.items.length > 100 || data.items.some(i=>!i || typeof i.productId!=='string' || !Number.isSafeInteger(i.qty) || i.qty<1 || i.qty>99 || (i.discountPct!==undefined&&(!Number.isInteger(i.discountPct)||i.discountPct<0||i.discountPct>100)))) {
        throw new BadRequestException('Combo cần ít nhất 2 sản phẩm');
      }
      const productIds = data.items.map(i => i.productId);
      const uniqueIds = new Set(productIds);
      if (productIds.length !== uniqueIds.size) {
        throw new BadRequestException('Sản phẩm trong combo không được trùng lặp');
      }
    }

    try {
      const combo = await this.db.$transaction(async (tx) => {
        const existing = await tx.combo.findUnique({ where: { id } });
        if (!existing) throw new NotFoundException('Combo not found');
        if (!existing.isActive && data.isActive === true) {
          throw new NotFoundException('Combo không tồn tại hoặc đã lưu trữ');
        }
        const effectiveStart=data.startDate!==undefined?(data.startDate?new Date(data.startDate):null):existing.startDate;
        const effectiveEnd=data.endDate!==undefined?(data.endDate?new Date(data.endDate):null):existing.endDate;
        if(effectiveStart&&effectiveEnd&&effectiveStart>effectiveEnd)throw new BadRequestException('Invalid combo date range');

        const productById = new Map<string, ComboPriceProduct>();
        if (data.items) {
          const products = await tx.product.findMany({
            where: { id: { in: data.items.map(i => i.productId) } },
            include: { units: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] } },
          });
          for (const product of products) productById.set(product.id, product);
          for (const item of data.items) {
            const product = productById.get(item.productId);
            if (!product || !product.active || product.category==='combo') throw new BadRequestException(`Sản phẩm ${item.productId} không khả dụng`);
          }
        }

        if (data.items || data.comboPrice !== undefined || data.status === 'active' || data.isActive === true) {
          const effectiveItems = data.items ?? await tx.comboItem.findMany({
            where: { comboId: id }, select: { productId: true, qty: true, discountPct: true },
          });
          if (effectiveItems.length && effectiveItems.every(item => item.discountPct != null)) {
            const missingIds = effectiveItems.map(i => i.productId).filter(pid => !productById.has(pid));
            if (missingIds.length) {
              const extra = await tx.product.findMany({
                where: { id: { in: missingIds } },
                include: { units: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] } },
              });
              for (const p of extra) productById.set(p.id, p);
            }
            const configuredItems = effectiveItems.map(item => {
              const product = productById.get(item.productId);
              if (!product) throw new BadRequestException(`Sản phẩm ${item.productId} không tồn tại`);
              return { ...item, product };
            });
            assertConfiguredComboPrice(configuredItems, data.comboPrice ?? existing.comboPrice);
          }
        }

        return tx.combo.update({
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
          include: comboInclude,
        });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

      return this.resolveCombo(combo);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
        throw new ConflictException('Dữ liệu combo vừa thay đổi, vui lòng thử lại');
      }
      throw error;
    }
  }

  @Delete(':id')
  @UseGuards(StaffGuard)
  @RequireRoles('SUPER_ADMIN','STORE_MANAGER','PRODUCT_MANAGER')
  @ApiOperation({ summary: 'Delete combo (soft delete: isActive=false)' })
  async delete(@Param('id') id: string) {
    const existing = await this.db.combo.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Combo not found');
    await this.db.combo.update({ where: { id }, data: { isActive: false } });
    return { success: true };
  }

  private resolveCombo(combo: Prisma.ComboGetPayload<{include:typeof comboInclude}>) {
    return {
      ...combo,
      ...comboSummary(combo),
      items: combo.items.map(({ product, ...item }) => {
        const { partnerStore: _store, ...publicProduct } = product;
        return { ...item, product: sanitizePublicProduct(publicProduct) };
      }),
    };
  }
}
