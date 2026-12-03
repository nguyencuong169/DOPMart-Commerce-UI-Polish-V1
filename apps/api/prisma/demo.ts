import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { hashPassword, roles } from "../src/security";
import { PRODUCTS } from "./mockData";
const db = new PrismaClient();
async function run() {
  const password = process.env.DEMO_PASSWORD;
  if (
    process.env.NODE_ENV === "production" ||
    process.env.ALLOW_DEMO_SEED !== "true" ||
    !password ||
    password.length < 12 ||
    password.length > 256
  )
    throw Error(
      "Demo only: set ALLOW_DEMO_SEED=true and DEMO_PASSWORD (12–256 chars)",
    );
  const url = new URL(process.env.DATABASE_URL || "");
  if (
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
    url.pathname !== "/dopmart"
  )
    throw Error("Use isolated local database dopmart");
  const hash = hashPassword(password);
  await db.$transaction(async (tx) => {
    for (const role of roles)
      await tx.staff.upsert({
        where: { email: role.toLowerCase() + "@demo.invalid" },
        create: {
          email: role.toLowerCase() + "@demo.invalid",
          name: "Demo " + role,
          role,
          active: true,
          passwordHash: hash,
        },
        update: {},
      });
    for (let i = 1; i <= 6; i++) {
      const email = `customer${i}@demo.invalid`;
      const c = await tx.customer.upsert({
        where: { email },
        create: {
          email,
          name: `Khách mẫu ${i}`,
          phone: "090000000" + i,
          passwordHash: hash,
        },
        update: {},
      });
      await tx.customerAddress.upsert({
        where: { id: `demo-address-${i}` },
        create: {
          id: `demo-address-${i}`,
          customerId: c.id,
          recipient: c.name,
          phone: "090000000" + i,
          address: "Địa chỉ kiểm thử, Hà Nội",
        },
        update: {},
      });
      const p = PRODUCTS[i - 1];
      await tx.wishlistItem.upsert({
        where: { customerId_productId: { customerId: c.id, productId: p.id } },
        create: { customerId: c.id, productId: p.id },
        update: {},
      });
      await tx.cartItem.upsert({
        where: { customerId_productId: { customerId: c.id, productId: p.id } },
        create: { customerId: c.id, productId: p.id, quantity: 1 },
        update: {},
      });
      const status = [
        "pending",
        "confirmed",
        "shipping",
        "completed",
        "cancelled",
        "completed",
      ][i - 1];
      const key = `demo-order-${i}`;
      if (
        !(await tx.order.findUnique({
          where: {
            customerId_checkoutKey: { customerId: c.id, checkoutKey: key },
          },
        }))
      ) {
        const subtotal = p.price * 2;
        await tx.order.create({
          data: {
            customerId: c.id,
            checkoutKey: key,
            status,
            recipient: c.name,
            phone: "090000000" + i,
            address: "Địa chỉ kiểm thử, Hà Nội",
            subtotal,
            shippingFee: 15000,
            total: subtotal + 15000,
            items: {
              create: { productId: p.id, quantity: 2, unitPrice: p.price },
            },
          },
        });
        if (status !== "cancelled") {
          const result = await tx.inventory.updateMany({
            where: { productId: p.id, quantity: { gte: 2 } },
            data: { quantity: { decrement: 2 } },
          });
          if (result.count !== 1) throw Error("Insufficient demo stock");
          await tx.stockMovement.create({
            data: {
              productId: p.id,
              delta: -2,
              reason: "DEMO_ORDER",
              staffId: "SYSTEM",
            },
          });
        }
      }
    }
    for (const p of [
      { code: "DEMO10", kind: "percent", value: 10, minimum: 50000 },
      { code: "DEMO20K", kind: "fixed", value: 20000, minimum: 100000 },
      { code: "DEMOFREE", kind: "shipping", value: 15000, minimum: 100000 },
    ])
      await tx.promotion.upsert({
        where: { code: p.code },
        create: { ...p, active: true },
        update: {},
      });
  });
  console.log("Demo seed complete");
}
run()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
