import { PrismaClient } from '@prisma/client';
import { CATEGORIES, PRODUCTS } from './seedCatalog';
import { hashPassword } from '../src/security';

const db = new PrismaClient();

// Inventory quantities: low/out/normal scenarios
const STOCK_OVERRIDES: Record<string, number> = {
  p1: 3,   // Low stock (< 10)
  p2: 2,   // Low stock
  p3: 45,  // Normal
  p4: 0,   // Out of stock
  p5: 5,   // Low stock
  p6: 45,  // Normal
  p7: 8,   // Low stock
};

// Orders: (checkoutKey, status, dayOffsetFromToday(0=today), hour, items)
interface TestOrder {
  key: string;
  status: 'pending' | 'confirmed' | 'shipping' | 'completed' | 'cancelled';
  dayOffset: number; // 0 = today, 6 = 6 days ago
  hour: number; // 9-18
  items: { productId: string; quantity: number }[];
}

const TEST_ORDERS: TestOrder[] = [
  // Day 6 (6 days ago) - 2 orders
  { key: 'TEST-DAY6-A', status: 'completed', dayOffset: 6, hour: 9, items: [{ productId: 'p1', quantity: 2 }] },
  { key: 'TEST-DAY6-B', status: 'completed', dayOffset: 6, hour: 14, items: [{ productId: 'p3', quantity: 1 }, { productId: 'p5', quantity: 1 }] },
  // Day 5 - 2 orders
  { key: 'TEST-DAY5-A', status: 'shipping', dayOffset: 5, hour: 10, items: [{ productId: 'p2', quantity: 2 }] },
  { key: 'TEST-DAY5-B', status: 'completed', dayOffset: 5, hour: 15, items: [{ productId: 'p4', quantity: 1 }] },
  // Day 4 - 2 orders
  { key: 'TEST-DAY4-A', status: 'confirmed', dayOffset: 4, hour: 11, items: [{ productId: 'p6', quantity: 1 }] },
  { key: 'TEST-DAY4-B', status: 'pending', dayOffset: 4, hour: 16, items: [{ productId: 'p7', quantity: 1 }] },
  // Day 3 - 1 order
  { key: 'TEST-DAY3-A', status: 'completed', dayOffset: 3, hour: 9, items: [{ productId: 'p8', quantity: 1 }, { productId: 'p9', quantity: 1 }] },
  // Day 2 - 1 order
  { key: 'TEST-DAY2-A', status: 'shipping', dayOffset: 2, hour: 10, items: [{ productId: 'p10', quantity: 1 }] },
  // Day 1 - 2 orders
  { key: 'TEST-DAY1-A', status: 'completed', dayOffset: 1, hour: 11, items: [{ productId: 'p11', quantity: 2 }] },
  { key: 'TEST-DAY1-B', status: 'confirmed', dayOffset: 1, hour: 15, items: [{ productId: 'p12', quantity: 1 }] },
  // Day 0 (today) - 2 orders
  { key: 'TEST-TODAY-A', status: 'pending', dayOffset: 0, hour: 9, items: [{ productId: 'p13', quantity: 1 }] },
  { key: 'TEST-TODAY-B', status: 'completed', dayOffset: 0, hour: 14, items: [{ productId: 'p14', quantity: 1 }, { productId: 'p15', quantity: 1 }] },
];

// Demo orders (from demo.ts pattern, spread across days)
const DEMO_ORDERS = [
  { key: 'demo-order-1', status: 'pending' as const, dayOffset: 6, hour: 9, items: [{ productId: 'p1', quantity: 2 }] },
  { key: 'demo-order-2', status: 'confirmed' as const, dayOffset: 5, hour: 10, items: [{ productId: 'p2', quantity: 2 }] },
  { key: 'demo-order-3', status: 'shipping' as const, dayOffset: 4, hour: 11, items: [{ productId: 'p3', quantity: 2 }] },
  { key: 'demo-order-4', status: 'completed' as const, dayOffset: 3, hour: 12, items: [{ productId: 'p4', quantity: 2 }] },
  { key: 'demo-order-5', status: 'cancelled' as const, dayOffset: 2, hour: 13, items: [{ productId: 'p5', quantity: 2 }] },
  { key: 'demo-order-6', status: 'completed' as const, dayOffset: 1, hour: 14, items: [{ productId: 'p6', quantity: 2 }] },
];

