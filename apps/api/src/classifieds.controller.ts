import { BadRequestException, Body, ConflictException, Controller, Get, Header, Headers, NotFoundException, Param, Patch, Post, UnauthorizedException, UseGuards, Query } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from './prisma.service';
import { digest } from './security';
import { RequireRoles, StaffGuard } from './auth';
import { classifiedDraft, classifiedExpiry, classifiedMutationVersion, classifiedReason, classifiedRequestId, isClassifiedActive } from './classifieds-domain';

const read = <T>(fn: () => T): T => { try { return fn(); } catch { throw new BadRequestException('Invalid classifieds data'); } };
const activeWhere = (now: Date): Prisma.ClassifiedPostWhereInput => ({ deletedAt: null, endedAt: null, expiresAt: { gt: now } });
const publicSelect = { id: true, ownerId: true, type: true, title: true, body: true, contact: true, createdAt: true, expiresAt: true, endedAt: true, deletedAt: true, version: true } as const;
type Record = Prisma.ClassifiedPostGetPayload<{ select: typeof publicSelect }>;
function view(row: Record, actor: string, now: Date) {
  return {
    id: row.id, own: row.ownerId === actor, type: row.type, title: row.title, body: row.body, contact: row.contact,
    created: row.createdAt.getTime(), until: row.expiresAt.getTime(), ended: !!row.endedAt,
    expired: !isClassifiedActive(row, now), version: row.version,
  };
}

@Controller('commerce/classifieds')
export class ClassifiedsController {
  constructor(private readonly db: PrismaService) {}

