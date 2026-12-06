import { Controller, Get, Post, Put, Delete, Param, Body, NotFoundException, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { PrismaService } from './prisma.service';

class CreateComboDto {
  code!: string;
  name!: string;
  desc?: string;
  items!: { productId: string; qty: number }[];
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
  items?: { productId: string; qty: number }[];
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
      include: {
        items: {
          include: {
            product: { include: { inventory: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return combos.map(this.resolveCombo);
  }

  @Get(':id')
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
  @ApiOperation({ summary: 'Create new combo' })
  async create(@Body() data: CreateComboDto) {
    const { code, name, desc, items, comboPrice, discountPct, quantityLimit, startDate, endDate, dailyHours, status } = data;

    if (!items || items.length < 2) {
      throw new BadRequestException('Combo cần ít nhất 2 sản phẩm');
    }

    const productIds = items.map(i => i.productId);
    const uniqueIds = new Set(productIds);
    if (productIds.length !== uniqueIds.size) {
      throw new BadRequestException('Sản phẩm trong combo không được trùng lặp');
    }

    for (const item of items) {
      const product = await this.db.product.findUnique({ where: { id: item.productId } });
      if (!product) throw new BadRequestException(`Sản phẩm ${item.productId} không tồn tại`);
      if (!product.active) throw new BadRequestException(`Sản phẩm ${product.name} không hoạt động`);
    }

    if (comboPrice <= 0) throw new BadRequestException('Giá combo phải lớn hơn 0');

    const existing = await this.db.combo.findUnique({ where: { code } });
    if (existing) throw new BadRequestException('Mã combo đã tồn tại');

    const combo = await this.db.combo.create({
      data: {
        code: code.toUpperCase(),
        name,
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
          })),
        },
      },
      include: {
        items: { include: { product: { include: { inventory: true } } } },
      },
    });

    return this.resolveCombo(combo);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update combo' })
  async update(@Param('id') id: string, @Body() data: UpdateComboDto) {
    const existing = await this.db.combo.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Combo not found');

    if (data.items) {
      if (data.items.length < 2) {
        throw new BadRequestException('Combo cần ít nhất 2 sản phẩm');
      }
      const productIds = data.items.map(i => i.productId);
      const uniqueIds = new Set(productIds);
      if (productIds.length !== uniqueIds.size) {
        throw new BadRequestException('Sản phẩm trong combo không được trùng lặp');
      }
      for (const item of data.items) {
        const product = await this.db.product.findUnique({ where: { id: item.productId } });
        if (!product) throw new BadRequestException(`Sản phẩm ${item.productId} không tồn tại`);
      }
      await this.db.comboItem.deleteMany({ where: { comboId: id } });
    }

    const combo = await this.db.combo.update({
      where: { id },
      data: {
        name: data.name,
        desc: data.desc,
        status: data.status,
        comboPrice: data.comboPrice,
        discountPct: data.discountPct,
        quantityLimit: data.quantityLimit,
        startDate: data.startDate ? new Date(data.startDate) : undefined,
        endDate: data.endDate ? new Date(data.endDate) : undefined,
        dailyHours: data.dailyHours,
        isActive: data.isActive,
        items: data.items ? {
          create: data.items.map((item) => ({
            productId: item.productId,
            qty: item.qty || 1,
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
      const costPrice = product.price; 
      const lineGross = retailPrice * qty;
      const lineCost = costPrice * qty;
      const stock = product.inventory?.quantity ?? 0;
      const maxBundlesBySku = qty > 0 ? Math.floor(stock / qty) : 0;
      return {
        productId: product.id,
        sku: product.id,
        name: product.name,
        unit: product.unit,
        qty,
        retailPrice,
        costPrice,
        lineGross,
        lineCost,
        lineDiscount: 0,
        lineNet: lineGross,
        maxBundlesBySku,
        imageData: product.imageData,
        artType: product.artType,
      };
    });

    const totalRetail = itemsResolved.reduce((s: number, x: any) => s + x.lineGross, 0);
    const totalCost = itemsResolved.reduce((s: number, x: any) => s + x.lineCost, 0);
    const totalDiscount = Math.max(0, totalRetail - combo.comboPrice);
    const availableSets = itemsResolved.length
      ? Math.min(...itemsResolved.map((x: any) => x.maxBundlesBySku))
      : 0;

    let allocatedSum = 0;
    const lines = itemsResolved.map((item: any, idx: number) => {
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
      quantityRemaining: Math.max(0, combo.quantityLimit - combo.quantitySold),
    };
  }
}