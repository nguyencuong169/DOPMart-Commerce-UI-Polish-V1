import { BadRequestException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import type { PrismaService } from "./prisma.service";
import { publishCustomerInbox, publishDashboardChanges, publishStaffInbox } from "./notification-events";

type OrderAudience = {
  id: string;
  customerId: string;
};

type GroupAudience = {
  inviteCode: string;
  members: Array<{ customerId: string }>;
};

const latestLimit = 50;
const newest: Prisma.CustomerNotificationOrderByWithRelationInput[] = [{ createdAt: "desc" }, { id: "desc" }];
const publicFields = { id: true, kind: true, title: true, body: true, href: true, createdAt: true } as const;
const statusCopy = {
  confirmed: ["Đơn hàng đã xác nhận", "DOP Mart đang chuẩn bị đơn."],
  shipping: ["Đơn hàng đang giao", "Đơn của bạn đang trên đường giao."],
  completed: ["Đã giao hàng", "Đơn hàng của bạn đã giao thành công."],
  cancelled: ["Đơn hàng đã hủy", "Đơn hàng đã hủy. Bạn không cần thanh toán."],
} as const;
const orderHref = (id: string) => "/orders?order=" + encodeURIComponent(id);
const withOrderReference = (body: string, id: string) => body + " Mã đơn #" + (id.length > 8 ? "…" + id.slice(-8) : id) + ".";

/** Use the checkout/transition transaction so failed or retried operations never emit phantom events. */
async function notifyOrderCustomers(
  tx: Prisma.TransactionClient,
  order: OrderAudience,
  group: GroupAudience | null,
  kind: string,
  title: string,
  body: string,
) {
  const customerIds = new Set([order.customerId, ...(group?.members.map(m => m.customerId) ?? [])]);
  await tx.customerNotification.createMany({
    data: [...customerIds].map(customerId => ({
      customerId,
      kind,
      title,
      body: withOrderReference(body, order.id),
      // Colleagues can view the shared room, not the owner's personal order or billing.
      href: customerId === order.customerId || !group
        ? orderHref(order.id)
        : "/group-order/" + encodeURIComponent(group.inviteCode),
    })),
  });
  await publishCustomerInbox(tx, customerIds);
}

export async function notifyOrderPlaced(tx: Prisma.TransactionClient, order: OrderAudience, group: GroupAudience | null = null) {
  await tx.staffNotification.create({
    data: {
      kind: "order_placed",
      title: group ? "Có đơn đặt nhóm mới" : "Có đơn hàng mới",
      body: withOrderReference("Mở đơn để kiểm tra và xác nhận.", order.id),
      href: orderHref(order.id),
    },
  });
  await publishStaffInbox(tx);
  await publishDashboardChanges(tx, "orders", "stock");
  await notifyOrderCustomers(
    tx, order, group, "order_placed",
    group ? "Đã đặt đơn nhóm" : "Đã đặt hàng",
    group ? "Đơn nhóm đang chờ DOP Mart xác nhận." : "Đơn của bạn đang chờ DOP Mart xác nhận.",
  );
}

export async function notifyOrderStatus(tx: Prisma.TransactionClient, order: OrderAudience, status: string, group: GroupAudience | null) {
  if (!Object.hasOwn(statusCopy, status)) return;
  const copy = statusCopy[status as keyof typeof statusCopy];
  await notifyOrderCustomers(tx, order, group, "order_" + status, copy[0], copy[1]);
}

export async function customerInbox(db: PrismaService, customerId: string) {
  const [items, unreadCount] = await db.$transaction([
    db.customerNotification.findMany({
      where: { customerId }, orderBy: newest, take: latestLimit, select: { ...publicFields, readAt: true },
    }),
    db.customerNotification.count({ where: { customerId, readAt: null } }),
  ], { isolationLevel: "RepeatableRead" });
  return { items, unreadCount };
}

// Separate from the legacy bell endpoint: filters apply before the page limit.
const historyPageSize = 20;
const historyKinds = {
  group: { href: { startsWith: "/group-order/" } },
  order: { AND: [
    { OR: [{ kind: { startsWith: "order_" } }, { href: { startsWith: "/orders?order=" } }] },
    { OR: [{ href: null }, { NOT: { href: { startsWith: "/group-order/" } } }] },
  ] },
  promotions: { kind: "announcement_promotions" },
  news: { kind: "announcement_news" },
} satisfies Record<string, Prisma.CustomerNotificationWhereInput>;

export async function customerInboxHistory(db: PrismaService, customerId: string, kind: unknown, before: unknown) {
  if ((kind !== undefined && (typeof kind !== "string" ||
      (kind !== "all" && kind !== "unread" && !Object.hasOwn(historyKinds, kind)))) ||
      (before !== undefined && (typeof before !== "string" || !/^[a-zA-Z0-9_-]{1,200}$/.test(before)))) {
    throw new BadRequestException("Invalid notification history query");
  }
  return db.$transaction(async tx => {
    const anchor = typeof before === "string"
      ? await tx.customerNotification.findFirst({ where: { id: before, customerId }, select: { id: true, createdAt: true } })
      : null;
    // The boundary belongs to this customer and can be read after the page is fetched.
    if (before !== undefined && !anchor) throw new BadRequestException("Invalid notification history cursor");
    const category = typeof kind === "string" && Object.hasOwn(historyKinds, kind)
      ? historyKinds[kind as keyof typeof historyKinds] : {};
    const [rows, unreadCount] = await Promise.all([
      tx.customerNotification.findMany({
        where: {
          customerId, ...(kind === "unread" ? { readAt: null } : {}),
          AND: [category, ...(anchor ? [
            { OR: [{ createdAt: { lt: anchor.createdAt } }, { createdAt: anchor.createdAt, id: { lt: anchor.id } }] },
          ] : [])],
        },
        orderBy: newest, take: historyPageSize + 1, select: { ...publicFields, readAt: true },
      }),
      tx.customerNotification.count({ where: { customerId, readAt: null } }),
    ]);
    const items = rows.slice(0, historyPageSize);
    return { items, unreadCount, nextCursor: rows.length > historyPageSize ? items.at(-1)!.id : null };
  }, { isolationLevel: "RepeatableRead" });
}

export async function readCustomerNotifications(db: PrismaService, customerId: string, id?: string) {
  await db.$transaction(async tx => {
    const changed = await tx.customerNotification.updateMany({
      where: { customerId, readAt: null, ...(id === undefined ? {} : { id }) },
      data: { readAt: new Date() },
    });
    if (changed.count) await publishCustomerInbox(tx, [customerId]);
  });
  return { ok: true };
}

export async function staffInbox(db: PrismaService, staffId: string) {
  const [rows, unreadCount] = await db.$transaction([
    db.staffNotification.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: latestLimit,
      select: { ...publicFields, reads: { where: { staffId }, select: { readAt: true } } },
    }),
    db.staffNotification.count({ where: { reads: { none: { staffId } } } }),
  ], { isolationLevel: "RepeatableRead" });
  return { items: rows.map(({ reads, ...item }) => ({ ...item, readAt: reads[0]?.readAt ?? null })), unreadCount };
}

export async function readStaffNotifications(db: PrismaService, staffId: string, id?: string) {
  // A set-based insert is idempotent and marks only rows present when this action starts.
  const match = id === undefined ? "" : id;
  await db.$transaction(async tx => {
    const changed = await tx.$executeRaw`
      INSERT INTO "StaffNotificationRead" ("notificationId", "staffId")
      SELECT n.id, ${staffId} FROM "StaffNotification" n
      WHERE (${id === undefined}::boolean OR n.id = ${match})
        AND NOT EXISTS (
          SELECT 1 FROM "StaffNotificationRead" r
          WHERE r."notificationId" = n.id AND r."staffId" = ${staffId}
        )
      ON CONFLICT ("notificationId", "staffId") DO NOTHING
    `;
    if (changed) await publishStaffInbox(tx, staffId);
  });
  return { ok: true };
}
