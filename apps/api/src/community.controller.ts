import { BadRequestException, Body, Controller, Delete, Get, Headers, HttpException, HttpStatus, NotFoundException, Param, Post, Query, Res, UnauthorizedException, UploadedFile, UseInterceptors } from "@nestjs/common";
import { PrismaService } from "./prisma.service";
import { digest } from "./security";
import { FileInterceptor } from "@nestjs/platform-express";
import { ProductImageStorage } from "./product-image-storage";
import { RateLimiter } from "./rate-limit";

const categories = ["LOST_FOUND", "SHARE", "PASS_EXCHANGE", "MESSAGE", "OTHER"];
const reactionTypes = ["LIKE", "LOVE", "HAHA", "WOW", "CARE"];

@Controller("community")
export class CommunityController {
  private imageStorage = new ProductImageStorage(process.env.COMMUNITY_IMAGES_ROOT || 'uploads/community', 'uploads/community/');
  private postLimiter = new RateLimiter(5, 24 * 60 * 60_000);
  private commentLimiter = new RateLimiter(20, 60 * 60_000);
  private reactionLimiter = new RateLimiter(30, 60_000);
  private uploadLimiter = new RateLimiter(8, 60_000);
  private saveLimiter = new RateLimiter(30, 60_000);
  constructor(private db: PrismaService) {}
  private enforceLimit(limiter: RateLimiter, customerId: string) {
    if (!limiter.take(customerId)) throw new HttpException("Community action rate limit exceeded", HttpStatus.TOO_MANY_REQUESTS);
  }
  private async customer(header?: string) {
    if (!header?.startsWith("Bearer ")) throw new UnauthorizedException();
    const session = await this.db.customerSession.findUnique({ where: { hash: digest(header.slice(7)) } });
    if (!session || session.expiresAt <= new Date()) throw new UnauthorizedException();
    return session.customerId;
  }
  private async post(id: string) {
    const post = await this.db.communityPost.findUnique({ where: { id } });
    if (!post) throw new NotFoundException();
    if (post.status === "ACTIVE" && post.expiresAt <= new Date()) {
      const changed = await this.db.communityPost.updateMany({ where: { id, status: "ACTIVE", expiresAt: { lte: new Date() } }, data: { status: "EXPIRED" } });
      if (changed.count) post.status = "EXPIRED";
      else {
        const current = await this.db.communityPost.findUnique({ where: { id } });
        if (!current) throw new NotFoundException();
        return current;
      }
    }
    return post;
  }
  @Get("posts")
  async list(
    @Headers("authorization") h?: string,
    @Query("category") category?: string,
    @Query("status") status = "ALL",
    @Query("sort") sort = "recent",
    @Query("cursor") cursor?: string,
  ) {
    await this.customer(h);
    if (category && !categories.includes(category)) throw new BadRequestException("Invalid category");
    const allowedStatuses = ["ALL", "ACTIVE", "CLOSED", "EXPIRED"];
    if (!allowedStatuses.includes(status)) throw new BadRequestException("Invalid status");
    if (!["recent", "expiring"].includes(sort)) throw new BadRequestException("Invalid sort");
    const now = new Date();
    // Materialize expired states before filtering so the status tabs are deterministic.
    await this.db.communityPost.updateMany({
      where: { status: "ACTIVE", expiresAt: { lte: now } },
      data: { status: "EXPIRED" },
    });
    const statuses = status === "ALL" ? ["ACTIVE", "CLOSED", "EXPIRED"] : [status];
    const where = { status: { in: statuses }, ...(status === "ACTIVE" ? { expiresAt: { gt: now } } : {}), ...(category ? { category } : {}) };
    const rows = await this.db.communityPost.findMany({
      where,
      include: { author: { select: { id: true, name: true } }, images: { select: { id: true, sortOrder: true, createdAt: true }, orderBy: { sortOrder: "asc" } }, _count: { select: { comments: true, reactions: true } } },
      orderBy: sort === "expiring" ? [{ status: "asc" }, { expiresAt: "asc" }, { id: "asc" }] : [{ createdAt: "desc" }, { id: "desc" }],
      take: 20,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
    });
    return rows;
  }
  @Get("mine")
  async mine(
    @Headers("authorization") h?: string,
    @Query("category") category?: string,
    @Query("status") status = "ALL",
    @Query("sort") sort = "recent",
    @Query("cursor") cursor?: string,
  ) {
    const customerId = await this.customer(h), now = new Date();
    if (category && !categories.includes(category)) throw new BadRequestException("Invalid category");
    if (!["ALL", "ACTIVE", "CLOSED", "EXPIRED", "HIDDEN"].includes(status)) throw new BadRequestException("Invalid status");
    if (!["recent", "expiring"].includes(sort)) throw new BadRequestException("Invalid sort");
    await this.db.communityPost.updateMany({ where: { authorId: customerId, status: "ACTIVE", expiresAt: { lte: now } }, data: { status: "EXPIRED" } });
    const statuses = status === "ALL" ? ["ACTIVE", "CLOSED", "EXPIRED", "HIDDEN"] : [status];
    return this.db.communityPost.findMany({
      where: { authorId: customerId, status: { in: statuses }, ...(status === "ACTIVE" ? { expiresAt: { gt: now } } : {}), ...(category ? { category } : {}) },
      include: { author: { select: { id: true, name: true } }, images: { select: { id: true, sortOrder: true, createdAt: true }, orderBy: { sortOrder: "asc" } }, _count: { select: { comments: true, reactions: true } } },
      orderBy: sort === "expiring" ? [{ status: "asc" }, { expiresAt: "asc" }, { id: "asc" }] : [{ createdAt: "desc" }, { id: "desc" }],
      take: 20,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
    });
  }
  @Get("saved")
  async saved(
    @Headers("authorization") h?: string,
    @Query("category") category?: string,
    @Query("status") status = "ALL",
    @Query("sort") sort = "recent",
    @Query("cursor") cursor?: string,
  ) {
    const customerId = await this.customer(h), now = new Date();
    if (category && !categories.includes(category)) throw new BadRequestException("Invalid category");
    if (!["ALL", "ACTIVE", "CLOSED", "EXPIRED"].includes(status)) throw new BadRequestException("Invalid status");
    if (!["recent", "expiring"].includes(sort)) throw new BadRequestException("Invalid sort");
    await this.db.communityPost.updateMany({ where: { status: "ACTIVE", expiresAt: { lte: now } }, data: { status: "EXPIRED" } });
    const statuses = status === "ALL" ? ["ACTIVE", "CLOSED", "EXPIRED"] : [status];
    return this.db.communitySavedPost.findMany({
      where: { customerId, post: { is: { status: { in: statuses }, ...(status === "ACTIVE" ? { expiresAt: { gt: now } } : {}), ...(category ? { category } : {}) } } },
      include: { post: { include: { author: { select: { id: true, name: true } }, images: { select: { id: true, sortOrder: true, createdAt: true }, orderBy: { sortOrder: "asc" } }, _count: { select: { comments: true, reactions: true } } } } },
      orderBy: sort === "expiring" ? [{ post: { status: "asc" } }, { post: { expiresAt: "asc" } }, { post: { id: "asc" } }] : [{ post: { createdAt: "desc" } }, { post: { id: "desc" } }],
      take: 20,
      ...(cursor ? { skip: 1, cursor: { postId_customerId: { postId: cursor, customerId } } } : {}),
    });
  }
  @Get("posts/:id")
  async detail(@Headers("authorization") h: string, @Param("id") id: string) {
    const customerId = await this.customer(h), post = await this.post(id);
    if (post.status === "HIDDEN" && post.authorId !== customerId) throw new NotFoundException();
    const [author, comments, reaction, saved, counts, images] = await Promise.all([
      this.db.customer.findUnique({ where: { id: post.authorId }, select: { id: true, name: true } }),
      this.db.communityComment.findMany({ where: { postId: id }, include: { author: { select: { id: true, name: true } } }, orderBy: { createdAt: "asc" }, take: 100 }).then(rows => rows.map(row => ({ ...row, isMine: row.authorId === customerId }))),
      this.db.communityReaction.findUnique({ where: { postId_customerId: { postId: id, customerId } } }),
      this.db.communitySavedPost.findUnique({ where: { postId_customerId: { postId: id, customerId } } }),
      this.db.communityReaction.groupBy({ by: ["type"], where: { postId: id }, _count: { _all: true } }),
      this.db.communityPostImage.findMany({ where: { postId: id }, select: { id: true, sortOrder: true, createdAt: true }, orderBy: { sortOrder: "asc" } }),
    ]);
    return { ...post, author, comments, images, myReaction: reaction?.type ?? null, saved: !!saved, isOwner: post.authorId === customerId, reactions: counts };
  }
  @Get("images/:id")
  async image(@Headers("authorization") h: string, @Param("id") id: string, @Res() response: any) {
    const customerId = await this.customer(h);
    const image = await this.db.communityPostImage.findUnique({ where: { id }, include: { post: { select: { authorId: true, status: true } } } });
    if (!image || (image.post.status === "HIDDEN" && image.post.authorId !== customerId)) throw new NotFoundException();
    const asset = await this.imageStorage.read(image.imagePath);
    if (!asset) throw new NotFoundException();
    const contentType = asset.extension === "jpg" ? "image/jpeg" : asset.extension === "png" ? "image/png" : "image/webp";
    response.setHeader("Content-Type", contentType);
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Cache-Control", "private, no-store");
    return response.send(asset.buffer);
  }

