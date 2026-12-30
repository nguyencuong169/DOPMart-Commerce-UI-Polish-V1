import { BadRequestException, Body, ConflictException, Controller, Get, Header, Patch, Req, UseGuards } from '@nestjs/common';
import { RequireRoles, StaffGuard } from './auth';
import { PrismaService } from './prisma.service';

const designs = ['ai-snack-finder', 'smart-recovery', 'missing-snack', 'lac-quay'] as const;
const defaultSettings = { notFoundDesign: 'lac-quay', revision: 1 };
const select = { notFoundDesign: true, revision: true } as const;

export function validateNotFoundSetting(raw: unknown) {
  const input = raw as Record<string, unknown> | null;
  if (!input || typeof input.notFoundDesign !== 'string' ||
    !designs.some(design => design === input.notFoundDesign) ||
    typeof input.revision !== 'number' || !Number.isSafeInteger(input.revision) ||
    input.revision < 1 || input.revision >= 2147483647) {
    throw new BadRequestException('Mẫu 404 hoặc phiên bản cài đặt không hợp lệ.');
  }
  return { notFoundDesign: input.notFoundDesign, revision: input.revision };
}

@Controller('storefront/settings')
export class StorefrontSettingsController {
  constructor(private readonly db: PrismaService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  async settings() {
    const row = await this.db.storefrontSettings.findUnique({ where: { id: 1 }, select: { notFoundDesign: true } });
    return { notFoundDesign: row?.notFoundDesign ?? defaultSettings.notFoundDesign };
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
      // The revision guards overlapping saves. A retry after a lost response
      // may confirm the already persisted selection without another mutation.
      const changed = await tx.storefrontSettings.updateMany({
        where: { id: 1, revision: selection.revision, notFoundDesign: { not: selection.notFoundDesign } },
        data: { notFoundDesign: selection.notFoundDesign, revision: { increment: 1 } },
      });
      const current = await tx.storefrontSettings.findUniqueOrThrow({ where: { id: 1 }, select });
      if (!changed.count && current.notFoundDesign !== selection.notFoundDesign) {
        throw new ConflictException({ code: 'STOREFRONT_SETTINGS_CHANGED', message: 'Cài đặt đã thay đổi ở phiên khác. Tải lại trước khi lưu.' });
      }
      if (changed.count) {
        await tx.auditLog.create({ data: { staffId: req.staff.id, action: 'STOREFRONT_404:' + selection.notFoundDesign } });
      }
      return current;
    });
  }
}