// Customers for demo/test orders
const TEST_CUSTOMERS = [
  { email: 'khach-mieu-1@test.local', name: 'Khách Mẫu 1', phone: '0900000001' },
  { email: 'khach-mieu-2@test.local', name: 'Khách Mẫu 2', phone: '0900000002' },
  { email: 'khach-mieu-3@test.local', name: 'Khách Mẫu 3', phone: '0900000003' },
  { email: 'khach-mieu-4@test.local', name: 'Khách Mẫu 4', phone: '0900000004' },
  { email: 'khach-mieu-5@test.local', name: 'Khách Mẫu 5', phone: '0900000005' },
  { email: 'khach-mieu-6@test.local', name: 'Khách Mẫu 6', phone: '0900000006' },
  { email: 'khach-mieu-11@test.local', name: 'Khách Mẫu 11', phone: '0900000011' },
  { email: 'khach-mieu-12@test.local', name: 'Khách Mẫu 12', phone: '0900000012' },
];

// Demo customers (from demo.ts)
const DEMO_CUSTOMERS = [
  { email: 'customer1@demo.invalid', name: 'Khách mẫu 1', phone: '0900000001' },
  { email: 'customer2@demo.invalid', name: 'Khách mẫu 2', phone: '0900000002' },
  { email: 'customer3@demo.invalid', name: 'Khách mẫu 3', phone: '0900000003' },
  { email: 'customer4@demo.invalid', name: 'Khách mẫu 4', phone: '0900000004' },
  { email: 'customer5@demo.invalid', name: 'Khách mẫu 5', phone: '0900000005' },
  { email: 'customer6@demo.invalid', name: 'Khách mẫu 6', phone: '0900000006' },
];

// Staff roles (from demo.ts)
const STAFF_ROLES = ['SUPER_ADMIN', 'STORE_MANAGER', 'PRODUCT_MANAGER', 'WAREHOUSE_STAFF', 'SALES_STAFF', 'STAFF'];

