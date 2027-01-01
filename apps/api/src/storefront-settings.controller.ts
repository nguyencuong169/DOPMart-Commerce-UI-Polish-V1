import { BadRequestException, Body, ConflictException, Controller, Get, Header, Patch, Req, UseGuards } from '@nestjs/common';
import { RequireRoles, StaffGuard } from './auth';
import { PrismaService } from './prisma.service';

const designs = ['ai-snack-finder', 'smart-recovery', 'missing-snack', 'lac-quay'] as const;
const concepts = ['break-club', 'hero-arena'] as const;
const defaultSettings = { notFoundDesign: 'lac-quay', giftConcept: 'break-club', revision: 1 };
const select = { notFoundDesign: true, giftConcept: true, revision: true } as const;

export function validateNotFoundSetting(raw: unknown) {
  const input = raw as Record<string, unknown> | null;
  if (!input || typeof input.notFoundDesign !== 'string' ||
    !designs.some(design => design === input.notFoundDesign) ||
    (input.giftConcept !== undefined && !concepts.some(concept => concept === input.giftConcept)) ||
    typeof input.revision !== 'number' || !Number.isSafeInteger(input.revision) ||
    input.revision < 1 || input.revision >= 2147483647) {
    throw new BadRequestException('Mẫu 404, concept thẻ hoặc phiên bản cài đặt không hợp lệ.');
  }
  return { notFoundDesign: input.notFoundDesign, giftConcept: input.giftConcept as string | undefined, revision: input.revision };
}

@Controller('storefront/settings')
export class StorefrontSettingsController {
  constructor(private readonly db: PrismaService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  async settings() {
    const row = await this.db.storefrontSettings.findUnique({ where: { id: 1 }, select: { notFoundDesign: true, giftConcept: true } });
    return { notFoundDesign: row?.notFoundDesign ?? defaultSettings.notFoundDesign, giftConcept: row?.giftConcept ?? defaultSettings.giftConcept };
  }
}

@Controller('admin/storefront-settings')
@UseGuards(StaffGuard)
@RequireRoles('SUPER_ADMIN')
export class StorefrontSettingsAdminController {
  constructor(private readonly db: PrismaService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async settings() {
    return await this.db.storefrontSettings.findUnique({ where: { id: 1 }, select }) ?? defaultSettings;
  }

  @Patch()
  async update(@Req() req: { staff: { id: string } }, @Body() raw: unknown) {
    const selection = validateNotFoundSetting(raw);
    return this.db.$transaction(async tx => {
      await tx.storefrontSettings.createMany({ data: { id: 1 }, skipDuplicates: true });
      const before = await tx.storefrontSettings.findUniqueOrThrow({ where: { id: 1 }, select });
      const desired = { notFoundDesign: selection.notFoundDesign, ...(selection.giftConcept !== undefined ? { giftConcept: selection.giftConcept } : {}) };
      const matches = (row: typeof before) => row.notFoundDesign === desired.notFoundDesign &&
        (desired.giftConcept === undefined || row.giftConcept === desired.giftConcept);
      if (matches(before)) return before;
      const changed = await tx.storefrontSettings.updateMany({
        where: { id: 1, revision: selection.revision },
        data: { ...desired, revision: { increment: 1 } },
      });
      const current = await tx.storefrontSettings.findUniqueOrThrow({ where: { id: 1 }, select });
      if (!changed.count && !matches(current)) {
        throw new ConflictException({ code: 'STOREFRONT_SETTINGS_CHANGED', message: 'Cài đặt đã thay đổi ở phiên khác. Tải lại trước khi lưu.' });
      }
      if (changed.count) {
        if (before.notFoundDesign !== current.notFoundDesign)
          await tx.auditLog.create({ data: { staffId: req.staff.id, action: 'STOREFRONT_404:' + current.notFoundDesign } });
        if (before.giftConcept !== current.giftConcept)
          await tx.auditLog.create({ data: { staffId: req.staff.id, action: 'STOREFRONT_GIFT:' + current.giftConcept } });
      }
      return current;
    });
  }
}