  @Post("posts")
  async create(@Headers("authorization") h: string, @Body() b: any) {
    const authorId = await this.customer(h);
    this.enforceLimit(this.postLimiter, authorId);
    if (!categories.includes(b?.category) || typeof b?.title !== "string" || b.title.trim().length < 5 || b.title.trim().length > 100 || typeof b?.body !== "string" || b.body.trim().length < 10 || b.body.trim().length > 1000) throw new BadRequestException("Invalid post");
    const days = Number(b.expiryDays ?? (b.category === "PASS_EXCHANGE" ? 3 : 7));
    if (![1, 3, 7, 14, 30].includes(days)) throw new BadRequestException("Invalid expiry");
    return this.db.communityPost.create({ data: { authorId, category: b.category, title: b.title.trim(), body: b.body.trim(), expiresAt: new Date(Date.now() + days * 86400000) } });
  }

  @Post("posts/:id/images")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: 5 * 1024 * 1024 } }))
  async uploadImage(@Headers("authorization") h: string, @Param("id") id: string, @UploadedFile() file?: { buffer: Buffer }) {
    const customerId = await this.customer(h), post = await this.post(id);
    this.enforceLimit(this.uploadLimiter, customerId);
    if (post.authorId !== customerId) throw new UnauthorizedException();
    if (post.status !== "ACTIVE" || post.expiresAt <= new Date()) throw new BadRequestException("Post is read-only");
    if (!file?.buffer) throw new BadRequestException("Image file is required");
    const imagePath = await this.imageStorage.save(id, file.buffer);
    try {
      return await this.db.$transaction(async tx => {
        const current = await tx.communityPost.findUnique({ where: { id } });
        if (!current || current.authorId !== customerId) throw new UnauthorizedException();
        if (current.status !== "ACTIVE" || current.expiresAt <= new Date()) throw new BadRequestException("Post is read-only");
        const count = await tx.communityPostImage.count({ where: { postId: id } });
        if (count >= 4) throw new BadRequestException("A post can contain at most 4 images");
        return tx.communityPostImage.create({ data: { postId: id, imagePath, sortOrder: count }, select: { id: true, sortOrder: true, createdAt: true } });
      }, { isolationLevel: "Serializable" });
    } catch (error) {
      await this.imageStorage.remove(imagePath).catch(() => {});
      throw error;
    }
  }

  @Post("posts/:id/close")
  async close(@Headers("authorization") h: string, @Param("id") id: string) {
    const authorId = await this.customer(h), post = await this.post(id);
    if (post.authorId !== authorId) throw new UnauthorizedException();
    if (post.status !== "ACTIVE") throw new BadRequestException("Post is no longer active");
    const changed = await this.db.communityPost.updateMany({ where: { id, authorId, status: "ACTIVE", expiresAt: { gt: new Date() } }, data: { status: "CLOSED", closedAt: new Date() } });
    if (!changed.count) throw new BadRequestException("Post is no longer active");
    return { ok: true };
  }
  @Post("posts/:id/comments")
  async comment(@Headers("authorization") h: string, @Param("id") id: string, @Body() b: any) {
    const authorId = await this.customer(h), post = await this.post(id);
    this.enforceLimit(this.commentLimiter, authorId);
    if (post.status !== "ACTIVE" || post.expiresAt <= new Date()) throw new BadRequestException("Post is read-only");
    if (typeof b?.body !== "string" || !b.body.trim() || b.body.trim().length > 500) throw new BadRequestException("Invalid comment");
    return this.db.$transaction(async tx => {
      const current = await tx.communityPost.findUnique({ where: { id } });
      if (!current || current.status !== "ACTIVE" || current.expiresAt <= new Date()) throw new BadRequestException("Post is read-only");
      return tx.communityComment.create({ data: { postId: id, authorId, body: b.body.trim() }, include: { author: { select: { id: true, name: true } } } });
    }, { isolationLevel: "Serializable" });
  }
  @Post("posts/:id/reactions")
  async react(@Headers("authorization") h: string, @Param("id") id: string, @Body() b: any) {
    const customerId = await this.customer(h), post = await this.post(id);
    this.enforceLimit(this.reactionLimiter, customerId);
    if (post.status !== "ACTIVE" || post.expiresAt <= new Date()) throw new BadRequestException("Post is read-only");
    if (!reactionTypes.includes(b?.type)) throw new BadRequestException("Invalid reaction");
    const key = { postId_customerId: { postId: id, customerId } };
    await this.db.$transaction(async tx => {
      const currentPost = await tx.communityPost.findUnique({ where: { id } });
      if (!currentPost || currentPost.status !== "ACTIVE" || currentPost.expiresAt <= new Date()) throw new BadRequestException("Post is read-only");
      const current = await tx.communityReaction.findUnique({ where: key });
      if (current?.type === b.type) await tx.communityReaction.delete({ where: key });
      else await tx.communityReaction.upsert({ where: key, create: { postId: id, customerId, type: b.type }, update: { type: b.type } });
    }, { isolationLevel: "Serializable" });
    return { ok: true };
  }
  @Post("posts/:id/save")
  async save(@Headers("authorization") h: string, @Param("id") id: string) {
    const customerId = await this.customer(h), post = await this.post(id);
    this.enforceLimit(this.saveLimiter, customerId);
    if (post.status !== "ACTIVE" || post.expiresAt <= new Date()) throw new BadRequestException("Post is read-only");
    await this.db.$transaction(async tx => {
      const current = await tx.communityPost.findUnique({ where: { id } });
      if (!current || current.status !== "ACTIVE" || current.expiresAt <= new Date()) throw new BadRequestException("Post is read-only");
      await tx.communitySavedPost.upsert({ where: { postId_customerId: { postId: id, customerId } }, create: { postId: id, customerId }, update: {} });
    }, { isolationLevel: "Serializable" });
    return { ok: true };
  }
  @Delete("posts/:id/save")
  async unsave(@Headers("authorization") h: string, @Param("id") id: string) {
    const customerId = await this.customer(h);
    await this.db.communitySavedPost.deleteMany({ where: { postId: id, customerId } }); return { ok: true };
  }
  @Delete("comments/:id")
  async deleteComment(@Headers("authorization") h: string, @Param("id") id: string) {
    const customerId = await this.customer(h);
    await this.db.$transaction(async tx => {
      const comment = await tx.communityComment.findUnique({ where: { id }, include: { post: true } });
      if (!comment) throw new NotFoundException();
      if (comment.post.status !== "ACTIVE" || comment.post.expiresAt <= new Date()) throw new BadRequestException("Post is read-only");
      if (comment.authorId !== customerId && comment.post.authorId !== customerId) throw new UnauthorizedException();
      await tx.communityComment.delete({ where: { id } });
    }, { isolationLevel: "Serializable" });
    return { ok: true };
  }
}