async function seed() {
  console.log('🌱 Starting comprehensive seed...');
  
  await db.$transaction(async tx => {
    // 1. Categories
    console.log('  → Categories');
    for (const c of CATEGORIES) {
      await tx.category.upsert({ where: { id: c.id }, create: c, update: {} });
    }

    // 2. Products + Inventory (with stock overrides)
    console.log('  → Products + Inventory');
    for (const p of PRODUCTS) {
      await tx.product.upsert({ where: { id: p.id }, create: p, update: {} });
      const qty = STOCK_OVERRIDES[p.id] ?? 45;
      const existingInventory = await tx.inventory.findUnique({
        where: { productId: p.id },
      });
      if (!existingInventory) {
        await tx.inventory.create({
          data: { productId: p.id, quantity: qty },
        });
        if (qty > 0) {
          await tx.stockMovement.create({
            data: {
              productId: p.id,
              delta: qty,
              reason: "Tồn kho ban đầu từ seed dữ liệu kiểm thử",
              staffId: "SYSTEM",
            },
          });
        }
      }
    }

    // 3. Test Customers
    console.log('  → Test Customers');
    const custCache: Record<string, string> = {};
    for (const c of TEST_CUSTOMERS) {
      const created = await tx.customer.upsert({
        where: { email: c.email },
        create: c,
        update: { name: c.name, phone: c.phone },
      });
      custCache[c.email] = created.id;
    }

    // 4. Demo Customers
    console.log('  → Demo Customers');
    for (const c of DEMO_CUSTOMERS) {
      const created = await tx.customer.upsert({
        where: { email: c.email },
        create: { ...c, passwordHash: 'demo-hash' },
        update: { name: c.name, phone: c.phone },
      });
      // Address
      await tx.customerAddress.upsert({
        where: { id: `demo-address-${c.email}` },
        create: {
          id: `demo-address-${c.email}`,
          customerId: created.id,
          recipient: c.name,
          phone: c.phone,
          address: 'Địa chỉ kiểm thử, Hà Nội',
        },
        update: {},
      });
    }

    // 5. Staff (from demo.ts pattern)
    console.log('  → Staff accounts');
    const defaultPassword = hashPassword('DemoPass123!');
    for (const role of STAFF_ROLES) {
      await tx.staff.upsert({
        where: { email: role.toLowerCase() + '@demo.invalid' },
        create: {
          email: role.toLowerCase() + '@demo.invalid',
          name: 'Demo ' + role,
          role,
          active: true,
          passwordHash: defaultPassword,
        },
        update: {},
      });
    }

    // 6. Create all orders (TEST + DEMO)
    console.log('  → Orders (test + demo)');
    const now = new Date();

    // Helper to compute createdAt from dayOffset/hour
    function orderDate(dayOffset: number, hour: number): Date {
      const d = new Date(now);
      d.setDate(d.getDate() - dayOffset);
      d.setHours(hour, 0, 0, 0);
      return d;
    }

    // Collect all orders to process
    const allOrders = [...TEST_ORDERS, ...DEMO_ORDERS];

    for (const o of allOrders) {
      // Determine customer
      let customerId: string;
      if (o.key.startsWith('demo-')) {
        // Demo customers: customer1..6 map to dayOffset 6..1
        const idx = 6 - o.dayOffset;
        const demoCust = DEMO_CUSTOMERS[idx];
        if (!demoCust) continue;
        const cust = await tx.customer.findUnique({ where: { email: demoCust.email } });
        if (!cust) continue;
        customerId = cust.id;
      } else {
        // Test customers: reuse first few test customers cyclically
        const custIdx = (o.dayOffset + o.hour) % TEST_CUSTOMERS.length;
        const testCust = TEST_CUSTOMERS[custIdx];
        const cust = await tx.customer.findUnique({ where: { email: testCust.email } });
        if (!cust) continue;
        customerId = cust.id;
      }

      // Build items with real prices
      const items = [];
      for (const item of o.items) {
        const prod = await tx.product.findUnique({ where: { id: item.productId } });
        if (!prod) continue;
        items.push({ productId: prod.id, quantity: item.quantity, unitPrice: prod.price });
      }
      if (!items.length) continue;

      const subtotal = items.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
      const shippingFee = 15000;
      const total = subtotal + shippingFee;

      // Skip if order already exists
      const exists = await tx.order.findUnique({ where: { customerId_checkoutKey: { customerId, checkoutKey: o.key } } });
      if (exists) continue;

      // Validate all stock before creating a non-cancelled order so a failed
      // fixture cannot leave an order without its corresponding movements.
      if (o.status !== 'cancelled') {
        for (const item of items) {
          const inv = await tx.inventory.findUnique({
            where: { productId: item.productId },
          });
          if (!inv || inv.quantity < item.quantity) {
            throw new Error(
              `Insufficient seed stock for ${item.productId}: need ${item.quantity}, have ${inv?.quantity ?? 0}`,
            );
          }
        }
      }

      // Create order only after every line can be deducted atomically.
      const createdOrder = await tx.order.create({
        data: {
          customerId,
          checkoutKey: o.key,
          status: o.status,
          recipient: (await tx.customer.findUnique({ where: { id: customerId } }))?.name || 'Khách',
          phone: (await tx.customer.findUnique({ where: { id: customerId } }))?.phone || '0900000000',
          address: 'Địa chỉ kiểm thử',
          subtotal,
          shippingFee,
          total,
          createdAt: orderDate(o.dayOffset, o.hour),
          items: { create: items },
        },
      });

      // Adjust inventory for non-cancelled orders. The enclosing transaction
      // rolls back the order if any stock update or movement write fails.
      if (o.status !== 'cancelled') {
        for (const item of items) {
          const changed = await tx.inventory.updateMany({
            where: {
              productId: item.productId,
              quantity: { gte: item.quantity },
            },
            data: { quantity: { decrement: item.quantity } },
          });
          if (changed.count !== 1) {
            throw new Error(`Insufficient seed stock for ${item.productId}`);
          }
          await tx.stockMovement.create({
            data: {
              productId: item.productId,
              delta: -item.quantity,
              reason: `ORDER:${createdOrder.id}`,
              staffId: 'SYSTEM',
            },
          });
        }
      }
    }

    // 7. Promotions
    console.log('  → Promotions');
    const promotions = [
      { code: 'DEMO10', kind: 'percent', value: 10, minimum: 50000, active: true },
      { code: 'DEMO20K', kind: 'fixed', value: 20000, minimum: 100000, active: true },
      { code: 'DEMOFREE', kind: 'shipping', value: 15000, minimum: 100000, active: true },
    ];
    for (const p of promotions) {
      await tx.promotion.upsert({
        where: { code: p.code },
        create: p,
        update: p,
      });
    }
  });

  // Summary
  const counts = {
    products: await db.product.count(),
    inventory: await db.inventory.count(),
    lowStock: await db.inventory.count({ where: { quantity: { lt: 10, gt: 0 } } }),
    outStock: await db.inventory.count({ where: { quantity: 0 } }),
    orders: await db.order.count(),
    customers: await db.customer.count(),
    staff: await db.staff.count(),
    promotions: await db.promotion.count(),
    stockMovements: await db.stockMovement.count(),
  };
  console.log('\n✅ Seed complete. Summary:');
  console.log(JSON.stringify(counts, null, 2));
}

seed()
  .catch(e => { console.error(e); process.exitCode = 1; })
  .finally(() => db.$disconnect());
