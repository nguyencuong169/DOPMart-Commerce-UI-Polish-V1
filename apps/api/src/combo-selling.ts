import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { PrismaService } from './prisma.service';
import { comboInclude } from './combo-offers';
import { resolveSaleUnit, type SellableProduct } from './sale-unit';

export type ComboSellingStatus = 'active' | 'paused';

const priceMismatch = 'Giá combo không khớp tổng giá sau khi áp dụng % giảm từng sản phẩm';
type ConfiguredLine = { qty: number; discountPct?: number | null; product: SellableProduct };

export function assertConfiguredComboPrice(lines: ConfiguredLine[], price: number, message = priceMismatch) {
  if (!lines.length || lines.some(line => line.discountPct == null)) return;
  const configuredPrice = lines.reduce((sum, line) =>
    sum + Math.round(resolveSaleUnit(line.product)!.price * line.qty * (100 - line.discountPct!) / 100), 0);
  if (configuredPrice !== price) throw new BadRequestException(message);
}

export function readComboSellingStatus(data: unknown, allowOldClient = false): ComboSellingStatus | undefined {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return;
  const values = data as Record<string, unknown>;
  const keys = Object.keys(values);
  if (!('status' in values) || keys.some(key => key !== 'status' && !(allowOldClient && key === 'isActive' && values.isActive === true))) return;
  if (values.status === 'active' || values.status === 'paused') return values.status;
}

/**
 * Switching sales on/off never writes price, quantity sold, stock, or the archive flag.
 * Only enabling requires the current explicit price to match; an operator must always
 * be able to stop an offer after a component price changes.
 */
export async function setComboSellingStatus(db: PrismaService, id: string, status: ComboSellingStatus) {
  try {
    return await db.$transaction(async tx => {
      if (status === 'active') {
        const current = await tx.combo.findUnique({
          where: { id, isActive: true },
          include: comboInclude,
        });
        if (!current) throw new NotFoundException('Combo không tồn tại hoặc đã lưu trữ');
        if (current.startDate && current.endDate && current.startDate > current.endDate) {
          throw new BadRequestException('Khoảng ngày bán không hợp lệ. Sửa lịch bán trước khi bật lại.');
        }
        assertConfiguredComboPrice(current.items, current.comboPrice,
          'Giá SKU thành phần đã thay đổi. Mở Sửa ở trang Combo bán, kiểm tra giá rồi bật bán lại.');
      }

      // isActive=false also represents archived rows. Neither state can be inferred
      // from an old status label; this endpoint cannot revive any inactive record.
      const result = await tx.combo.updateMany({ where: { id, isActive: true }, data: { status } });
      if (!result.count) throw new NotFoundException('Combo không tồn tại hoặc đã lưu trữ');
      return tx.combo.findUniqueOrThrow({ where: { id }, include: comboInclude });
    }, { isolationLevel: 'Serializable' });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
      throw new ConflictException('Combo vừa thay đổi. Hãy tải lại danh sách rồi thử lại.');
    }
    throw error;
  }
}
