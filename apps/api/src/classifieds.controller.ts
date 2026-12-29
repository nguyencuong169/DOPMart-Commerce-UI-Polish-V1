import { createHash, createHmac } from 'node:crypto';
import { BadRequestException, Body, ConflictException, Controller, Get, Header, Headers, NotFoundException, HttpException, HttpStatus, Param, Patch, Post, Req, Res, UnauthorizedException, UploadedFile, UseGuards, UseInterceptors, Query, Injectable, CanActivate, ExecutionContext } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { imageUploadOptions, UploadConcurrencyInterceptor } from './upload-protection';
import { Prisma } from '@prisma/client';
import { PrismaService } from './prisma.service';
import { digest } from './security';
import { RequireRoles, StaffGuard } from './auth';
import { publishCustomerInbox } from './notification-events';
import { CLASSIFIED_IMAGE_MAX_BYTES, ClassifiedImageStorage } from './classified-image-storage';
import { CLASSIFIED_REMOVED_ACTION, CLASSIFIED_RESTORED_ACTION, classifiedReaction, classifiedReactionCounts, classifiedMentions, classifiedMentionRefs, MAX_ACTIVE_CLASSIFIEDS, classifiedLimitReached, classifiedDraft, classifiedExpiry, classifiedStatus, removedByManagement, classifiedMutationVersion, classifiedReason, classifiedRequestId, isClassifiedActive, classifiedCommentBody, classifiedCommentRequestId, classifiedCommentParent, classifiedThreadRoot, MAX_COMMENTS_PER_AUTHOR, MAX_CLASSIFIED_IMAGES, classifiedImageLink, verifyClassifiedImageLink } from './classifieds-domain';

