import { Prisma } from '@prisma/client';

/** Operations keeps the existing receipt ID, but owns only the DOP / pre-rollout legacy slices. */
export const dopOrderScope = { OR:[{sellerOrders:{none:{}}},{sellerOrders:{some:{managedBySeller:false}}}] } satisfies Prisma.OrderWhereInput;

/** Restrict existing POS/report SQL to DOP-fulfilled slices. Seller revenue has its own reporting endpoint. */
export const dopOrderSource=Prisma.sql`(
  SELECT o.id,o."customerId", o."createdAt",o."sourceChannel",o.phone,o.address,o.recipient,o."promotionCode",
    CASE WHEN p.n>0 THEN p.status ELSE o.status END AS status,
    CASE WHEN p.n>0 THEN p."completedAt" ELSE o."completedAt" END AS "completedAt",
    CASE WHEN p.n>0 THEN p.subtotal ELSE o.subtotal END AS subtotal,
    CASE WHEN p.n>0 THEN p.discount ELSE o."merchandiseDiscount" END AS "merchandiseDiscount",
    CASE WHEN p.n>0 THEN p.shipping ELSE o."shippingFee" END AS "shippingFee",
    CASE WHEN p.n>0 THEN 0 ELSE o."shippingDiscount" END AS "shippingDiscount",
    CASE WHEN p.n>0 THEN p.total ELSE o.total END AS total
  FROM "Order" o
  LEFT JOIN LATERAL (
    SELECT count(*) FILTER(WHERE NOT s."managedBySeller") n,
      MIN(s.status) FILTER(WHERE NOT s."managedBySeller") status,
      MAX(s."completedAt") FILTER(WHERE NOT s."managedBySeller") "completedAt",
      SUM(s.subtotal) FILTER(WHERE NOT s."managedBySeller")::int subtotal,
      SUM(s.discount) FILTER(WHERE NOT s."managedBySeller")::int discount,
      SUM(s."shippingFee") FILTER(WHERE NOT s."managedBySeller")::int shipping,
      SUM(s.total) FILTER(WHERE NOT s."managedBySeller")::int total
    FROM "SellerOrder" s WHERE s."orderId"=o.id
    HAVING count(*)=0 OR bool_or(NOT s."managedBySeller")
  ) p ON TRUE
  WHERE p.n IS NOT NULL
)`;
export const dopOrderItemFilter = Prisma.sql`NOT EXISTS (
  SELECT 1 FROM "SellerOrder" own WHERE own.id=i."sellerOrderId" AND own."managedBySeller"
)`;
