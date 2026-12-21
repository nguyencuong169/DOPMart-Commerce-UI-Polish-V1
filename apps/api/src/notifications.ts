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

async function notifySellerOwners(tx:Prisma.TransactionClient,orderId:string) {
  const parts=await tx.sellerOrder.findMany({
    where:{orderId,managedBySeller:true},
    select:{id:true,partnerStore:{select:{ownerCustomerId:true}}},
  });
  const notices=parts.flatMap(part=>part.partnerStore?.ownerCustomerId?[{
    customerId:part.partnerStore.ownerCustomerId,
    kind:"seller_order_placed",
    title:"Gian hàng có đơn mới",
    body:"Mở Đơn của quầy để kiểm tra và xác nhận phần bạn phụ trách.",
    href:"/my-store?order="+encodeURIComponent(part.id),
  }]:[]);
  if(!notices.length)return;
  await tx.customerNotification.createMany({data:notices});
  await publishCustomerInbox(tx,notices.map(notice=>notice.customerId));
}

export async function notifyOrderPlaced(tx: Prisma.TransactionClient, order: OrderAudience, group: GroupAudience | null = null, fulfillment = { managed:false, staff:true }) {
  if (fulfillment.staff) {
    await tx.staffNotification.create({
      data: {
        kind: "order_placed",
        title: group ? "Có đơn đặt nhóm mới" : "Có đơn hàng mới",
        body: withOrderReference(fulfillment.managed ? "Có phần đơn DOP Mart cần xác nhận." : "Mở đơn để kiểm tra và xác nhận.", order.id),
        href: orderHref(order.id),
      },
    });
    await publishStaffInbox(tx);
    await publishDashboardChanges(tx, "orders", "stock");
  } else if (fulfillment.managed) {
    await tx.staffNotification.create({
      data: {
        kind: "partner_order_placed",
        title: group ? "Gian hàng liên kết có đơn nhóm mới" : "Gian hàng liên kết có đơn mới",
        body: withOrderReference("Đơn chỉ có món từ gian hàng liên kết. Chủ gian hàng tự xử lý; DOP Mart chỉ theo dõi.", order.id),
        href: null,
      },
    });
    await publishStaffInbox(tx);
  }
  if(fulfillment.managed)await notifySellerOwners(tx,order.id);
  await notifyOrderCustomers(
    tx,order,group,"order_placed",
    group ? "Đã đặt đơn nhóm" : "Đã đặt hàng",
    fulfillment.managed ? "Đặt hàng thành công. Từng bên bán sẽ xác nhận và giao phần của mình."
      : group ? "Đơn nhóm đang chờ DOP Mart xác nhận." : "Đơn của bạn đang chờ DOP Mart xác nhận.",
  );
}

/** Status comes from a just-committed transition in the surrounding transaction, not from the storefront. */
export async function notifyFulfillmentShipping(tx:Prisma.TransactionClient,order:OrderAudience,group:GroupAudience|null,sellerName:string) {
  await notifyOrderCustomers(
    tx,order,group,"order_fulfillment_shipping",
    sellerName+" đang giao",
    "Phần của "+sellerName+" đã bắt đầu giao. Xem chi tiết trong đơn hàng.",
  );
}

export async function notifyFulfillmentCancelled(
  tx: Prisma.TransactionClient,
  order: OrderAudience,
  group: GroupAudience | null,
  sellerName: string,
  completed: boolean,
) {
  await notifyOrderCustomers(
    tx, order, group, "order_fulfillment_cancelled",
    "Đã hủy một phần đơn hàng",
    "Phần của " + sellerName + " đã hủy và không thu tiền. " +
      (completed ? "Các phần còn lại đã giao. Xem chi tiết đơn hàng."
        : "Xem phần còn lại và số tiền cập nhật trong chi tiết đơn hàng."),
  );
}

export async function notifyOrderStatus(tx: Prisma.TransactionClient, order: OrderAudience, status: string, group: GroupAudience | null, split=false) {
  if (!Object.hasOwn(statusCopy, status)) return;
  // For split orders the seller-level departure is the only shipping alert.
  if(split && status==="shipping") return;
  const copy=split&&status==="completed"
    ? ["Đơn hàng đã kết thúc","Tất cả các phần đã giao hoặc đã hủy. Xem chi tiết từng phần trong đơn."]
    : split&&status==="confirmed"
      ? ["Đơn hàng đã xác nhận","Các phần còn hiệu lực đang được bên bán chuẩn bị."]
      : statusCopy[status as keyof typeof statusCopy];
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
    { OR: [{ kind: { startsWith: "order_" } }, { kind: "seller_order_placed" }, { href: { startsWith: "/orders?order=" } }] },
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