/** The office board is small; cap each list so one noisy week cannot make the feed heavy. */
const FEED_LIMIT = 150;
/** A thread shows its newest replies, oldest first. */
const THREAD_LIMIT = 200;
const read = <T>(fn: () => T): T => { try { return fn(); } catch { throw new BadRequestException('Invalid classifieds data'); } };
const activeWhere = (now: Date): Prisma.ClassifiedPostWhereInput => ({ deletedAt: null, endedAt: null, expiresAt: { gt: now } });
const visibleWhere = (actor: string, now: Date): Prisma.ClassifiedPostWhereInput => ({
  ...activeWhere(now), reports: { none: { reporterId: actor, hiddenAt: { not: null } } },
});
const readableWhere = (actor: string, now: Date): Prisma.ClassifiedPostWhereInput => ({
  deletedAt: null, OR: [{ ownerId: actor }, visibleWhere(actor, now)],
});
// Every mutation of a listing or its children shares this transaction lock across API processes.
async function lockPost(tx: Prisma.TransactionClient, postId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'classified-post:' + postId}))`;
}
// All operations that can add an active listing serialize on the same owner key.
async function lockOwner(tx: Prisma.TransactionClient, ownerId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'classifieds:' + ownerId}))`;
}
async function assertRoom(tx: Prisma.TransactionClient, ownerId: string, now: Date) {
  const active = await tx.classifiedPost.count({ where: { ownerId, ...activeWhere(now) } });
  if (classifiedLimitReached(active))
    throw new HttpException(`Bạn đang có ${MAX_ACTIVE_CLASSIFIEDS} tin hiển thị. Kết thúc hoặc xóa bớt tin trước khi đăng thêm.`, HttpStatus.TOO_MANY_REQUESTS);
}
const publicSelect = { id: true, ownerId: true, type: true, title: true, body: true, contact: true, detail: true, createdAt: true, expiresAt: true, endedAt: true, deletedAt: true, version: true } as const;
// Social counters ride along with every listing: totals plus whether the caller already liked it.
const feedSelect = (actor: string) => ({
  ...publicSelect,
  owner: { select: { name: true } },
  likes: { select: { customerId: true, reaction: true } },
  images: { where: { deletedAt: null }, select: { id: true }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
  _count: { select: { comments: { where: { deletedAt: null } } } },
}) satisfies Prisma.ClassifiedPostSelect;
type Record = Prisma.ClassifiedPostGetPayload<{ select: typeof publicSelect }>;
type FeedRecord = Prisma.ClassifiedPostGetPayload<{ select: ReturnType<typeof feedSelect> }>;
const imageSecret = () => process.env.JWT_SECRET ?? '';
const photoRequestPrefix = (postId: string, actor: string, requestId: string) =>
  'ci-' + digest(JSON.stringify(['classified-image-v1', postId, actor, requestId])).slice(0, 30) + '-';
// Post-scoped references distinguish colleagues without exposing customer IDs.
const mentionRef = (postId: string, customerId: string) =>
  createHmac('sha256', imageSecret()).update(JSON.stringify(['classified-mention', postId, customerId])).digest('hex').slice(0, 24);
function view(row: FeedRecord, actor: string, now: Date) {
  return {
    id: row.id, own: row.ownerId === actor, author: row.owner.name, mentionRef: mentionRef(row.id, row.ownerId), type: row.type, title: row.title, body: row.body, contact: row.contact, detail: row.detail,
    created: row.createdAt.getTime(), until: row.expiresAt.getTime(), ended: !!row.endedAt,
    expired: !isClassifiedActive(row, now), version: row.version,
    likeCount: row.likes.length, commentCount: row._count.comments, liked: row.likes.some(l => l.customerId === actor),
    reaction: row.likes.find(l => l.customerId === actor)?.reaction ?? null, reactions: classifiedReactionCounts(row.likes),
    images: row.images.map(image => ({ id: image.id, url: classifiedImageLink(imageSecret(), image.id, actor, now) })),
  };
}
const commentSelect = (actor: string) => ({
  id: true, postId: true, authorId: true, body: true, parentId: true, createdAt: true, author: { select: { name: true } },
  likes: { where: { customerId: actor }, select: { customerId: true } }, _count: { select: { likes: true } },
}) satisfies Prisma.ClassifiedCommentSelect;
function commentView(row: Prisma.ClassifiedCommentGetPayload<{ select: ReturnType<typeof commentSelect> }>, actor: string) {
  return {
    id: row.id, author: row.author.name, mentionRef: mentionRef(row.postId, row.authorId), own: row.authorId === actor, body: row.body, created: row.createdAt.getTime(),
    parentId: row.parentId, likeCount: row._count.likes, liked: row.likes.length > 0,
  };
}

@Injectable()
class ClassifiedUploadGuard implements CanActivate {
  constructor(private readonly db: PrismaService) {}
  async canActivate(context: ExecutionContext) {
    const req=context.switchToHttp().getRequest();
    const header=req.headers.authorization;
    if (typeof header!=='string'||!header.startsWith('Bearer ')||header.length>200) throw new UnauthorizedException();
    const session=await this.db.customerSession.findUnique({where:{hash:digest(header.slice(7))}});
    if(!session||session.expiresAt<=new Date())throw new UnauthorizedException();
    if(!await this.db.classifiedPost.findFirst({where:{id:req.params.id,ownerId:session.customerId,...activeWhere(new Date())},select:{id:true}}))throw new NotFoundException('Listing not found');
    req.uploadActor=session.customerId;
    return true;
  }
}

@Controller('commerce/classifieds')
export class ClassifiedsController {
  private readonly images = new ClassifiedImageStorage();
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
        where: visibleWhere(actor, now),
        select: feedSelect(actor), orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: FEED_LIMIT,
      });
      const mine = await tx.classifiedPost.findMany({
        where: { ownerId: actor, deletedAt: null }, select: feedSelect(actor),
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: FEED_LIMIT,
      });
      const hiddenCount = await tx.classifiedReport.count({ where: { reporterId: actor, hiddenAt: { not: null }, post: activeWhere(now) } });
      return { entries: visible.map(row => view(row, actor, now)), mine: mine.map(row => view(row, actor, now)), hiddenCount };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  }

  // Exact status reads are account-scoped, including rows outside capped lists.
  @Get('requests/:requestId')
  @Header('Cache-Control', 'private, no-store')
  async createdRequest(@Headers('authorization') header: string, @Param('requestId') key: string) {
    const actor = await this.actor(header), requestId = read(() => classifiedRequestId({ requestId: key }));
    const row = await this.db.classifiedPost.findUnique({ where: { ownerId_requestId: { ownerId: actor, requestId } }, select: feedSelect(actor) });
    return { post: row && !row.deletedAt ? view(row, actor, new Date()) : null, removed: !!row?.deletedAt };
  }

  @Get('hidden-state')
  @Header('Cache-Control', 'private, no-store')
  async hiddenState(@Headers('authorization') header: string) {
    const actor = await this.actor(header);
    return { hiddenCount: await this.db.classifiedReport.count({ where: { reporterId: actor, hiddenAt: { not: null } } }) };
  }

  @Get(':id/operation-state')
  @Header('Cache-Control', 'private, no-store')
  async operationState(@Headers('authorization') header: string, @Param('id') id: string) {
    const actor = await this.actor(header);
    const [row, report] = await this.db.$transaction([
      this.db.classifiedPost.findFirst({ where: { id, ownerId: actor }, select: feedSelect(actor) }),
      this.db.classifiedReport.findUnique({ where: { postId_reporterId: { postId: id, reporterId: actor } }, select: { hiddenAt: true } }),
    ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    return { post: row && !row.deletedAt ? view(row, actor, new Date()) : null, removed: !!row?.deletedAt, hidden: !!report?.hiddenAt };
  }

  @Get(':id/images/requests/:requestId')
  @Header('Cache-Control', 'private, no-store')
  async photoRequest(@Headers('authorization') header: string, @Param('id') postId: string, @Param('requestId') key: string) {
    const actor = await this.actor(header), requestId = read(() => classifiedRequestId({ requestId: key }));
    const row = await this.db.classifiedImage.findFirst({
      where: { postId, post: { ownerId: actor, deletedAt: null }, id: { startsWith: photoRequestPrefix(postId, actor, requestId) } },
      select: { id: true, deletedAt: true },
    });
    return { image: row && !row.deletedAt ? { id: row.id, url: classifiedImageLink(imageSecret(), row.id, actor, new Date()) } : null, removed: !!row?.deletedAt };
  }

  // A notification can point beyond the capped feed. Use the same access rule for exact lookup.
  @Get(':id')
  @Header('Cache-Control', 'private, no-store')
  async detail(@Headers('authorization') header: string, @Param('id') id: string) {
    const actor = await this.actor(header), now = new Date();
    const row = await this.db.classifiedPost.findFirst({
      where: { id, ...readableWhere(actor, now) },
      select: feedSelect(actor),
    });
    if (!row) throw new NotFoundException('Listing not found');
    return view(row, actor, now);
  }

  @Post()
  async create(@Headers('authorization') header: string, @Body() body: unknown) {
    const ownerId = await this.actor(header);
    const draft = read(() => classifiedDraft(body, true)), requestId = read(() => classifiedRequestId(body));
    const now = new Date();
    // Retry with the original key never creates a second listing (including after soft deletion).
    const row = await this.db.$transaction(async tx => {
      // Lock before checking the request key: retrying the tenth post must not be rejected by the cap.
      await lockOwner(tx, ownerId);
      const existing = await tx.classifiedPost.findUnique({ where: { ownerId_requestId: { ownerId, requestId } }, select: { id: true } });
      if (!existing) await assertRoom(tx, ownerId, now);
      await tx.classifiedPost.createMany({ data: { ...draft, ownerId, requestId, createdAt: now, expiresAt: classifiedExpiry(now) }, skipDuplicates: true });
      return tx.classifiedPost.findUniqueOrThrow({ where: { ownerId_requestId: { ownerId, requestId } }, select: feedSelect(ownerId) });
    });
    if (row.deletedAt || row.type !== draft.type || row.title !== draft.title || row.body !== draft.body || row.contact !== draft.contact || row.detail !== draft.detail)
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
    const base = { id, ownerId: actor, deletedAt: null, version };
    const result = await this.db.$transaction(async tx => {
      if (action === 'renew') await lockOwner(tx, actor);
      await lockPost(tx, id);
      const now = new Date();
      if (action === 'renew') await assertRoom(tx, actor, now);
      const condition = action === 'finish' || action === 'edit' ? activeWhere(now) : action === 'renew'
        ? { OR: [{ endedAt: { not: null } }, { expiresAt: { lte: now } }] } : {};
      const data = action === 'finish' ? { endedAt: now } : action === 'renew' ? { endedAt: null, expiresAt: classifiedExpiry(now) }
        : action === 'delete' ? { deletedAt: now } : draft!;
      const { count } = await tx.classifiedPost.updateMany({
        where: { ...base, ...condition }, data: { ...data, version: { increment: 1 } },
      });
      // Only owner deletion is final. Moderation must preserve photos for restoration.
      const photos = count && action === 'delete'
        ? await tx.classifiedImage.updateManyAndReturn({
            where: { postId: id, deletedAt: null }, data: { deletedAt: now }, select: { id: true, path: true },
          })
        : [];
      return { count, photos };
    });
    if (!result.count) {
      const owned = await this.db.classifiedPost.findFirst({ where: { id, ownerId: actor, deletedAt: null }, select: { id: true } });
      if (!owned) throw new NotFoundException('Listing not found');
      throw new ConflictException('Listing changed or action no longer available');
    }
    // Never unlink on rollback. A failed unlink must not prevent the other removals.
    await Promise.all(result.photos.map(photo => this.images.remove(photo.path)
      .catch(error => console.warn('[classified-image] owner deletion cleanup incomplete', photo.id, error))));
    return { ok: true };
  }

  // Photos. Upload one file at a time; the poster can add up to four and remove any of them.
  @Post(':id/images')
  @UseGuards(ClassifiedUploadGuard)
  @UseInterceptors(UploadConcurrencyInterceptor, FileInterceptor('file', imageUploadOptions(CLASSIFIED_IMAGE_MAX_BYTES)))
  async addImage(@Headers('authorization') header: string, @Param('id') postId: string, @UploadedFile() file?: { buffer: Buffer }, @Query('replace') replaceId?: unknown, @Query('requestId') key?: unknown) {
    const actor = await this.actor(header), now = new Date();
    if (!file?.buffer) throw new BadRequestException('Image required');
    if (replaceId !== undefined && (typeof replaceId !== 'string' || !replaceId.trim() || replaceId.length > 200))
      throw new BadRequestException('Invalid replacement image');
    const requestId = key === undefined ? undefined : read(() => classifiedRequestId({ requestId: key }));
    const prefix = requestId ? photoRequestPrefix(postId, actor, requestId) : undefined;
    const imageId = prefix ? prefix + digest(JSON.stringify([replaceId ?? null, createHash('sha256').update(file.buffer).digest('hex')])).slice(0, 30) : undefined;
    const post = await this.db.classifiedPost.findFirst({ where: { id: postId, ownerId: actor, ...activeWhere(new Date()) }, select: { id: true } });
    if (!post) throw new NotFoundException('Listing not found');
    // Validate and store first; the row only appears once the file is safely on disk.
    const path = await this.images.save(postId, file.buffer);
    let result: { id: string; previousPath?: string; reused?: boolean };
    try {
      result = await this.db.$transaction(async tx => {
        await lockPost(tx, postId);
        const owned = await tx.classifiedPost.findFirst({ where: { id: postId, ownerId: actor, ...activeWhere(new Date()) }, select: { id: true } });
        if (!owned) throw new NotFoundException('Listing not found');
        if (prefix) {
          const existing = await tx.classifiedImage.findFirst({ where: { postId, id: { startsWith: prefix } }, select: { id: true, deletedAt: true } });
          if (existing) {
            if (existing.id !== imageId || existing.deletedAt) throw new ConflictException('Image request already used or removed');
            return { id: existing.id, reused: true };
          }
        }
        let previous: { id: string; path: string; createdAt: Date } | null = null;
        if (typeof replaceId === 'string') {
          const where = { id: replaceId, postId, deletedAt: null };
          previous = await tx.classifiedImage.findFirst({ where, select: { id: true, path: true, createdAt: true } });
          if (!previous) throw new NotFoundException('Image not found');
          // Retirement and creation are a single transaction, including when all four slots are filled.
          const changed = await tx.classifiedImage.updateMany({ where, data: { deletedAt: now } });
          if (!changed.count) throw new ConflictException('Image changed');
        } else if (await tx.classifiedImage.count({ where: { postId, deletedAt: null } }) >= MAX_CLASSIFIED_IMAGES) {
          throw new HttpException(`Mỗi bài tối đa ${MAX_CLASSIFIED_IMAGES} ảnh.`, HttpStatus.TOO_MANY_REQUESTS);
        }
        const row = await tx.classifiedImage.create({ data: { ...(imageId ? { id: imageId } : {}), postId, path, createdAt: previous?.createdAt ?? now }, select: { id: true } });
        return { id: row.id, previousPath: previous?.path };
      });
    } catch (error) {
      await this.images.remove(path).catch(() => {});
      throw error;
    }
    if (result.reused) await this.images.remove(path).catch(error => console.warn('[classified-image] replay cleanup incomplete', result.id, error));
    if (result.previousPath) await this.images.remove(result.previousPath)
      .catch(error => console.warn('[classified-image] replacement cleanup incomplete', replaceId, error));
    return { id: result.id, url: classifiedImageLink(imageSecret(), result.id, actor, now) };
  }

  @Post(':id/images/:imageId/delete')
  async removeImage(@Headers('authorization') header: string, @Param('id') postId: string, @Param('imageId') imageId: string) {
    const actor = await this.actor(header);
    const image = await this.db.$transaction(async tx => {
      await lockPost(tx, postId);
      const image = await tx.classifiedImage.findFirst({ where: {
        id: imageId, postId, deletedAt: null, post: { ownerId: actor, ...activeWhere(new Date()) },
      }, select: { id: true, path: true } });
      if (!image) throw new NotFoundException('Image not found');
      await tx.classifiedImage.update({ where: { id: image.id }, data: { deletedAt: new Date() } });
      return image;
    });
    await this.images.remove(image.path).catch(error => console.warn('[classified-image] cleanup incomplete', image.id, error));
    return { ok: true };
  }

  // The signed link identifies its viewer; visibility is checked again on every image read.
  @Get('images/:imageId')
  async image(@Param('imageId') imageId: string, @Query() query: { c?: unknown; b?: unknown; s?: unknown }, @Res() res: { setHeader(name: string, value: string): void; end(body: Buffer): void }) {
    const now = new Date();
    if (typeof query.c !== 'string' || !verifyClassifiedImageLink(imageSecret(), imageId, query, now)) throw new NotFoundException('Image not found');
    const row = await this.db.classifiedImage.findFirst({ where: { id: imageId, deletedAt: null, post: readableWhere(query.c, now) }, select: { path: true } });
    const file = row && await this.images.read(row.path);
    if (!file) throw new NotFoundException('Image not found');
    res.setHeader('Content-Type', file.type);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.end(file.buffer);
  }

  // Explicit desired state is safe to repeat; old clients retain the toggle contract.
  @Post(':id/like')
  async like(@Headers('authorization') header: string, @Param('id') postId: string, @Body() body: { reaction?: unknown; desiredReaction?: unknown } | undefined) {
    const customerId = await this.actor(header);
    const reaction = read(() => classifiedReaction(body?.reaction));
    const explicit = body?.desiredReaction !== undefined;
    const desired = explicit && body.desiredReaction !== null ? read(() => classifiedReaction(body.desiredReaction)) : null;
    return this.db.$transaction(async tx => {
      await lockPost(tx, postId);
      const post = await this.visiblePost(tx, postId, customerId, new Date());
      const current = await tx.classifiedLike.findUnique({ where: { postId_customerId: { postId, customerId } }, select: { reaction: true } });
      const mine = explicit ? desired : current?.reaction === reaction ? null : reaction;
      if (mine === null) await tx.classifiedLike.deleteMany({ where: { postId, customerId } });
      else if (current?.reaction !== mine) await tx.classifiedLike.upsert({ where: { postId_customerId: { postId, customerId } }, create: { postId, customerId, reaction: mine }, update: { reaction: mine } });
      const rows = await tx.classifiedLike.findMany({ where: { postId }, select: { reaction: true } });
      // Tell the poster once per colleague and post, so changing a reaction back and forth never floods the inbox.
      if (mine && !current && post.ownerId !== customerId) {
        const who = await tx.customer.findUnique({ where: { id: customerId }, select: { name: true } });
        const body = post.title.slice(0, 50), lead = `${who?.name ?? 'Một đồng nghiệp'} thả cảm xúc`;
        // Names and titles are display text and may collide or change. The stored ID is the deduplication identity.
        const id = 'cr-' + digest(JSON.stringify(['classified-reaction-v1', postId, customerId])).slice(0, 60);
        const created = await tx.customerNotification.createMany({ data: {
          id, customerId: post.ownerId, kind: 'classified_reaction', title: `${lead} cho tin của bạn`, body, href: `/rao-vat?post=${postId}`,
        }, skipDuplicates: true });
        if (created.count) await publishCustomerInbox(tx, [post.ownerId]);
      }
      return { liked: mine !== null, reaction: mine, likeCount: rows.length, reactions: classifiedReactionCounts(rows) };
    });
  }

  // Who reacted: names and kinds only, newest first, for the "xem ai đã thả cảm xúc" list.
  @Get(':id/reactions')
  @Header('Cache-Control', 'private, no-store')
  async reactions(@Headers('authorization') header: string, @Param('id') postId: string) {
    const actor = await this.actor(header);
    return this.db.$transaction(async tx => {
      const post = await tx.classifiedPost.findFirst({ where: { id: postId, ...readableWhere(actor, new Date()) }, select: { id: true } });
      if (!post) throw new NotFoundException('Listing not found');
      const rows = await tx.classifiedLike.findMany({
        where: { postId }, orderBy: [{ createdAt: 'desc' }, { customerId: 'asc' }], take: 100,
        select: { customerId: true, reaction: true, customer: { select: { name: true } } },
      });
      return { reactions: rows.map(row => ({ author: row.customer.name, mentionRef: mentionRef(postId, row.customerId), reaction: row.reaction, own: row.customerId === actor })) };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  }

  @Get(':id/comments')
  @Header('Cache-Control', 'private, no-store')
  async comments(@Headers('authorization') header: string, @Param('id') postId: string, @Query('focus') focus?: string) {
    if (focus !== undefined && (typeof focus !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(focus) || /\s/.test(focus))) throw new BadRequestException('Invalid comment');
    const actor = await this.actor(header), now = new Date();
    return this.db.$transaction(async tx => {
      // The poster can still read replies after the listing ended or expired; everyone else only while it is online.
      const post = await tx.classifiedPost.findFirst({ where: { id: postId, ...readableWhere(actor, now) }, select: { id: true } });
      if (!post) throw new NotFoundException('Listing not found');
      const rows = await tx.classifiedComment.findMany({
        where: { postId, deletedAt: null }, select: commentSelect(actor), orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: THREAD_LIMIT,
      });
      if (focus) {
        const focusRow = rows.find(row => row.id === focus) ?? await tx.classifiedComment.findFirst({
          where: { id: focus, postId, deletedAt: null }, select: commentSelect(actor),
        });
        if (focusRow && !rows.some(row => row.id === focusRow.id)) rows.push(focusRow);
        if (focusRow?.parentId && !rows.some(row => row.id === focusRow.parentId)) {
          const parent = await tx.classifiedComment.findFirst({
            where: { id: focusRow.parentId, postId, deletedAt: null }, select: commentSelect(actor),
          });
          if (parent) rows.push(parent);
        }
        rows.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
      } else rows.reverse();
      const commentCount = await tx.classifiedComment.count({ where: { postId, deletedAt: null } });
      return { comments: rows.map(row => commentView(row, actor)), commentCount };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  }

  @Post(':id/comments')
  async comment(@Headers('authorization') header: string, @Param('id') postId: string, @Body() body: unknown) {
    const authorId = await this.actor(header), text = read(() => classifiedCommentBody(body)), parentId = read(() => classifiedCommentParent(body)), refs = read(() => classifiedMentionRefs(body)), requestId = read(() => classifiedCommentRequestId(body)), now = new Date();
    // Reserve a comment-ID namespace for keyed submissions. The owner/post/key prefix
    // identifies the operation, while the suffix fingerprints its exact normalized intent
    // (including the original reply target and selected mentions). Both fit the existing
    // 64-character parent-ID contract without a schema migration.
    const prefix = requestId ? 'c-' + digest(JSON.stringify(['classified-comment-v1', authorId, postId, requestId])).slice(0, 30) + '-' : undefined;
    const commentId = prefix ? prefix + digest(JSON.stringify([text, parentId, [...refs].sort()])).slice(0, 31) : undefined;
    return this.db.$transaction(async tx => {
      await lockPost(tx, postId);
      const post = await this.visiblePost(tx, postId, authorId, new Date());
      if (prefix) {
        // The post transaction lock protects lookup, insert, cascade deletion and notification fan-out.
        // Include soft-deleted comments so a retry cannot resurrect one.
        const prior = await tx.classifiedComment.findFirst({
          where: { postId, authorId, id: { startsWith: prefix } }, select: { ...commentSelect(authorId), deletedAt: true },
        });
        if (prior) {
          if (prior.id !== commentId) throw new ConflictException({ code: 'CLASSIFIED_COMMENT_REQUEST_CONFLICT', message: 'Mã gửi đã được dùng cho một bình luận khác.' });
          if (prior.deletedAt) throw new ConflictException({ code: 'CLASSIFIED_COMMENT_REMOVED', message: 'Bình luận đã được gửi nhưng sau đó bị xóa.' });
          return { ...commentView(prior, authorId), commentCount: await tx.classifiedComment.count({ where: { postId, deletedAt: null } }) };
        }
      }
      // A reply must answer a live comment of this same post; deeper replies flatten under the thread's first comment.
      let root: string | null = null, answered: { authorId: string } | null = null;
      if (parentId) {
        const parent = await tx.classifiedComment.findFirst({ where: { id: parentId, postId, deletedAt: null }, select: { id: true, parentId: true, authorId: true } });
        if (!parent) throw new NotFoundException('Comment not found');
        root = classifiedThreadRoot(parent);
        answered = parent;
      }
      const mine = await tx.classifiedComment.count({ where: { postId, authorId, deletedAt: null } });
      if (mine >= MAX_COMMENTS_PER_AUTHOR) throw new HttpException('Bạn đã bình luận nhiều lần trong tin này.', HttpStatus.TOO_MANY_REQUESTS);
      const row = await tx.classifiedComment.create({ data: { ...(commentId ? { id: commentId } : {}), postId, authorId, body: text, parentId: root, createdAt: now }, select: commentSelect(authorId) });
      // Tell the person being answered, then the poster, once each and never about their own replies.
      const notify: { customerId: string; kind: string; title: string }[] = [];
      if (answered && answered.authorId !== authorId) notify.push({ customerId: answered.authorId, kind: 'classified_reply', title: `${row.author.name} trả lời bình luận của bạn` });
      if (post.ownerId !== authorId && post.ownerId !== answered?.authorId) notify.push({ customerId: post.ownerId, kind: 'classified_comment', title: `${row.author.name} bình luận tin của bạn` });
      // @[Name] pings colleagues who already take part in this post (poster, commenters, reactors), never the author.
      const names = classifiedMentions(text);
      if (names.length) {
        const [commenters, reactors] = await Promise.all([
          tx.classifiedComment.findMany({ where: { postId, deletedAt: null }, select: { authorId: true } }),
          tx.classifiedLike.findMany({ where: { postId }, select: { customerId: true } }),
        ]);
        const inPost = new Set([post.ownerId, ...commenters.map(c => c.authorId), ...reactors.map(r => r.customerId)]);
        inPost.delete(authorId);
        const already = new Set([authorId, ...notify.map(n => n.customerId)]);
        const people = await tx.customer.findMany({ where: { name: { in: names }, id: { in: [...inPost] } }, select: { id: true, name: true } });
        const selected = new Set(refs);
        for (const name of names) {
          const matching = people.filter(person => person.name === name);
          const explicit = matching.filter(person => selected.has(mentionRef(postId, person.id)));
          // Old or manually typed mentions only resolve when the name is unambiguous.
          // A stale selection must never fall through to a different account with the same name.
          const recipients = explicit.length ? explicit : !refs.length && matching.length === 1 ? matching : [];
          for (const person of recipients) {
            if (already.has(person.id)) continue;
            already.add(person.id);
            notify.push({ customerId: person.id, kind: 'classified_mention', title: `${row.author.name} nhắc đến bạn trong một bình luận` });
          }
        }
      }
      for (const n of notify) {
        await tx.customerNotification.create({ data: {
          ...n, body: `“${text.replace(/@\[([^\[\]\n]{1,60})\]/g, '@$1').slice(0, 80)}” · ${post.title.slice(0, 50)}`, href: `/rao-vat?post=${postId}&comment=${row.id}`,
        } });
      }
      if (notify.length) await publishCustomerInbox(tx, notify.map(n => n.customerId));
      return { ...commentView(row, authorId), commentCount: await tx.classifiedComment.count({ where: { postId, deletedAt: null } }) };
    });
  }

  // Keep legacy toggle requests; explicit desiredLiked requests can be repeated safely.
  @Post(':id/comments/:commentId/like')
  async likeComment(@Headers('authorization') header: string, @Param('id') postId: string, @Param('commentId') commentId: string, @Body() body?: { desiredLiked?: unknown }) {
    const customerId = await this.actor(header);
    if (body?.desiredLiked !== undefined && typeof body.desiredLiked !== 'boolean') throw new BadRequestException('Invalid desiredLiked');
    return this.db.$transaction(async tx => {
      await lockPost(tx, postId);
      await this.visiblePost(tx, postId, customerId, new Date());
      const comment = await tx.classifiedComment.findFirst({ where: { id: commentId, postId, deletedAt: null }, select: { id: true } });
      if (!comment) throw new NotFoundException('Comment not found');
      const current = await tx.classifiedCommentLike.findUnique({ where: { commentId_customerId: { commentId, customerId } }, select: { commentId: true } });
      const liked = typeof body?.desiredLiked === 'boolean' ? body.desiredLiked : !current;
      if (liked && !current) await tx.classifiedCommentLike.createMany({ data: { commentId, customerId }, skipDuplicates: true });
      else if (!liked && current) await tx.classifiedCommentLike.deleteMany({ where: { commentId, customerId } });
      const likeCount = await tx.classifiedCommentLike.count({ where: { commentId } });
      return { liked, likeCount };
    });
  }

  // The commenter or the poster may delete a comment (soft delete, same as listings).
  @Post(':id/comments/:commentId/delete')
  async removeComment(@Headers('authorization') header: string, @Param('id') postId: string, @Param('commentId') commentId: string) {
    const actor = await this.actor(header);
    const now = new Date();
    return this.db.$transaction(async tx => {
      await lockPost(tx, postId);
      await this.visiblePost(tx, postId, actor, new Date());
      const result = await tx.classifiedComment.updateMany({
        where: { id: commentId, postId, deletedAt: null, OR: [{ authorId: actor }, { post: { ownerId: actor } }] },
        data: { deletedAt: now },
      });
      if (!result.count) throw new NotFoundException('Comment not found');
      // Replies hang off their comment, so they go with it.
      await tx.classifiedComment.updateMany({ where: { parentId: commentId, deletedAt: null }, data: { deletedAt: now } });
      return { ok: true, commentCount: await tx.classifiedComment.count({ where: { postId, deletedAt: null } }) };
    });
  }

  // Only listings the caller can currently see (online, not hidden by their own report) accept reactions.
  private async visiblePost(tx: Prisma.TransactionClient | PrismaService, postId: string, actor: string, now: Date) {
    const post = await tx.classifiedPost.findFirst({
      where: { id: postId, ...visibleWhere(actor, now) },
      select: { id: true, ownerId: true, title: true },
    });
    if (!post) throw new NotFoundException('Listing not found');
    return post;
  }

  @Post(':id/report')
  async report(@Headers('authorization') header: string, @Param('id') postId: string, @Body() body: unknown) {
    const reporterId = await this.actor(header), reason = read(() => classifiedReason(body)), now = new Date();
    await this.db.$transaction(async tx => {
      await lockPost(tx, postId);
      const post = await tx.classifiedPost.findFirst({ where: { id: postId, ownerId: { not: reporterId }, ...activeWhere(new Date()) }, select: { id: true } });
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

  // One row per reported listing for the moderation screen. `view=open` (default) hides listings already
  // removed; either way, listings still online come first, then the most reported.
  @Get()
  @Header('Cache-Control', 'private, no-store')
  @RequireRoles('SUPER_ADMIN', 'STORE_MANAGER')
  async moderation(@Query('page') page = '1', @Query('view') view = 'open') {
    if (!/^\d{1,6}$/.test(page) || Number(page) < 1 || !['open', 'all'].includes(view)) throw new BadRequestException('Invalid query');
    const now = new Date(), size = 50;
    const rows = await this.db.classifiedPost.findMany({
      where: { reports: { some: {} }, ...(view === 'open' ? { deletedAt: null } : {}) },
      skip: (Number(page) - 1) * size, take: size + 1,
      orderBy: [{ deletedAt: { sort: 'asc', nulls: 'first' } }, { reports: { _count: 'desc' } }, { createdAt: 'desc' }, { id: 'desc' }],
      select: {
        ...publicSelect, owner: { select: { name: true } },
        reports: { select: { reason: true, createdAt: true }, orderBy: { createdAt: 'desc' } },
        _count: { select: { images: { where: { deletedAt: null } } } },
      },
    });
    const pageRows = rows.slice(0, size);
    const removedIds = pageRows.filter(row => row.deletedAt).map(row => row.id);
    const audits = removedIds.length ? await this.db.auditLog.findMany({
      where: { action: { in: removedIds.flatMap(id => [CLASSIFIED_REMOVED_ACTION + id, CLASSIFIED_RESTORED_ACTION + id]) } },
      select: { action: true }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    }) : [];
    const actions = audits.map(a => a.action);
    const items = pageRows.map(row => {
      const reasons = new Map<string, number>();
      for (const report of row.reports) reasons.set(report.reason, (reasons.get(report.reason) ?? 0) + 1);
      return {
        id: row.id, version: row.version, type: row.type, title: row.title, body: row.body, contact: row.contact, detail: row.detail, imageCount: row._count.images, ownerName: row.owner.name,
        created: row.createdAt.getTime(), until: row.expiresAt.getTime(), status: classifiedStatus(row, now),
        // Only management removals can be undone; an owner's own delete is final.
        removedBy: row.deletedAt ? (removedByManagement(actions, row.id) ? 'management' : 'owner') : null,
        reportCount: row.reports.length, lastReported: row.reports[0].createdAt.getTime(),
        reasons: [...reasons].map(([reason, count]) => ({ reason, count })),
      };
    });
    return { items, page: Number(page), hasMore: rows.length > size };
  }

  // Removes the listing for everyone (soft delete, same flag an owner delete sets), records who did it
  // and tells the owner in their inbox.
  @Post(':id/remove')
  @RequireRoles('SUPER_ADMIN', 'STORE_MANAGER')
  async remove(@Param('id') id: string, @Body() body: unknown, @Req() req: { staff: { id: string } }) {
    const version = read(() => classifiedMutationVersion(body));
    await this.db.$transaction(async tx => {
      await lockPost(tx, id);
      const result = await tx.classifiedPost.updateMany({
        where: { id, deletedAt: null, version },
        data: { deletedAt: new Date(), version: { increment: 1 } },
      });
      if (!result.count) {
        const current = await tx.classifiedPost.findFirst({ where: { id, deletedAt: null }, select: { id: true } });
        if (!current) throw new NotFoundException('Listing not found');
        throw new ConflictException('Listing changed since review');
      }
      const post = await tx.classifiedPost.findUniqueOrThrow({ where: { id }, select: { ownerId: true, title: true } });
      await tx.auditLog.create({ data: { staffId: req.staff.id, action: CLASSIFIED_REMOVED_ACTION + id } });
      await tx.customerNotification.create({ data: {
        customerId: post.ownerId, kind: 'classified_removed', title: 'Tin rao vặt đã bị gỡ',
        body: `Tin "${post.title.slice(0, 60)}" đã bị quản lý gỡ khỏi bảng tin văn phòng.`,
      } });
      await publishCustomerInbox(tx, [post.ownerId]);
    });
    return { ok: true };
  }

  // Undo a management removal only. Listings the owner deleted themselves stay deleted.
  @Post(':id/restore')
  @RequireRoles('SUPER_ADMIN', 'STORE_MANAGER')
  async restore(@Param('id') id: string, @Req() req: { staff: { id: string } }) {
    return this.db.$transaction(async tx => {
      const owner = await tx.classifiedPost.findFirst({ where: { id, deletedAt: { not: null } }, select: { ownerId: true } });
      if (!owner) throw new NotFoundException('Listing not found');
      await lockOwner(tx, owner.ownerId);
      await lockPost(tx, id);
      // A concurrent restore may have completed while waiting for the owner lock.
      const post = await tx.classifiedPost.findFirst({
        where: { id, deletedAt: { not: null } },
        select: { ownerId: true, title: true, deletedAt: true, endedAt: true, expiresAt: true, version: true },
      });
      if (!post) throw new NotFoundException('Listing not found');
      const latest = await tx.auditLog.findMany({
        where: { action: { in: [CLASSIFIED_REMOVED_ACTION + id, CLASSIFIED_RESTORED_ACTION + id] } },
        select: { action: true }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 1,
      });
      if (!removedByManagement(latest.map(a => a.action), id)) throw new ConflictException('Listing was not removed by management');
      const now = new Date();
      // Ended/expired history does not consume an active slot.
      const status = classifiedStatus({ ...post, deletedAt: null }, now);
      if (status === 'active') await assertRoom(tx, post.ownerId, now);
      const updated = await tx.classifiedPost.updateMany({
        where: { id, deletedAt: post.deletedAt, version: post.version },
        data: { deletedAt: null, version: { increment: 1 } },
      });
      if (!updated.count) throw new NotFoundException('Listing not found');
      await tx.auditLog.create({ data: { staffId: req.staff.id, action: CLASSIFIED_RESTORED_ACTION + id } });
      await tx.customerNotification.create({ data: {
        customerId: post.ownerId, kind: 'classified_restored',
        href: status === 'active' ? `/rao-vat?post=${id}` : null,
        title: status === 'active' ? 'Tin rao vặt đã hiện lại' : 'Đã hoàn tác gỡ tin rao vặt',
        body: status === 'active' ? `Tin "${post.title.slice(0, 60)}" đã được khôi phục trên bảng tin văn phòng.`
          : `Quản lý đã hoàn tác việc gỡ tin "${post.title.slice(0, 60)}". Tin vẫn không hiển thị vì ${status === 'ended' ? 'đã kết thúc' : 'đã hết hạn'}.`,
      } });
      await publishCustomerInbox(tx, [post.ownerId]);
      return { ok: true, status };
    });
  }
}