  // Same opaque customer-session contract as CommerceController; no client-supplied owner.
  private async actor(header?: string) {
    if (!header?.startsWith('Bearer ') || header.length > 200) throw new UnauthorizedException();
    const session = await this.db.customerSession.findUnique({ where: { hash: digest(header.slice(7)) } });
    if (!session || session.expiresAt <= new Date()) throw new UnauthorizedException();
    return session.customerId;
  }

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async list(@Headers('authorization') header?: string) {
    const actor = await this.actor(header), now = new Date();
    return this.db.$transaction(async tx => {
      const visible = await tx.classifiedPost.findMany({
        where: { ...activeWhere(now), reports: { none: { reporterId: actor, hiddenAt: { not: null } } } },
        select: publicSelect, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      });
      const mine = await tx.classifiedPost.findMany({
        where: { ownerId: actor, deletedAt: null }, select: publicSelect,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      });
      const hiddenCount = await tx.classifiedReport.count({ where: { reporterId: actor, hiddenAt: { not: null }, post: activeWhere(now) } });
      return { entries: visible.map(row => view(row, actor, now)), mine: mine.map(row => view(row, actor, now)), hiddenCount };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  }

  @Post()
  async create(@Headers('authorization') header: string, @Body() body: unknown) {
    const ownerId = await this.actor(header);
    const draft = read(() => classifiedDraft(body, true)), requestId = read(() => classifiedRequestId(body));
    const now = new Date();
    // Retry with the original key never creates a second listing (including after soft deletion).
    const row = await this.db.$transaction(async tx => {
      await tx.classifiedPost.createMany({ data: { ...draft, ownerId, requestId, createdAt: now, expiresAt: classifiedExpiry(now) }, skipDuplicates: true });
      return tx.classifiedPost.findUniqueOrThrow({ where: { ownerId_requestId: { ownerId, requestId } } });
    });
    if (row.deletedAt || row.type !== draft.type || row.title !== draft.title || row.body !== draft.body || row.contact !== draft.contact)
      throw new ConflictException('Request already used; refresh classifieds');
    return view(row, ownerId, now);
  }

  @Patch(':id')
  async edit(@Headers('authorization') header: string, @Param('id') id: string, @Body() body: unknown) {
    const actor = await this.actor(header), draft = read(() => classifiedDraft(body, false));
    return this.mutate(actor, id, read(() => classifiedMutationVersion(body, true)), 'edit', draft);
  }
  @Post(':id/finish')
  async finish(@Headers('authorization') header: string, @Param('id') id: string, @Body() body: unknown) {
    return this.mutate(await this.actor(header), id, read(() => classifiedMutationVersion(body)), 'finish');
  }
  @Post(':id/renew')
  async renew(@Headers('authorization') header: string, @Param('id') id: string, @Body() body: unknown) {
    return this.mutate(await this.actor(header), id, read(() => classifiedMutationVersion(body)), 'renew');
  }
  @Post(':id/delete')
  async remove(@Headers('authorization') header: string, @Param('id') id: string, @Body() body: unknown) {
    return this.mutate(await this.actor(header), id, read(() => classifiedMutationVersion(body)), 'delete');
  }
  private async mutate(actor: string, id: string, version: number, action: 'edit'|'finish'|'renew'|'delete', draft?: ReturnType<typeof classifiedDraft>) {
    const now = new Date();
    const base = { id, ownerId: actor, deletedAt: null, version };
    const condition = action === 'finish' ? activeWhere(now) : action === 'renew'
      ? { OR: [{ endedAt: { not: null } }, { expiresAt: { lte: now } }] } : {};
    const data = action === 'finish' ? { endedAt: now } : action === 'renew' ? { endedAt: null, expiresAt: classifiedExpiry(now) }
      : action === 'delete' ? { deletedAt: now } : draft!;
    const result = await this.db.classifiedPost.updateMany({
      where: { ...base, ...condition }, data: { ...data, version: { increment: 1 } },
    });
    if (!result.count) {
      const owned = await this.db.classifiedPost.findFirst({ where: { id, ownerId: actor, deletedAt: null }, select: { id: true } });
      if (!owned) throw new NotFoundException('Listing not found');
      throw new ConflictException('Listing changed or action no longer available');
    }
    return { ok: true };
  }

  @Post(':id/report')
  async report(@Headers('authorization') header: string, @Param('id') postId: string, @Body() body: unknown) {
    const reporterId = await this.actor(header), reason = read(() => classifiedReason(body)), now = new Date();
    await this.db.$transaction(async tx => {
      const post = await tx.classifiedPost.findFirst({ where: { id: postId, ownerId: { not: reporterId }, ...activeWhere(now) }, select: { id: true } });
      if (!post) throw new NotFoundException('Listing not found');
      // Keep the first report as evidence. Restore clears only the reporter's hide flag.
      await tx.classifiedReport.createMany({ data: { postId, reporterId, reason, createdAt: now, hiddenAt: now }, skipDuplicates: true });
      await tx.classifiedReport.updateMany({ where: { postId, reporterId }, data: { hiddenAt: now } });
    });
    return { ok: true };
  }

  @Post('restore')
  async restore(@Headers('authorization') header: string) {
    const reporterId = await this.actor(header);
    await this.db.classifiedReport.updateMany({ where: { reporterId, hiddenAt: { not: null } }, data: { hiddenAt: null } });
    return { ok: true };
  }
}

// Reports are persisted and reviewable by authorized management, never exposed to colleagues.
@Controller('admin/classifieds')
@UseGuards(StaffGuard)
export class ClassifiedsAdminController {
  constructor(private readonly db: PrismaService) {}
  @Get('reports')
  @Header('Cache-Control', 'private, no-store')
  @RequireRoles('SUPER_ADMIN', 'STORE_MANAGER')
  reports(@Query('page') page = '1') {
    if (!/^\d{1,6}$/.test(page) || Number(page) < 1) throw new BadRequestException('Invalid page');
    return this.db.classifiedReport.findMany({
      skip: (Number(page) - 1) * 50, take: 50, orderBy: [{ createdAt: 'desc' }, { postId: 'desc' }, { reporterId: 'desc' }],
      select: { postId: true, reporterId: true, reason: true, createdAt: true, post: { select: { title: true, body: true, ownerId: true, deletedAt: true, endedAt: true, expiresAt: true } } },
    });
  }
}
