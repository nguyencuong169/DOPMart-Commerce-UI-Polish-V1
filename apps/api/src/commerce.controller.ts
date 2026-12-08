import { merge, of, interval, filter, map, takeUntil, timer, concatMap, takeWhile } from "rxjs";
import { invalidateGroup, groupInvalidations } from "./group-order-events";
import {
  Controller,
  Sse,
  Header,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Req,
  Headers,
  UseGuards,
  BadRequestException,
  ConflictException,
  UnauthorizedException,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "./prisma.service";
import { StaffGuard, RequireRoles } from "./auth";
import { digest, randomToken, hashPassword, verifyPassword } from "./security";
import {
  quote,
  transition,
  groupOwnerCartCleanupPlan,
  groupIsOpen,
  groupCanEditOwnItems,
  groupCanCheckout,
} from "./commerce-domain";
import {
  comboOrderLines,
  comboProduct,
  comboIsVisible,
  comboAvailable,
  managedComboId,
} from "./combo-domain";
import { ensureComboReference, findCombo } from "./combo-offers";
import type { Prisma } from "@prisma/client";
function selection(b: any) {
  if (b?.productIds === undefined) return {};
  if (
    !Array.isArray(b.productIds) ||
    !b.productIds.length ||
    b.productIds.length > 100 ||
    b.productIds.some(
      (x: unknown) => typeof x !== "string" || !x || x.length > 200,
    )
  )
    throw new BadRequestException("Invalid product selection");
  return { productId: { in: [...new Set<string>(b.productIds)] } };
}
const activeGroupCheckouts = new Set<string>();
const sales = ["SUPER_ADMIN", "STORE_MANAGER", "SALES_STAFF"];
const managers = ["SUPER_ADMIN", "STORE_MANAGER", "PRODUCT_MANAGER"];
function str(v: unknown, max = 254) {
  if (typeof v !== "string" || !v.trim() || v.length > max)
    throw new BadRequestException("Invalid text");
  return v.trim();
}
function int(v: unknown, min = 0, max = 100000000) {
  if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max)
    throw new BadRequestException("Invalid number");
  return v;
}
function weightedAverageCost(oldQuantity: number, oldCost: number, addedCostTotal: bigint, totalQuantity: number) {
  const numerator = BigInt(oldQuantity) * BigInt(oldCost) + addedCostTotal;
  return Number((numerator + BigInt(totalQuantity) / 2n) / BigInt(totalQuantity));
}
@Controller("customer")
export class CustomerController {
  constructor(private db: PrismaService) {}
  @Post("register") async register(@Body() b: any) {
    const email = str(b?.email).toLowerCase(),
      password = str(b?.password, 128);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 12)
      throw new BadRequestException("Invalid email or password");
    const c = await this.db.customer.create({
      data: { email, name: str(b.name), passwordHash: hashPassword(password) },
    });
    return { id: c.id };
  }
  @Post("login") async login(@Body() b: any) {
    const c = await this.db.customer.findUnique({
      where: { email: str(b?.email).toLowerCase() },
    });
    if (
      !c?.passwordHash ||
      !verifyPassword(str(b?.password, 128), c.passwordHash)
    )
      throw new UnauthorizedException();
    const token = randomToken();
    await this.db.customerSession.create({
      data: {
        hash: digest(token),
        customerId: c.id,
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    return { token };
  }
}
@Controller("commerce")
export class CommerceController {
  constructor(private db: PrismaService) {}
  private async customer(h?: string) {
    if (!h?.startsWith("Bearer ")) throw new UnauthorizedException();
    const s = await this.db.customerSession.findUnique({
      where: { hash: digest(h.slice(7)) },
    });
    if (!s || s.expiresAt <= new Date()) throw new UnauthorizedException();
    return s.customerId;
  }
  @Post("logout") async logout(@Headers("authorization") h?: string) {
    await this.customer(h);
    await this.db.customerSession.deleteMany({
      where: { hash: digest(h!.slice(7)) },
    });
    return { ok: true };
  }
  @Get("profile") async profile(@Headers("authorization") h?: string) {
    return this.db.customer.findUniqueOrThrow({
      where: { id: await this.customer(h) },
      select: { id: true, name: true, email: true, phone: true },
    });
  }
  @Patch("profile") async updateProfile(
    @Headers("authorization") h: string,
    @Body() b: any,
  ) {
    const id = await this.customer(h);
    return this.db.customer.update({
      where: { id },
      data: {
        name: str(b?.name, 200),
        phone: b.phone === null ? null : str(b.phone, 30),
      },
      select: { id: true, name: true, email: true, phone: true },
    });
  }
  @Get("addresses") async addresses(@Headers("authorization") h: string) {
    return this.db.customerAddress.findMany({
      where: { customerId: await this.customer(h) },
      orderBy: { id: "asc" },
    });
  }
  @Post("addresses") async addAddress(
    @Headers("authorization") h: string,
    @Body() b: any,
  ) {
    return this.db.customerAddress.create({
      data: {
        customerId: await this.customer(h),
        recipient: str(b?.recipient, 200),
        phone: str(b?.phone, 30),
        address: str(b?.address, 500),
      },
    });
  }
  @Patch("addresses/:id") async editAddress(
    @Headers("authorization") h: string,
    @Param("id") id: string,
    @Body() b: any,
  ) {
    const r = await this.db.customerAddress.updateMany({
      where: { id, customerId: await this.customer(h) },
      data: {
        recipient: str(b?.recipient, 200),
        phone: str(b?.phone, 30),
        address: str(b?.address, 500),
      },
    });
    if (!r.count) throw new NotFoundException();
    return { ok: true };
  }
  @Delete("addresses/:id") async deleteAddress(
    @Headers("authorization") h: string,
    @Param("id") id: string,
  ) {
    await this.db.customerAddress.deleteMany({
      where: { id, customerId: await this.customer(h) },
    });
    return { ok: true };
  }
  @Get("wishlist") async wishlist(@Headers("authorization") h: string) {
    const rows = await this.db.wishlistItem.findMany({
      where: { customerId: await this.customer(h) },
      include: { product: true },
    });
    return (
      await Promise.all(
        rows.map(async (row) => {
          const id = managedComboId(row.productId);
          if (id === null) return row.product.active ? row : null;
          const c = await findCombo(this.db, id);
          return c && comboIsVisible(c)
            ? { ...row, product: comboProduct(c) }
            : null;
        }),
      )
    ).filter((row) => row !== null);
  }
  @Put("wishlist/:id") async favorite(
    @Headers("authorization") h: string,
    @Param("id") productId: string,
  ) {
    const customerId = await this.customer(h);
    if (
      !(await ensureComboReference(this.db, productId)) &&
      !(await this.db.product.findFirst({
        where: { id: productId, active: true, category: { not: "combo" } },
      }))
    )
      throw new NotFoundException();
    return this.db.wishlistItem.upsert({
      where: { customerId_productId: { customerId, productId } },
      create: { customerId, productId },
      update: {},
    });
  }
  @Delete("wishlist/:id") async unfavorite(
    @Headers("authorization") h: string,
    @Param("id") productId: string,
  ) {
    await this.db.wishlistItem.deleteMany({
      where: { customerId: await this.customer(h), productId },
    });
    return { ok: true };
  }
  @Post("quote") async preview(
    @Headers("authorization") h: string,
    @Body() b: any,
  ) {
    const customerId = await this.customer(h);
    const plan = await this.planOrder(this.db, customerId, b);
    const promotion = b?.code
      ? await this.db.promotion.findUnique({
          where: { code: str(b.code).toUpperCase() },
        })
      : null;
    if (b?.code && !promotion) throw new BadRequestException("Unknown voucher");
    if (promotion && promotion.quantityLimit > 0 && await this.db.order.count({where:{promotionCode:promotion.code,status:{not:"cancelled"}}}) >= promotion.quantityLimit) throw new ConflictException("Voucher usage limit reached");
    try {
      return quote(plan.subtotal, promotion);
    } catch {
      throw new BadRequestException("Invalid voucher");
    }
  }
  @Get("cart") async cart(@Headers("authorization") h?: string) {
    const rows = await this.db.cartItem.findMany({
      where: { customerId: await this.customer(h) },
      include: { product: { include: { inventory: true } } },
    });
    return Promise.all(
      rows.map(async (row) => {
        const id = managedComboId(row.productId);
        if (id === null)
          return {
            ...row,
            product: {
              ...row.product,
              inventory: {
                quantity: row.product.active
                  ? (row.product.inventory?.quantity ?? 0)
                  : 0,
              },
            },
          };
        const c = await findCombo(this.db, id);
        return {
          ...row,
          product: c
            ? comboProduct(c)
            : { ...row.product, active: false, inventory: { quantity: 0 } },
        };
      }),
    );
  }
  @Put("cart/:id") async set(
    @Headers("authorization") h: string,
    @Param("id") productId: string,
    @Body() b: any,
  ) {
    const customerId = await this.customer(h),
      quantity = int(b?.quantity, 0, 99);
    if (!quantity) {
      await this.db.cartItem.deleteMany({ where: { customerId, productId } });
      return { ok: true };
    }
    if (
      !(await ensureComboReference(this.db, productId, quantity)) &&
      !(await this.db.product.findFirst({
        where: { id: productId, active: true, category: { not: "combo" } },
      }))
    )
      throw new NotFoundException();
    return this.db.cartItem.upsert({
      where: { customerId_productId: { customerId, productId } },
      create: { customerId, productId, quantity },
      update: { quantity },
    });
  }
  /** Quote and checkout share a single server-authoritative price, selection and stock plan.
   * Legacy comboIds requests are still supported and counted as one set per occurrence. */
  private async planOrder(
    tx: Prisma.TransactionClient,
    customerId: string,
    b: any,
  ) {
    const cart = await tx.cartItem.findMany({
      where: { customerId, ...selection(b) },
      include: { product: true },
      orderBy: { productId: "asc" },
    });
    if (b?.productIds && cart.length !== new Set(b.productIds).size)
      throw new ConflictException("Invalid cart selection");
    const managed = new Map<string, number>();
    const lines: {
      productId: string;
      quantity: number;
      unitPrice: number;
      sourceComboId?: string;
      unitCostAtSale?: number | null;
    }[] = [];
    for (const i of cart) {
      const id = managedComboId(i.productId);
      if (id !== null) {
        managed.set(id, (managed.get(id) ?? 0) + i.quantity);
        continue;
      }
      if (!i.product.active || i.product.category === "combo")
        throw new ConflictException("Inactive product");
      lines.push({
        productId: i.productId,
        quantity: i.quantity,
        unitPrice: i.product.price,
      });
    }
    if (b?.comboIds !== undefined) {
      if (
        !Array.isArray(b.comboIds) ||
        b.comboIds.length > 100 ||
        b.comboIds.some(
          (id: unknown) => typeof id !== "string" || !id || id.length > 200,
        )
      )
        throw new BadRequestException("Invalid combos");
      for (const id of b.comboIds as string[])
        managed.set(id, (managed.get(id) ?? 0) + 1);
    }
    const snapshots: {
      comboId: string;
      name: string;
      quantity: number;
      unitPrice: number;
    }[] = [];
    const now = new Date();
    for (const [id, qty] of managed) {
      const c = await findCombo(tx, id);
      if (!c) throw new ConflictException("Combo unavailable");
      try {
        lines.push(
          ...comboOrderLines(c, qty, now).map((line) => ({
            ...line,
            sourceComboId: id,
          })),
        );
        snapshots.push({
          comboId: id,
          name: c.name,
          quantity: qty,
          unitPrice: c.comboPrice,
        });
      } catch {
        throw new ConflictException("Combo unavailable or insufficient stock");
      }
    }
    if (!lines.length) throw new ConflictException("Empty cart");
    const subtotal = lines.reduce((n, i) => n + i.quantity * i.unitPrice, 0);
    const deductions = new Map<string, number>();
    for (const i of lines)
      deductions.set(
        i.productId,
        (deductions.get(i.productId) ?? 0) + i.quantity,
      );
    const stocks = await tx.inventory.findMany({
      where: { productId: { in: [...deductions.keys()] } },
    });
    const available = new Map(stocks.map((i) => [i.productId, i.quantity]));
    for (const [id, qty] of deductions)
      if (qty > (available.get(id) ?? 0))
        throw new ConflictException("Insufficient stock");
    const costRows = await tx.product.findMany({
      where: { id: { in: [...deductions.keys()] } },
      select: { id: true, costPrice: true, costKnown: true },
    });
    const costById = new Map(
      costRows.map((p) => [p.id, p.costKnown ? p.costPrice : null]),
    );
    for (const line of lines)
      line.unitCostAtSale = costById.get(line.productId) ?? null;
    return { cart, managed, lines, subtotal, deductions, snapshots };
  }

  private async decorateGroupItems(items: any[]) {
    return Promise.all(
      items.map(async (item) => {
        const comboId = managedComboId(item.productId);
        if (comboId === null) return item;
        const combo = await findCombo(this.db, comboId);
        return combo && comboIsVisible(combo)
          ? { ...item, product: comboProduct(combo) }
          : {
              ...item,
              product: {
                ...item.product,
                active: false,
                inventory: { quantity: 0 },
              },
            };
      }),
    );
  }
  private async groupView(id: string, customerId: string) {
    const group = await this.db.groupOrder.findUnique({
      where: { id },
      include: {
        order: { select: { id:true,status:true,total:true,subtotal:true,shippingFee:true,merchandiseDiscount:true,shippingDiscount:true } },
        owner: { select: { id: true, name: true } },
        members: {
          include: {
            customer: { select: { id: true, name: true } },
            items: {
              include: {
                product: {
                  select: {
                    id: true,
                    name: true,
                    price: true,
                    artType: true,
                    unit: true,
                    imagePath: true,
                    active: true,
                    inventory: { select: { quantity: true } },
                  },
                },
              },
            },
          },
          orderBy: { joinedAt: "asc" },
        },
        items: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                price: true,
                artType: true,
                unit: true,
                imagePath: true,
                active: true,
                inventory: { select: { quantity: true } },
              },
            },
            member: { select: { customerId: true } },
          },
        },
      },
    });
    if (!group) throw new NotFoundException("Group order not found");
    const isMember = group.members.some((m) => m.customerId === customerId);
    if (!isMember) throw new UnauthorizedException("Join this group first");
    const members = await Promise.all(
      group.members.map(async (m) => ({
        ...m,
        isMe: m.customerId === customerId,
        items: await this.decorateGroupItems(m.items),
      })),
    );
    const items = await this.decorateGroupItems(group.items);
    return {
      ...group,
      ownerCartSnapshot: undefined,
      checkoutInProgress: group.status==="LOCKED" && activeGroupCheckouts.has(id),
      members,
      items,
      isOwner: group.ownerId === customerId,
      isMember,
      total: items.reduce((sum, i) => sum + i.quantity * i.product.price, 0),
      itemCount: items.reduce((sum, i) => sum + i.quantity, 0),
    };
  }
  private async planGroupOrder(tx: Prisma.TransactionClient, groupId: string) {
    const items = await tx.groupOrderItem.findMany({
      where: { groupId },
      include: { product: true },
      orderBy: { productId: "asc" },
    });
    if (!items.length) throw new ConflictException("Group cart is empty");
    const managed = new Map<string, number>();
    const lines: {
      productId: string;
      quantity: number;
      unitPrice: number;
      sourceComboId?: string;
      unitCostAtSale?: number | null;
    }[] = [];
    const snapshots: {
      comboId: string;
      name: string;
      quantity: number;
      unitPrice: number;
    }[] = [];
    for (const item of items) {
      const comboId = managedComboId(item.productId);
      if (comboId !== null) {
        managed.set(comboId, (managed.get(comboId) ?? 0) + item.quantity);
        continue;
      }
      if (!item.product.active || item.product.category === "combo")
        throw new ConflictException("A product is unavailable");
      lines.push({
        productId: item.productId,
        quantity: item.quantity,
        unitPrice: item.product.price,
      });
    }
    const now = new Date();
    for (const [comboId, quantity] of managed) {
      const combo = await findCombo(tx, comboId);
      if (!combo) throw new ConflictException("Combo unavailable");
      try {
        lines.push(
          ...comboOrderLines(combo, quantity, now).map((line) => ({
            ...line,
            sourceComboId: comboId,
          })),
        );
        snapshots.push({
          comboId,
          name: combo.name,
          quantity,
          unitPrice: combo.comboPrice,
        });
      } catch {
        throw new ConflictException("Combo unavailable or insufficient stock");
      }
    }
    const subtotal = lines.reduce(
      (sum, line) => sum + line.quantity * line.unitPrice,
      0,
    );
    const deductions = new Map<string, number>();
    for (const line of lines)
      deductions.set(
        line.productId,
        (deductions.get(line.productId) ?? 0) + line.quantity,
      );
    const stocks = await tx.inventory.findMany({
      where: { productId: { in: [...deductions.keys()] } },
    });
    const available = new Map(
      stocks.map((row) => [row.productId, row.quantity]),
    );
    for (const [productId, quantity] of deductions)
      if (quantity > (available.get(productId) ?? 0))
        throw new ConflictException("Insufficient stock");
    const costRows = await tx.product.findMany({
      where: { id: { in: [...deductions.keys()] } },
      select: { id: true, costPrice: true, costKnown: true },
    });
    const costById = new Map(
      costRows.map((p) => [p.id, p.costKnown ? p.costPrice : null]),
    );
    for (const line of lines)
      line.unitCostAtSale = costById.get(line.productId) ?? null;
    return { items, managed, lines, snapshots, subtotal, deductions };
  }
  private async expireGroup(id: string) {
    const expired = await this.db.groupOrder.updateMany({
      where: { id, status: "OPEN", expiresAt: { lte: new Date() } },
      data: { status: "EXPIRED", revision: { increment: 1 } },
    });
    if(expired.count)invalidateGroup(id);
  }
  @Post("group-orders") async createGroupOrder(
    @Headers("authorization") h: string,
    @Body() b: any,
  ) {
    const ownerId = await this.customer(h),
      duration = int(b?.durationMinutes ?? 30, 15, 60);
    if (![15, 30, 60].includes(duration))
      throw new BadRequestException("Duration must be 15, 30 or 60 minutes");
    const name =
      typeof b?.name === "string" && b.name.trim()
        ? str(b.name, 100)
        : "Đơn nhóm DOP Mart";
    const group = await this.groupMutation(async (tx) => {
      const row = await tx.groupOrder.create({
        data: {
          inviteCode: randomToken(),
          name,
          ownerId,
          expiresAt: new Date(Date.now() + duration * 60000),
        },
      });
      const member = await tx.groupOrderMember.create({
        data: { groupId: row.id, customerId: ownerId },
      });
      const cart = await tx.cartItem.findMany({
        where: { customerId: ownerId },
        include: { product: { include: { inventory: true } } },
      });
      const initial: { productId: string; quantity: number }[] = [];
      for (const item of cart) {
        const comboId = managedComboId(item.productId);
        if (comboId !== null) {
          const combo = await findCombo(tx, comboId),
            available = combo ? comboAvailable(combo) : 0,
            quantity = Math.min(item.quantity, available);
          if(quantity!==item.quantity)throw new ConflictException("Cart stock changed; review your cart");
          if (quantity > 0)
            initial.push({ productId: item.productId, quantity });
        } else if (item.product.active && item.product.category !== "combo") {
          const quantity = Math.min(
            item.quantity,
            item.product.inventory?.quantity ?? 0,
          );
          if(quantity!==item.quantity)throw new ConflictException("Cart stock changed; review your cart");
          if (quantity > 0)
            initial.push({ productId: item.productId, quantity });
        } else { throw new ConflictException("Cart product unavailable"); }
      }
      if (initial.length)
        await tx.groupOrderItem.createMany({
          data: initial.map((i) => ({
            groupId: row.id,
            memberId: member.id,
            ...i,
          })),
        });
      if(initial.length)await this.planGroupOrder(tx,row.id);
      const ownerCartSnapshot = initial.flatMap((i) => {
        const original = cart.find((item) => item.productId === i.productId);
        return original
          ? [
              {
                productId: i.productId,
                quantity: original.quantity,
                copiedQuantity: i.quantity,
              },
            ]
          : [];
      });
      if (ownerCartSnapshot.length)
        await tx.groupOrder.update({
          where: { id: row.id },
          data: { ownerCartSnapshot },
        });
      return row;
    });
    return {
      ...(await this.groupView(group.id, ownerId)),
      inviteUrl: "/group-order/" + group.inviteCode,
    };
  }
  @Get("group-orders") async listMyGroupOrders(@Headers("authorization") h:string){
    const customerId=await this.customer(h);
    return this.db.groupOrder.findMany({where:{OR:[{ownerId:customerId},{members:{some:{customerId}},status:{in:["OPEN","LOCKED","ORDERED"]}}]},orderBy:{createdAt:"desc"},select:{id:true,inviteCode:true,name:true,status:true,expiresAt:true,ownerId:true,order:{select:{status:true,total:true}},createdAt:true}}).then(rows=>rows.map(({ownerId,...row})=>({...row,isOwner:ownerId===customerId})));
  }
  @Get("group-orders/invite/:code") async groupInvite(
    @Headers("authorization") h: string,
    @Param("code") code: string,
  ) {
    const customerId = await this.customer(h),
      group = await this.db.groupOrder.findUnique({
        where: { inviteCode: code },
        select: { id: true },
      });
    if (!group) throw new NotFoundException("Invite link not found");
    await this.expireGroup(group.id);
    const row = await this.db.groupOrder.findUnique({
      where: { id: group.id },
      include: {
        owner: { select: { id: true, name: true } },
        members: { select: { customerId: true } },
      },
    });
    if (!row) throw new NotFoundException();
    const isMember = row.members.some((m) => m.customerId === customerId);
    if (isMember) return this.groupView(group.id, customerId);
    return {
      id:row.id, name:row.name, inviteCode:row.inviteCode, ownerId:row.ownerId, owner:row.owner, status:row.status, expiresAt:row.expiresAt, revision:row.revision,
      isOwner: row.ownerId === customerId,
      isMember,
      inviteUrl: "/group-order/" + code,
    };
  }
  @Post("group-orders/join") async joinGroupOrder(
    @Headers("authorization") h: string, @Body() b: any,
  ) {
    const customerId = await this.customer(h), code = str(b?.inviteCode, 200);
    const id = await this.groupMutation(async tx => {
      const group = await tx.groupOrder.findUnique({where:{inviteCode:code},include:{members:true}});
      if (!group) throw new NotFoundException("Invite link not found");
      if (group.members.some(m=>m.customerId===customerId)) return group.id;
      if (!groupIsOpen(group.status,group.expiresAt)) throw new ConflictException("Group is closed");
      await tx.groupOrderMember.create({data:{groupId:group.id,customerId}});
      await tx.groupOrder.update({where:{id:group.id},data:{revision:{increment:1}}});
      return group.id;
    });
    invalidateGroup(id);
    return this.groupView(id,customerId);
  }
  private async groupMutation<T>(fn:(tx:Prisma.TransactionClient)=>Promise<T>):Promise<T>{
    try{return await this.db.$transaction(fn,{isolationLevel:"Serializable"});}
    catch(e){if((e as {code?:string})?.code==="P2034")throw new ConflictException("Group changed; refresh and retry");throw e;}
  }
  @Post("group-orders/:id/ready") async readyGroupOrder(
    @Headers("authorization") h:string,@Param("id") id:string,
  ){
    const customerId=await this.customer(h);
    await this.groupMutation(async tx=>{
      const group=await tx.groupOrder.findUnique({where:{id},include:{members:true}});
      if(!group)throw new NotFoundException();
      const member=group.members.find(m=>m.customerId===customerId);
      if(!member)throw new UnauthorizedException();
      if(member.readyAt)return;
      if(!groupIsOpen(group.status,group.expiresAt))throw new ConflictException("Group is closed");
      if(!(await tx.groupOrderItem.count({where:{groupId:id}})))throw new ConflictException("Cannot ready an empty group");
      const now=new Date();
      await tx.groupOrderMember.update({where:{id:member.id},data:{readyAt:now}});
      await tx.groupOrder.update({where:{id},data:{revision:{increment:1},}});
    });
    invalidateGroup(id);
    return this.groupView(id,customerId);
  }
  @Post("group-orders/:id/unready") async unreadyGroupOrder(@Headers("authorization") h:string,@Param("id") id:string){
    const customerId=await this.customer(h);
    await this.groupMutation(async tx=>{
      const group=await tx.groupOrder.findUnique({where:{id},include:{members:true}});
      if(!group)throw new NotFoundException();
      const member=group.members.find(m=>m.customerId===customerId);
      if(!member)throw new UnauthorizedException();
      if(!groupIsOpen(group.status,group.expiresAt))throw new ConflictException("Group is closed");
      await tx.groupOrderMember.update({where:{id:member.id},data:{readyAt:null}});
      await tx.groupOrder.update({where:{id},data:{revision:{increment:1}}});
    });
    invalidateGroup(id);return this.groupView(id,customerId);
  }
  @Post("group-orders/:id/leave") async leaveGroupOrder(@Headers("authorization") h:string,@Param("id") id:string){
    const customerId=await this.customer(h);
    await this.groupMutation(async tx=>{
      const group=await tx.groupOrder.findUnique({where:{id},include:{members:true}});
      if(!group)throw new NotFoundException();
      if(!groupIsOpen(group.status,group.expiresAt))throw new ConflictException("Group is closed");
      if(group.ownerId===customerId)throw new ConflictException("Owner cannot leave without transferring ownership");
      const member=group.members.find(m=>m.customerId===customerId);
      if(!member)return;
      await tx.groupOrderItem.deleteMany({where:{memberId:member.id}});
      await tx.groupOrderMember.delete({where:{id:member.id}});
      await tx.groupOrder.update({where:{id},data:{revision:{increment:1}}});
    });
    invalidateGroup(id);return {ok:true};
  }
  @Sse("group-orders/:id/events")
  @Header("X-Accel-Buffering", "no")
  async groupEvents(@Headers("authorization") h:string,@Param("id") id:string){
    const customerId=await this.customer(h);
    const member=await this.db.groupOrderMember.findUnique({where:{groupId_customerId:{groupId:id,customerId}}});
    if(!member)throw new UnauthorizedException("Join this group first");
    const hash=digest(h.slice(7));
    return merge(
      of("sync"),
      groupInvalidations.pipe(filter(event=>event.groupId===id),map(()=>"sync")),
      interval(15000).pipe(map(()=>"heartbeat")),
    ).pipe(
      concatMap(async kind=>{
        const session=await this.db.customerSession.findUnique({where:{hash}});
        return session && session.customerId===customerId && session.expiresAt>new Date()?kind:null;
      }),
      takeWhile(kind=>kind!==null),
      map(kind=>({data:{kind}})),
      takeUntil(timer(300000)),
    );
  }
  @Get("group-orders/:id") async getGroupOrder(
    @Headers("authorization") h: string,
    @Param("id") id: string,
  ) {
    const customerId = await this.customer(h);
    await this.expireGroup(id);
    return this.groupView(id, customerId);
  }
  @Put("group-orders/:id/items/:productId") async setGroupOrderItem(
    @Headers("authorization") h: string,
    @Param("id") id: string,
    @Param("productId") productId: string,
    @Body() b: any,
  ) {
    const customerId = await this.customer(h),
      quantity = int(b?.quantity, 0, 99);
    try {
      const result = await this.db.$transaction(
        async (tx) => {
          const group = await tx.groupOrder.findUnique({
            where: { id },
            include: { members: true },
          });
          if (!group) throw new NotFoundException();
          if (!groupIsOpen(group.status, group.expiresAt))
            throw new ConflictException("Group is closed");
          const member = group.members.find((m) => m.customerId === customerId);
          if (!member)
            throw new UnauthorizedException("Join this group first");
          if (
            !groupCanEditOwnItems(
              group.status,
              group.expiresAt,
              Boolean(member),
            )
          )
            throw new UnauthorizedException("Join this group first");
          if (member.readyAt) await tx.groupOrderMember.update({where:{id:member.id},data:{readyAt:null}});
          await tx.groupOrder.update({where:{id},data:{revision:{increment:1}}});
          if (quantity === 0) {
            const own = await tx.groupOrderItem.findUnique({where:{memberId_productId:{memberId:member.id,productId}}});
            if(b?.expectedQuantity!==undefined && int(b.expectedQuantity,0,99)!==(own?.quantity??0))throw new ConflictException("Quantity changed; refresh and retry");
            await tx.groupOrderItem.deleteMany({
              where: { memberId: member.id, productId },
            });
            return { ok: true };
          }
          const own = await tx.groupOrderItem.findUnique({where:{memberId_productId:{memberId:member.id,productId}}});
          if(b?.expectedQuantity!==undefined && int(b.expectedQuantity,0,99)!==(own?.quantity??0))throw new ConflictException("Quantity changed; refresh and retry");
          const comboId = managedComboId(productId);
          const existing = await tx.groupOrderItem.findMany({
            where: { groupId: id, productId },
          });
          const others = existing
            .filter((i) => i.memberId !== member.id)
            .reduce((sum, i) => sum + i.quantity, 0);
          if (comboId !== null) {
            const combo = await findCombo(tx, comboId);
            if (!combo || !comboIsVisible(combo))
              throw new NotFoundException("Combo unavailable");
            if (others + quantity > comboAvailable(combo))
              throw new ConflictException(
                "Insufficient combo stock for group quantity",
              );
            await ensureComboReference(tx, productId, quantity);
          } else {
            const product = await tx.product.findFirst({
              where: {
                id: productId,
                active: true,
                category: { not: "combo" },
              },
              include: { inventory: true },
            });
            if (!product) throw new NotFoundException("Product unavailable");
            if (others + quantity > (product.inventory?.quantity ?? 0))
              throw new ConflictException(
                "Insufficient stock for group quantity",
              );
          }
          await tx.groupOrderItem.upsert({
            where: { memberId_productId: { memberId: member.id, productId } },
            create: { groupId: id, memberId: member.id, productId, quantity },
            update: { quantity },
          });
          await this.planGroupOrder(tx,id);
          return { ok: true };
        },
        { isolationLevel: "Serializable" },
      );
      invalidateGroup(id);
      return result;
    } catch (e) {
      if ((e as { code?: string })?.code === "P2034")
        throw new ConflictException(
          "Group changed while updating; refresh and retry",
        );
      throw e;
    }
  }
  @Post("group-orders/:id/close") async closeGroupOrder(
    @Headers("authorization") h:string,@Param("id") id:string,
  ){
    const customerId=await this.customer(h);
    await this.groupMutation(async tx=>{
      const group=await tx.groupOrder.findUnique({where:{id},include:{members:true}});
      if(!group)throw new NotFoundException();
      if(group.ownerId!==customerId)throw new UnauthorizedException();
      if(!groupIsOpen(group.status,group.expiresAt))throw new ConflictException("Group is closed");
      if(!group.members.every(m=>m.readyAt))throw new ConflictException("Members are not ready");
      await this.planGroupOrder(tx,id);
      await tx.groupOrder.update({where:{id},data:{status:"LOCKED",closedAt:new Date(),revision:{increment:1}}});
    });
    invalidateGroup(id);
    return this.groupView(id,customerId);
  }
  @Post("group-orders/:id/reopen") async reopenGroupOrder(
    @Headers("authorization") h:string,@Param("id") id:string,
  ){
    const customerId=await this.customer(h);
    await this.groupMutation(async tx=>{
      const group=await tx.groupOrder.findUnique({where:{id}});
      if(!group)throw new NotFoundException();
      if(group.ownerId!==customerId)throw new UnauthorizedException();
      if(group.status!=="LOCKED"||group.orderId||activeGroupCheckouts.has(id))throw new ConflictException("Group cannot be reopened");
      await tx.groupOrderMember.updateMany({where:{groupId:id},data:{readyAt:null}});
      await tx.groupOrder.update({where:{id},data:{status:"OPEN",closedAt:null,expiresAt:new Date(Math.max(group.expiresAt.getTime(),Date.now()+30*60000)),revision:{increment:1}}});
    });
    invalidateGroup(id);
    return this.groupView(id,customerId);
  }
  @Post("group-orders/:id/cancel") async cancelGroupOrder(@Headers("authorization") h:string,@Param("id") id:string){
    const customerId=await this.customer(h);
    await this.groupMutation(async tx=>{
      const group=await tx.groupOrder.findUnique({where:{id}});
      if(!group)throw new NotFoundException();
      if(group.ownerId!==customerId)throw new UnauthorizedException();
      if(group.status==="CANCELLED")return;
      if(!["OPEN","LOCKED"].includes(group.status)||group.orderId||activeGroupCheckouts.has(id))throw new ConflictException("Group cannot be cancelled");
      await tx.groupOrder.update({where:{id},data:{status:"CANCELLED",closedAt:new Date(),revision:{increment:1}}});
    });
    invalidateGroup(id);
    return this.groupView(id,customerId);
  }
  @Post("group-orders/:id/extend") async extendGroupOrder(
    @Headers("authorization") h:string,@Param("id") id:string,@Body() b:any,
  ){
    const customerId=await this.customer(h),minutes=int(b?.minutes??30,15,60);
    if(![15,30,60].includes(minutes))throw new BadRequestException("Invalid duration");
    await this.groupMutation(async tx=>{
      const group=await tx.groupOrder.findUnique({where:{id}});
      if(!group)throw new NotFoundException();
      if(group.ownerId!==customerId)throw new UnauthorizedException();
      if(!groupIsOpen(group.status,group.expiresAt))throw new ConflictException("Group cannot be extended");
      await tx.groupOrder.update({where:{id},data:{expiresAt:new Date(Date.now()+minutes*60000),revision:{increment:1}}});
    });
    invalidateGroup(id);
    return this.groupView(id,customerId);
  }
  @Post("group-orders/:id/quote") async quoteGroupOrder(
    @Headers("authorization") h: string,
    @Param("id") id: string,
    @Body() b: any,
  ) {
    const customerId = await this.customer(h),
      group = await this.db.groupOrder.findUnique({ where: { id } });
    if (!group) throw new NotFoundException();
    if (group.ownerId !== customerId) throw new UnauthorizedException();
    if (!groupCanCheckout(group.status, true))
      throw new ConflictException("Close the group before checkout");
    const plan = await this.planGroupOrder(this.db, id);
    const promotion = b?.code
      ? await this.db.promotion.findUnique({
          where: { code: str(b.code).toUpperCase() },
        })
      : null;
    if (b?.code && !promotion) throw new BadRequestException("Unknown voucher");
    if (promotion && promotion.quantityLimit > 0 && await this.db.order.count({where:{promotionCode:promotion.code,status:{not:"cancelled"}}}) >= promotion.quantityLimit) throw new ConflictException("Voucher usage limit reached");
    try {
      return quote(plan.subtotal, promotion);
    } catch {
      throw new BadRequestException("Invalid voucher");
    }
  }
  @Post("group-orders/:id/checkout") async checkoutGroupOrder(
    @Headers("authorization") h: string,
    @Param("id") id: string,
    @Body() b: any,
  ) {
    const customerId = await this.customer(h),
      key = str(b?.key, 100),
      address = str(b?.address, 500),
      phone = str(b?.phone, 30),
      recipient = str(b?.recipient, 200);
    if (b?.payment !== "cod") throw new BadRequestException("COD only");
    const before=await this.db.groupOrder.findUnique({where:{id},select:{ownerId:true,status:true}});
    if(!before)throw new NotFoundException();
    if(before.ownerId!==customerId)throw new UnauthorizedException();
    if(activeGroupCheckouts.has(id))throw new ConflictException("Checkout already in progress");
    activeGroupCheckouts.add(id);
    invalidateGroup(id);
    try {
      const result = await this.db.$transaction(
        async (tx) => {
          const group = await tx.groupOrder.findUnique({ where: { id } });
          if (!group) throw new NotFoundException();
          if (group.ownerId !== customerId) throw new UnauthorizedException();
          const clearUnchangedOwnerCartItems = async () => {
            const snapshot = group.ownerCartSnapshot;
            if (!Array.isArray(snapshot) || !snapshot.length) return;
            const productIds = snapshot.flatMap((entry: any) =>
              entry && typeof entry.productId === "string"
                ? [entry.productId]
                : [],
            );
            if (!productIds.length) return;
            const [current, ownerMember] = await Promise.all([
              tx.cartItem.findMany({
                where: {
                  customerId,
                  productId: { in: [...new Set(productIds)] },
                },
                select: { productId: true, quantity: true },
              }),
              tx.groupOrderMember.findUnique({
                where: { groupId_customerId: { groupId: id, customerId } },
                include: {
                  items: { select: { productId: true, quantity: true } },
                },
              }),
            ]);
            const changes = groupOwnerCartCleanupPlan(
              snapshot,
              current,
              ownerMember?.items ?? [],
            );
            for (const change of changes) {
              const where = {
                customerId_productId: {
                  customerId,
                  productId: change.productId,
                },
              };
              if (change.remainingQuantity === 0)
                await tx.cartItem.deleteMany({
                  where: { customerId, productId: change.productId },
                });
              else
                await tx.cartItem.updateMany({
                  where: { customerId, productId: change.productId },
                  data: { quantity: change.remainingQuantity },
                });
            }
          };
          if (group.status === "ORDERED" && group.orderId) {
            const done = await tx.order.findUnique({
              where: { id: group.orderId },
              include: { items: true, combos: true },
            });
            if (done) {
              return done;
            }
          }
          if (!groupCanCheckout(group.status, group.ownerId === customerId))
            throw new ConflictException("Group must be locked before checkout");
          const checkoutKey = "GROUP:" + id + ":" + key;
          const existing = await tx.order.findUnique({
            where: { customerId_checkoutKey: { customerId, checkoutKey } },
            include: { items: true, combos: true },
          });
          if (existing) {
            await clearUnchangedOwnerCartItems();
            await tx.groupOrder.update({
              where: { id },
              data: { status: "ORDERED", orderId: existing.id, revision: { increment: 1 } },
            });
            return existing;
          }
          const plan = await this.planGroupOrder(tx, id);
          const promotion = b?.code
            ? await tx.promotion.findUnique({
                where: { code: str(b.code).toUpperCase() },
              })
            : null;
          if (b?.code && !promotion)
            throw new BadRequestException("Unknown voucher");
    if (promotion && promotion.quantityLimit > 0 && await tx.order.count({where:{promotionCode:promotion.code,status:{not:"cancelled"}}}) >= promotion.quantityLimit) throw new ConflictException("Voucher usage limit reached");
          let totals;
          try {
            totals = quote(plan.subtotal, promotion);
          } catch {
            throw new BadRequestException("Invalid voucher or total");
          }
          if (
            b?.expectedTotal !== undefined &&
            int(b.expectedTotal, 0) !== totals.total
          )
            throw new ConflictException(
              "Group total changed; review the quote again",
            );
          const order = await tx.order.create({
            data: {
              customerId,
              checkoutKey,
              address,
              phone,
              recipient,
              payment: "cod",
              ...totals,
              promotionCode: promotion?.code ?? null,
              promotionKind: promotion?.kind ?? null,
              promotionValue: promotion?.value ?? null,
              items: { create: plan.lines },
              combos: { create: plan.snapshots },
            },
            include: { items: true, combos: true },
          });
          for (const [comboId, quantity] of plan.managed)
            await tx.combo.update({
              where: { id: comboId },
              data: { quantitySold: { increment: quantity } },
            });
          for (const [productId, quantity] of plan.deductions) {
            const updated = await tx.inventory.updateMany({
              where: { productId, quantity: { gte: quantity } },
              data: { quantity: { decrement: quantity } },
            });
            if (updated.count !== 1)
              throw new ConflictException("Insufficient stock");
            await tx.stockMovement.create({
              data: {
                productId,
                delta: -quantity,
                reason: "GROUP_ORDER:" + id + ":" + order.id,
                staffId: "SYSTEM",
              },
            });
          }
          await clearUnchangedOwnerCartItems();
          await tx.groupOrder.update({
            where: { id },
            data: {
              status: "ORDERED",
              revision: { increment: 1 },
              orderId: order.id,
              closedAt: new Date(),
            },
          });
          return order;
        },
        { isolationLevel: "Serializable" },
      );
      invalidateGroup(id);
      return result;
    } catch (e) {
      const code = (e as { code?: string })?.code;
      if (code === "P2002" || code === "P2034") {
        const group = await this.db.groupOrder.findUnique({ where: { id } });
        if (group?.ownerId === customerId && group.orderId) {
          const order = await this.db.order.findUnique({
            where: { id: group.orderId },
            include: { items: true, combos: true },
          });
          if (order) { invalidateGroup(id); return order; }
        }
        if (code === "P2034")
          throw new ConflictException("Group changed; retry");
      }
      throw e;
    } finally {
      activeGroupCheckouts.delete(id);
      invalidateGroup(id);
    }
  }
  @Get("orders") async orders(@Headers("authorization") h?: string) {
    return this.db.order.findMany({
      where: { customerId: await this.customer(h) },
      include: {
        items: true,
        combos: true,
        groupOrder: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
    });
  }
  @Post("checkout") async checkout(
    @Headers("authorization") h: string,
    @Body() b: any,
  ) {
    const customerId = await this.customer(h),
      key = str(b?.key, 100),
      address = str(b?.address, 500),
      phone = str(b?.phone, 30),
      recipient = str(b?.recipient, 200);
    if (b?.payment !== "cod") throw new BadRequestException("COD only");
    try {
      return await this.db.$transaction(
        async (tx) => {
          const existing = await tx.order.findUnique({
            where: { customerId_checkoutKey: { customerId, checkoutKey: key } },
            include: { items: true, combos: true },
          });
          if (existing) return existing;
          const plan = await this.planOrder(tx, customerId, b);
          const promotion = b.code
            ? await tx.promotion.findUnique({
                where: { code: str(b.code).toUpperCase() },
              })
            : null;
          if (b.code && !promotion)
            throw new BadRequestException("Unknown voucher");
    if (promotion && promotion.quantityLimit > 0 && await tx.order.count({where:{promotionCode:promotion.code,status:{not:"cancelled"}}}) >= promotion.quantityLimit) throw new ConflictException("Voucher usage limit reached");
          let totals;
          try {
            totals = quote(plan.subtotal, promotion);
          } catch {
            throw new BadRequestException("Invalid voucher or total");
          }
          if (b.expectedTotal !== undefined && (!Number.isSafeInteger(b.expectedTotal) || b.expectedTotal !== totals.total)) throw new ConflictException("Total changed; review the quote again");
          const order = await tx.order.create({
            data: {
              customerId,
              checkoutKey: key,
              address,
              phone,
              recipient,
              payment: "cod",
              ...totals,
              promotionCode: promotion?.code ?? null,
              promotionKind: promotion?.kind ?? null,
              promotionValue: promotion?.value ?? null,
              items: { create: plan.lines },
              combos: { create: plan.snapshots },
            },
            include: { items: true, combos: true },
          });
          for (const [id, qty] of plan.managed)
            await tx.combo.update({
              where: { id },
              data: { quantitySold: { increment: qty } },
            });
          for (const [productId, quantity] of plan.deductions) {
            const r = await tx.inventory.updateMany({
              where: { productId, quantity: { gte: quantity } },
              data: { quantity: { decrement: quantity } },
            });
            if (r.count !== 1)
              throw new ConflictException("Insufficient stock");
            await tx.stockMovement.create({
              data: {
                productId,
                delta: -quantity,
                reason: "ORDER:" + order.id,
                staffId: "SYSTEM",
              },
            });
          }
          await tx.cartItem.deleteMany({
            where: {
              customerId,
              productId: { in: plan.cart.map((i) => i.productId) },
            },
          });
          return order;
        },
        { isolationLevel: "Serializable" },
      );
    } catch (e) {
      const code = (e as { code?: string })?.code;
      if (code === "P2002" || code === "P2034") {
        const existing = await this.db.order.findUnique({
          where: { customerId_checkoutKey: { customerId, checkoutKey: key } },
          include: { items: true, combos: true },
        });
        if (existing) return existing;
        if (code === "P2034")
          throw new ConflictException("Cart changed; retry");
      }
      throw e;
    }
  }
}
@Controller("admin")
@UseGuards(StaffGuard)
export class CommerceAdminController {
  constructor(private db: PrismaService) {}
  @Get("orders") @RequireRoles(...sales) async orders() {
    const orders = await this.db.order.findMany({
      include: {
        items: true,
        combos: true,
        customer: { select: { name: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    const statuses = ["confirmed", "shipping", "completed", "cancelled"];
    const actions = orders.flatMap((o) =>
      statuses.map((status) => "ORDER:" + o.id + ":" + status),
    );
    const logs = actions.length
      ? await this.db.auditLog.findMany({
          where: { action: { in: actions } },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          select: { id: true, action: true, staffId: true, createdAt: true },
        })
      : [];
    const staffIds = [
      ...new Set(logs.flatMap((log) => (log.staffId ? [log.staffId] : []))),
    ];
    const staff = staffIds.length
      ? await this.db.staff.findMany({
          where: { id: { in: staffIds } },
          select: { id: true, name: true },
        })
      : [];
    const names = new Map(staff.map((s) => [s.id, s.name]));
    const histories = new Map<
      string,
      {
        id: string;
        status: string;
        staffId: string | null;
        staffName: string | null;
        createdAt: Date;
      }[]
    >();
    for (const log of logs) {
      const last = log.action.lastIndexOf(":");
      const orderId = log.action.slice(6, last);
      const history = histories.get(orderId) ?? [];
      history.push({
        id: log.id,
        status: log.action.slice(last + 1),
        staffId: log.staffId,
        staffName: log.staffId ? (names.get(log.staffId) ?? null) : null,
        createdAt: log.createdAt,
      });
      histories.set(orderId, history);
    }
    return orders.map((o) => ({
      ...o,
      statusHistory: histories.get(o.id) ?? [],
    }));
  }
  @Patch("orders/:id") @RequireRoles(...sales) async status(
    @Param("id") id: string,
    @Body() b: any,
    @Req() req: any,
  ) {
    const result = await this.db.$transaction(
      async (tx) => {
        const o = await tx.order.findUnique({
          where: { id },
          include: { items: true, combos: true },
        });
        if (!o) throw new NotFoundException();
        const status = str(b?.status);
        if (!transition(o.status, status))
          throw new ConflictException("Invalid transition");
        const r = await tx.order.updateMany({
          where: { id, status: o.status },
          data: { status },
        });
        if (r.count !== 1) throw new ConflictException();
        if (status === "cancelled")
          for (const combo of o.combos) {
            const restored = await tx.combo.updateMany({
              where: {
                id: combo.comboId,
                quantitySold: { gte: combo.quantity },
              },
              data: { quantitySold: { decrement: combo.quantity } },
            });
            if (restored.count !== 1)
              throw new ConflictException("Cannot restore combo quota");
          }
        if (status === "cancelled") {
          const returnedByProduct = new Map<string, typeof o.items>();
          for (const item of o.items) {
            const lines = returnedByProduct.get(item.productId) ?? [];
            lines.push(item);
            returnedByProduct.set(item.productId, lines);
          }
          for (const [productId, lines] of returnedByProduct) {
            const returnedQuantity = lines.reduce((sum, line) => sum + line.quantity, 0);
            const allReturnedCostsKnown = lines.every(
              (line) => line.unitCostAtSale !== null && line.unitCostAtSale !== undefined,
            );
            const returnedCostTotal = allReturnedCostsKnown
              ? lines.reduce(
                  (sum, line) => sum + BigInt(line.quantity) * BigInt(line.unitCostAtSale!),
                  0n,
                )
              : null;
            const current = await tx.inventory.findUnique({
              where: { productId },
              include: { product: { select: { costPrice: true, costKnown: true } } },
            });
            if (!current || current.quantity > 2147483647 - returnedQuantity)
              throw new ConflictException("Cannot restore stock");
            const restored = await tx.inventory.updateMany({
              where: {
                productId,
                quantity: { lte: 2147483647 - returnedQuantity },
              },
              data: { quantity: { increment: returnedQuantity } },
            });
            if (restored.count !== 1)
              throw new ConflictException("Cannot restore stock");
            if (allReturnedCostsKnown && returnedCostTotal !== null) {
              const nextQuantity = current.quantity + returnedQuantity;
              if (current.quantity === 0) {
                const restoredAverage = weightedAverageCost(
                  0,
                  0,
                  returnedCostTotal,
                  returnedQuantity,
                );
                await tx.product.update({
                  where: { id: productId },
                  data: { costPrice: restoredAverage, costKnown: true },
                });
              } else if (current.product.costKnown) {
                const nextCost = weightedAverageCost(
                  current.quantity,
                  current.product.costPrice,
                  BigInt(returnedCostTotal),
                  nextQuantity,
                );
                await tx.product.update({
                  where: { id: productId },
                  data: { costPrice: nextCost, costKnown: true },
                });
              }
            } else {
              await tx.product.update({
                where: { id: productId },
                data: { costKnown: false },
              });
            }
            await tx.stockMovement.create({
              data: {
                productId,
                delta: returnedQuantity,
                reason: "CANCEL:" + id,
                staffId: req.staff.id,
              },
            });
          }
        }
        await tx.auditLog.create({
          data: { staffId: req.staff.id, action: "ORDER:" + id + ":" + status },
        });
        const group = await tx.groupOrder.findUnique({where:{orderId:id},select:{id:true}});
        if(group)await tx.groupOrder.update({where:{id:group.id},data:{revision:{increment:1}}});
        return { ok: true, groupId:group?.id };
      },
      { isolationLevel: "Serializable" },
    );
    if(result.groupId)invalidateGroup(result.groupId);
    return {ok:true};
  }
  @Get("promotions") @RequireRoles(...managers) promotions() {
    return this.db.promotion.findMany();
  }
  @Put("promotions/:code") @RequireRoles(...managers) async promotion(
    @Param("code") raw: string,
    @Body() b: any,
    @Req() req: any,
  ) {
    const code = str(raw, 50).toUpperCase(),
      kind = str(b?.kind),
      value = int(b?.value, 1, kind === "percent" ? 100 : 100000000),
      minimum = int(b?.minimum);
    if (
      !["fixed", "percent", "shipping"].includes(kind) ||
      typeof b.active !== "boolean"
    )
      throw new BadRequestException();
    const startsAt = b.startsAt ? new Date(str(b.startsAt)) : null,
      endsAt = b.endsAt ? new Date(str(b.endsAt)) : null;
    if (
      (startsAt && !Number.isFinite(+startsAt)) ||
      (endsAt && !Number.isFinite(+endsAt)) ||
      (startsAt && endsAt && startsAt >= endsAt)
    )
      throw new BadRequestException("Invalid dates");
    const data = {
      kind,
      value,
      minimum,
      ...(b.quantityLimit === undefined ? {} : {quantityLimit:int(b.quantityLimit)}),
      active: b.active as boolean,
      startsAt,
      endsAt,
    };
    return this.db.$transaction(async (tx) => {
      const p = await tx.promotion.upsert({
        where: { code },
        create: { code, ...data },
        update: data,
      });
      await tx.auditLog.create({
        data: { staffId: req.staff.id, action: "PROMOTION:" + code },
      });
      return p;
    });
  }
}
