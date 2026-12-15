import {
  createHash,
  createHmac,
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto';
import { Router, type Request, type Response, type NextFunction } from 'express';
import { and, asc, desc, eq, gt, gte, inArray, isNull, lt, lte, ne, or, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  auditLogs,
  cartItems,
  categories,
  comboItems,
  combos,
  customerAddresses,
  customers,
  customerSessions,
  groupOrderMembers,
  groupOrders,
  inventories,
  orderCombos,
  orderItems,
  orders,
  products,
  productUnits,
  promotions,
  savedVouchers,
  staff,
  staffSessions,
  stockReceipts,
  stockReceiptItems,
  stockMovements,
  wishlistItems,
} from '../db/schema.ts';
import { requireAuth, sha256Hex, type AuthRequest } from '../middleware/auth.ts';
import {
  ExpressCategoryImageStorage,
  InvalidImageError,
  readMultipartFile,
} from '../lib/category-image-storage.ts';

const router = Router();
const categoryImageStorage = new ExpressCategoryImageStorage();
const MANAGER_ROLES = new Set(['SUPER_ADMIN', 'STORE_MANAGER', 'PRODUCT_MANAGER']);

const COMBO_PREFIX = 'combo:';
const SHIPPING_FEE = 15000;
const SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const STAFF_REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const EPHEMERAL_JWT_SECRET = randomBytes(32).toString('hex');

function getJwtSecret(): string {
  const configured = process.env.JWT_SECRET;
  if (configured && configured.length >= 32) return configured;
  return EPHEMERAL_JWT_SECRET;
}

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
}

function verifyPassword(password: string, stored: string | null | undefined): boolean {
  if (!stored) return false;
  try {
    const [salt, hash] = stored.split(':');
    if (!salt || !hash) return false;
    const expected = Buffer.from(hash, 'hex');
    const actual = scryptSync(password, salt, 64);
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

function randomToken(): string {
  return randomBytes(32).toString('base64url');
}

function encodeB64Url(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function signHmac(value: string): string {
  return createHmac('sha256', getJwtSecret()).update(value).digest('base64url');
}

function issueStaffAccess(sub: string, sid: string): string {
  const body =
    encodeB64Url({ alg: 'HS256', typ: 'JWT' }) +
    '.' +
    encodeB64Url({
      sub,
      sid,
      iss: 'dopmart',
      aud: 'admin',
      exp: Math.floor(Date.now() / 1000) + 900,
    });
  return `${body}.${signHmac(body)}`;
}

function verifyStaffAccess(token: string): { sub: string; sid: string } {
  if (token.length > 4096) throw new Error('Invalid token length');
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('Malformed token');
  const [h, b, s] = parts;
  const expected = Buffer.from(signHmac(`${h}.${b}`));
  const actual = Buffer.from(s);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    throw new Error('Invalid token signature');
  }
  const header = JSON.parse(Buffer.from(h, 'base64url').toString());
  const payload = JSON.parse(Buffer.from(b, 'base64url').toString());
  if (
    header.alg !== 'HS256' ||
    payload.iss !== 'dopmart' ||
    payload.aud !== 'admin' ||
    !Number.isSafeInteger(payload.exp) ||
    payload.exp <= Date.now() / 1000 ||
    typeof payload.sub !== 'string' ||
    typeof payload.sid !== 'string'
  ) {
    throw new Error('Invalid token claims');
  }
  return { sub: payload.sub, sid: payload.sid };
}

interface StaffRequest extends Request {
  staffUser?: {
    id: string;
    email: string;
    name: string;
    role: string;
    sid: string;
  };
}

async function requireStaff(req: StaffRequest, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  try {
    const { sub, sid } = verifyStaffAccess(header.slice('Bearer '.length).trim());
    const now = new Date();
    const rows = await db
      .select({
        id: staff.id,
        email: staff.email,
        name: staff.name,
        role: staff.role,
        active: staff.active,
        revokedAt: staffSessions.revokedAt,
        expiresAt: staffSessions.expiresAt,
      })
      .from(staffSessions)
      .innerJoin(staff, eq(staffSessions.staffId, staff.id))
      .where(and(eq(staffSessions.id, sid), eq(staff.id, sub)))
      .limit(1);

    const row = rows[0];
    if (!row || !row.active || row.revokedAt || row.expiresAt <= now) {
      res.status(401).json({ error: 'Session expired' });
      return;
    }
    req.staffUser = { id: row.id, email: row.email, name: row.name, role: row.role, sid };
    next();
  } catch {
    res.status(401).json({ error: 'Unauthorized' });
  }
}

function calculateQuote(
  subtotal: number,
  promo: {
    kind: string;
    value: number;
    minimum: number;
    active: boolean;
    startsAt: Date | null;
    endsAt: Date | null;
  } | null,
  now = new Date(),
) {
  if (!Number.isSafeInteger(subtotal) || subtotal < 0 || subtotal > 2_000_000_000) {
    throw new Error('INVALID_SUBTOTAL');
  }
  let merchandiseDiscount = 0;
  let shippingDiscount = 0;
  if (promo) {
    if (
      !promo.active ||
      subtotal < promo.minimum ||
      (promo.startsAt && promo.startsAt > now) ||
      (promo.endsAt && promo.endsAt <= now) ||
      !Number.isInteger(promo.value) ||
      promo.value <= 0
    ) {
      throw new Error('INVALID_VOUCHER');
    }
    if (promo.kind === 'fixed') {
      merchandiseDiscount = Math.min(subtotal, promo.value);
    } else if (promo.kind === 'percent') {
      if (promo.value > 100) throw new Error('INVALID_VOUCHER');
      merchandiseDiscount = Math.floor((subtotal * promo.value) / 100);
    } else if (promo.kind === 'shipping') {
      shippingDiscount = Math.min(SHIPPING_FEE, promo.value);
    } else {
      throw new Error('INVALID_VOUCHER');
    }
  }
  const discount = merchandiseDiscount + shippingDiscount;
  return {
    subtotal,
    shippingFee: SHIPPING_FEE,
    discount,
    merchandiseDiscount,
    shippingDiscount,
    total: subtotal + SHIPPING_FEE - discount,
  };
}

function handleDbError(res: Response, context: string, error: unknown): void {
  console.error(`[API] ${context}:`, error);
  res.status(500).json({ error: 'A database error occurred. Please try again later.' });
}

function formatInventory(inv: { quantity: number; reservedQuantity: number } | null | undefined) {
  if (!inv) return null;
  return {
    quantity: inv.quantity,
    availableQuantity: Math.max(0, inv.quantity - inv.reservedQuantity),
  };
}

async function resolveCombos(onlyActive = true) {
  const comboRows = onlyActive
    ? await db.select().from(combos).where(eq(combos.isActive, true)).orderBy(desc(combos.createdAt))
    : await db.select().from(combos).orderBy(desc(combos.createdAt));

  if (comboRows.length === 0) return [];

  const comboIds = comboRows.map((c) => c.id);
  const itemRows = await db
    .select({
      comboItem: comboItems,
      product: products,
      inventory: inventories,
    })
    .from(comboItems)
    .innerJoin(products, eq(comboItems.productId, products.id))
    .leftJoin(inventories, eq(inventories.productId, products.id))
    .where(inArray(comboItems.comboId, comboIds));

  const byCombo = new Map<string, typeof itemRows>();
  for (const row of itemRows) {
    const list = byCombo.get(row.comboItem.comboId) ?? [];
    list.push(row);
    byCombo.set(row.comboItem.comboId, list);
  }

  return comboRows.map((combo) => {
    const items = byCombo.get(combo.id) ?? [];
    const itemsResolved = items.map(({ comboItem, product, inventory }) => {
      const qty = comboItem.qty;
      const retailPrice = product.price;
      const lineGross = retailPrice * qty;
      const stock = Math.max(0, (inventory?.quantity ?? 0) - (inventory?.reservedQuantity ?? 0));
      const maxBundlesBySku = qty > 0 ? Math.floor(stock / qty) : 0;
      const discountPct = comboItem.discountPct;
      const lineDiscount =
        discountPct === null || discountPct === undefined
          ? 0
          : Math.round((lineGross * discountPct) / 100);
      return {
        productId: product.id,
        sku: product.id,
        name: product.name,
        unit: product.unit,
        qty,
        retailPrice,
        costPrice: product.price,
        lineGross,
        lineCost: product.price * qty,
        discountPct,
        lineDiscount,
        lineNet: Math.max(0, lineGross - lineDiscount),
        maxBundlesBySku,
        imagePath: product.imagePath,
      };
    });

    const totalRetail = itemsResolved.reduce((sum, item) => sum + item.lineGross, 0);
    const totalDiscount = Math.max(0, totalRetail - combo.comboPrice);
    const savePct = totalRetail > 0 ? Math.round((totalDiscount / totalRetail) * 100) : 0;
    const minByStock =
      itemsResolved.length > 0 ? Math.min(...itemsResolved.map((i) => i.maxBundlesBySku)) : 0;
    const byQuota =
      combo.quantityLimit > 0
        ? Math.max(0, combo.quantityLimit - combo.quantitySold)
        : Number.MAX_SAFE_INTEGER;
    const availableSets = combo.status === 'active' ? Math.min(minByStock, byQuota) : 0;

    return {
      ...combo,
      items: items.map(({ comboItem, product, inventory }) => ({
        ...comboItem,
        product: { ...product, inventory },
      })),
      itemsResolved,
      totalRetail,
      totalDiscount,
      savePct,
      availableSets,
      availabilityReason: combo.status !== 'active' ? 'paused' : availableSets > 0 ? null : 'out_of_stock',
      quantityRemaining:
        combo.quantityLimit > 0
          ? Math.max(0, combo.quantityLimit - combo.quantitySold)
          : availableSets,
    };
  });
}

// ============================================================
// PUBLIC HEALTH & CATALOG
// ============================================================
router.get('/health', (_req, res) => {
  res.json({ ok: true });
});

router.get('/categories', async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(categories)
      .orderBy(asc(categories.sortOrder), asc(categories.name));
    if (!rows.some((c) => c.id === 'combo')) {
      res.json([...rows, { id: 'combo', name: 'Combo', icon: '', sortOrder: rows.length }]);
      return;
    }
    res.json(rows);
  } catch (error) {
    handleDbError(res, 'GET /categories', error);
  }
});

router.get('/products', async (_req, res) => {
  try {
    const [rows, allUnits] = await Promise.all([
      db
        .select({ product: products, inventory: inventories })
        .from(products)
        .leftJoin(inventories, eq(inventories.productId, products.id))
        .where(and(eq(products.active, true), ne(products.category, 'combo')))
        .orderBy(asc(products.id)),
      db.select().from(productUnits).orderBy(asc(productUnits.sortOrder)),
    ]);

    const unitsByProduct = new Map<string, (typeof allUnits)[number][]>();
    for (const u of allUnits) {
      const list = unitsByProduct.get(u.productId) ?? [];
      list.push(u);
      unitsByProduct.set(u.productId, list);
    }

    const productList = rows
      .filter((r) => !r.product.id.startsWith(COMBO_PREFIX))
      .map((r) => ({
        ...r.product,
        inventory: formatInventory(r.inventory),
        units: unitsByProduct.get(r.product.id) ?? [],
      }));

    res.json(productList);
  } catch (error) {
    handleDbError(res, 'GET /products', error);
  }
});

router.get('/products/:id', async (req, res) => {
  try {
    const id = req.params.id;
    const rows = await db
      .select({ product: products, inventory: inventories })
      .from(products)
      .leftJoin(inventories, eq(inventories.productId, products.id))
      .where(and(eq(products.id, id), eq(products.active, true), ne(products.category, 'combo')))
      .limit(1);

    const row = rows[0];
    if (!row) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }

    const [units, siblings] = await Promise.all([
      db
        .select()
        .from(productUnits)
        .where(eq(productUnits.productId, id))
        .orderBy(asc(productUnits.sortOrder)),
      row.product.variantGroup
        ? db
            .select({ product: products, inventory: inventories })
            .from(products)
            .leftJoin(inventories, eq(inventories.productId, products.id))
            .where(
              and(
                eq(products.variantGroup, row.product.variantGroup),
                eq(products.active, true)
              )
            )
            .orderBy(asc(products.id))
        : Promise.resolve([]),
    ]);

    const variants = siblings.map((s) => ({
      id: s.product.id,
      name: s.product.name,
      variantLabel: s.product.variantLabel || s.product.name,
      price: s.product.price,
      imagePath: s.product.imagePath,
      availableStock: Math.max(
        0,
        (s.inventory?.quantity ?? 0) - (s.inventory?.reservedQuantity ?? 0)
      ),
    }));

    res.json({
      ...row.product,
      inventory: formatInventory(row.inventory),
      units,
      variants,
    });
  } catch (error) {
    handleDbError(res, 'GET /products/:id', error);
  }
});

router.get('/combos', async (_req, res) => {
  try {
    const list = await resolveCombos(true);
    res.json(list);
  } catch (error) {
    handleDbError(res, 'GET /combos', error);
  }
});

router.get('/combos/:id', async (req, res) => {
  try {
    const list = await resolveCombos(false);
    const match = list.find((c) => c.id === req.params.id);
    if (!match) {
      res.status(404).json({ error: 'Combo not found' });
      return;
    }
    res.json(match);
  } catch (error) {
    handleDbError(res, 'GET /combos/:id', error);
  }
});

router.get('/promotions', async (_req, res) => {
  try {
    const now = new Date();
    const rows = await db
      .select()
      .from(promotions)
      .where(
        and(
          eq(promotions.active, true),
          or(isNull(promotions.startsAt), lte(promotions.startsAt, now)),
          or(isNull(promotions.endsAt), gt(promotions.endsAt, now)),
        ),
      );
    res.json(rows);
  } catch (error) {
    handleDbError(res, 'GET /promotions', error);
  }
});

// ============================================================
// CUSTOMER AUTHENTICATION (SCRYPT + FIREBASE AUTH)
// ============================================================
router.post('/customer/register', async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() || null : null;

  if (!email || !email.includes('@') || email.length > 200 || password.length < 12 || password.length > 128 || !name || name.length > 200) {
    res.status(400).json({ error: 'Invalid registration details' });
    return;
  }

  try {
    const existing = await db
      .select({ id: customers.id })
      .from(customers)
      .where(eq(customers.email, email))
      .limit(1);

    if (existing.length > 0) {
      res.status(409).json({ error: 'Email already registered' });
      return;
    }

    const id = `cust-${randomUUID()}`;
    const [created] = await db
      .insert(customers)
      .values({
        id,
        name,
        email,
        phone,
        passwordHash: hashPassword(password),
      })
      .returning({
        id: customers.id,
        name: customers.name,
        email: customers.email,
        phone: customers.phone,
      });

    res.status(201).json(created);
  } catch (error) {
    handleDbError(res, 'POST /customer/register', error);
  }
});

router.post('/customer/login', async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required' });
    return;
  }

  try {
    const rows = await db
      .select()
      .from(customers)
      .where(eq(customers.email, email))
      .limit(1);

    const customer = rows[0];
    if (!customer || !verifyPassword(password, customer.passwordHash)) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }

    const token = randomToken();
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
    await db.insert(customerSessions).values({
      hash: sha256Hex(token),
      customerId: customer.id,
      expiresAt,
    });

    res.json({
      token,
      customer: {
        id: customer.id,
        name: customer.name,
        email: customer.email,
        phone: customer.phone,
      },
    });
  } catch (error) {
    handleDbError(res, 'POST /customer/login', error);
  }
});

router.post('/commerce/logout', async (req, res) => {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice('Bearer '.length).trim();
    if (token) {
      try {
        await db.delete(customerSessions).where(eq(customerSessions.hash, sha256Hex(token)));
      } catch (error) {
        console.error('[API] POST /commerce/logout cleanup error:', error);
      }
    }
  }
  res.json({ ok: true });
});

// ============================================================
// CUSTOMER COMMERCE (PROTECTED BY requireAuth)
// ============================================================
router.get('/commerce/profile', requireAuth, (req: AuthRequest, res) => {
  res.json(req.customer);
});

router.patch('/commerce/profile', requireAuth, async (req: AuthRequest, res) => {
  const customerId = req.customer!.id;
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const phone =
    req.body?.phone === null
      ? null
      : typeof req.body?.phone === 'string'
        ? req.body.phone.trim() || null
        : req.customer!.phone;

  if (!name || name.length > 200) {
    res.status(400).json({ error: 'Invalid name' });
    return;
  }

  try {
    const [updated] = await db
      .update(customers)
      .set({ name, phone })
      .where(eq(customers.id, customerId))
      .returning({
        id: customers.id,
        name: customers.name,
        email: customers.email,
        phone: customers.phone,
      });
    res.json(updated);
  } catch (error) {
    handleDbError(res, 'PATCH /commerce/profile', error);
  }
});

router.get('/commerce/addresses', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(customerAddresses)
      .where(eq(customerAddresses.customerId, req.customer!.id));
    res.json(rows);
  } catch (error) {
    handleDbError(res, 'GET /commerce/addresses', error);
  }
});

router.post('/commerce/addresses', requireAuth, async (req: AuthRequest, res) => {
  const recipient = typeof req.body?.recipient === 'string' ? req.body.recipient.trim() : '';
  const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
  const address = typeof req.body?.address === 'string' ? req.body.address.trim() : '';
  if (!recipient || !phone || !address) {
    res.status(400).json({ error: 'Recipient, phone, and address are required' });
    return;
  }
  try {
    const [created] = await db
      .insert(customerAddresses)
      .values({
        id: `addr-${randomUUID()}`,
        customerId: req.customer!.id,
        recipient,
        phone,
        address,
      })
      .returning();
    res.status(201).json(created);
  } catch (error) {
    handleDbError(res, 'POST /commerce/addresses', error);
  }
});

router.patch('/commerce/addresses/:id', requireAuth, async (req: AuthRequest, res) => {
  const recipient = typeof req.body?.recipient === 'string' ? req.body.recipient.trim() : '';
  const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
  const address = typeof req.body?.address === 'string' ? req.body.address.trim() : '';
  if (!recipient || !phone || !address) {
    res.status(400).json({ error: 'Recipient, phone, and address are required' });
    return;
  }
  try {
    const [updated] = await db
      .update(customerAddresses)
      .set({ recipient, phone, address })
      .where(and(eq(customerAddresses.id, req.params.id), eq(customerAddresses.customerId, req.customer!.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Address not found' });
      return;
    }
    res.json(updated);
  } catch (error) {
    handleDbError(res, 'PATCH /commerce/addresses/:id', error);
  }
});

router.delete('/commerce/addresses/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db
      .delete(customerAddresses)
      .where(and(eq(customerAddresses.id, req.params.id), eq(customerAddresses.customerId, req.customer!.id)));
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, 'DELETE /commerce/addresses/:id', error);
  }
});

router.get('/commerce/cart', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({
        cart: cartItems,
        product: products,
        inventory: inventories,
        unit: productUnits,
      })
      .from(cartItems)
      .innerJoin(products, eq(cartItems.productId, products.id))
      .leftJoin(inventories, eq(inventories.productId, products.id))
      .leftJoin(productUnits, eq(cartItems.unitId, productUnits.id))
      .where(eq(cartItems.customerId, req.customer!.id));

    res.json(
      rows.map((r) => {
        const multiplier = r.unit?.multiplier ?? 1;
        const availableBase = Math.max(
          0,
          (r.inventory?.quantity ?? 0) - (r.inventory?.reservedQuantity ?? 0)
        );
        const availableInUnit = Math.floor(availableBase / multiplier);
        const effectivePrice = r.unit?.price ?? r.product.price;
        const effectiveOldPrice = r.unit?.oldPrice ?? r.product.oldPrice;

        return {
          productId: r.cart.productId,
          unitId: r.cart.unitId || '',
          quantity: r.cart.quantity,
          unitName: r.unit?.name ?? r.product.unit,
          unitMultiplier: multiplier,
          unitPrice: effectivePrice,
          availableUnitStock: availableInUnit,
          unit: r.unit ?? null,
          product: {
            ...r.product,
            inventory: {
              quantity: r.inventory?.quantity ?? 0,
              availableQuantity: availableBase,
            },
          },
        };
      }),
    );
  } catch (error) {
    handleDbError(res, 'GET /commerce/cart', error);
  }
});

router.put('/commerce/cart/:id', requireAuth, async (req: AuthRequest, res) => {
  const productId = req.params.id;
  const quantity = Number(req.body?.quantity);
  const unitId = typeof req.body?.unitId === 'string' ? req.body.unitId : '';
  if (!Number.isSafeInteger(quantity) || quantity < 0 || quantity > 99) {
    res.status(400).json({ error: 'Invalid quantity' });
    return;
  }
  try {
    if (quantity === 0) {
      await db
        .delete(cartItems)
        .where(
          and(
            eq(cartItems.customerId, req.customer!.id),
            eq(cartItems.productId, productId),
            eq(cartItems.unitId, unitId)
          )
        );
      res.json({ productId, unitId, quantity: 0 });
      return;
    }

    const exists = await db
      .select({ id: products.id, active: products.active })
      .from(products)
      .where(eq(products.id, productId))
      .limit(1);
    if (!exists[0] || !exists[0].active) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }

    await db
      .insert(cartItems)
      .values({ customerId: req.customer!.id, productId, unitId, quantity })
      .onConflictDoUpdate({
        target: [cartItems.customerId, cartItems.productId, cartItems.unitId],
        set: { quantity },
      });

    res.json({ productId, unitId, quantity });
  } catch (error) {
    handleDbError(res, 'PUT /commerce/cart/:id', error);
  }
});

router.get('/commerce/saved-vouchers', requireAuth, async (req: AuthRequest, res) => {
  try {
    res.json(await db.select({ promotionCode: savedVouchers.promotionCode }).from(savedVouchers)
      .where(eq(savedVouchers.customerId, req.customer!.id))
      .orderBy(desc(savedVouchers.savedAt), asc(savedVouchers.promotionCode)).limit(30));
  } catch (error) {
    handleDbError(res, 'GET /commerce/saved-vouchers', error);
  }
});

router.put('/commerce/saved-vouchers/:code', requireAuth, async (req: AuthRequest, res) => {
  const promotionCode = req.params.code.trim().toUpperCase();
  if (!promotionCode || promotionCode.length > 50) { res.status(400).json({ error: 'Invalid voucher' }); return; }
  try {
    const now = new Date();
    const [active] = await db.select({ code: promotions.code }).from(promotions).where(and(
      eq(promotions.code, promotionCode), eq(promotions.active, true),
      or(isNull(promotions.startsAt), lte(promotions.startsAt, now)),
      or(isNull(promotions.endsAt), gt(promotions.endsAt, now)),
    )).limit(1);
    if (!active) { res.status(404).json({ error: 'Voucher unavailable' }); return; }
    await db.insert(savedVouchers).values({ customerId: req.customer!.id, promotionCode }).onConflictDoNothing();
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, 'PUT /commerce/saved-vouchers', error);
  }
});

router.delete('/commerce/saved-vouchers/:code', requireAuth, async (req: AuthRequest, res) => {
  const promotionCode = req.params.code.trim().toUpperCase();
  if (!promotionCode || promotionCode.length > 50) { res.status(400).json({ error: 'Invalid voucher' }); return; }
  try {
    await db.delete(savedVouchers).where(and(eq(savedVouchers.customerId, req.customer!.id), eq(savedVouchers.promotionCode, promotionCode)));
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, 'DELETE /commerce/saved-vouchers', error);
  }
});

router.get('/commerce/wishlist', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({ productId: wishlistItems.productId })
      .from(wishlistItems)
      .where(eq(wishlistItems.customerId, req.customer!.id));
    res.json(rows);
  } catch (error) {
    handleDbError(res, 'GET /commerce/wishlist', error);
  }
});

router.put('/commerce/wishlist/:id', requireAuth, async (req: AuthRequest, res) => {
  const productId = req.params.id;
  try {
    await db
      .insert(wishlistItems)
      .values({ customerId: req.customer!.id, productId })
      .onConflictDoNothing();
    res.json({ productId, saved: true });
  } catch (error) {
    handleDbError(res, 'PUT /commerce/wishlist/:id', error);
  }
});

router.delete('/commerce/wishlist/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db
      .delete(wishlistItems)
      .where(and(eq(wishlistItems.customerId, req.customer!.id), eq(wishlistItems.productId, req.params.id)));
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, 'DELETE /commerce/wishlist/:id', error);
  }
});

router.post('/commerce/quote', requireAuth, async (req: AuthRequest, res) => {
  const productIds: string[] = Array.isArray(req.body?.productIds)
    ? req.body.productIds.filter((id: unknown): id is string => typeof id === 'string')
    : [];
  const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';

  try {
    const cartRows = await db
      .select({ cart: cartItems, product: products, unit: productUnits })
      .from(cartItems)
      .innerJoin(products, eq(cartItems.productId, products.id))
      .leftJoin(productUnits, eq(cartItems.unitId, productUnits.id))
      .where(eq(cartItems.customerId, req.customer!.id));

    const selectedRows =
      productIds.length > 0
        ? cartRows.filter((r) => {
            const lineKey = r.cart.unitId ? `${r.cart.productId}:${r.cart.unitId}` : r.cart.productId;
            return productIds.includes(lineKey) || productIds.includes(r.cart.productId);
          })
        : cartRows;

    const subtotal = selectedRows.reduce((sum, r) => {
      const price = r.unit?.price ?? r.product.price;
      return sum + price * r.cart.quantity;
    }, 0);

    let promo = null;
    if (code) {
      const promoRows = await db
        .select()
        .from(promotions)
        .where(eq(promotions.code, code))
        .limit(1);
      promo = promoRows[0] ?? null;
      if (!promo) {
        res.status(400).json({ error: 'Promotion code not found' });
        return;
      }
    }

    const result = calculateQuote(subtotal, promo);
    res.json(result);
  } catch (error) {
    if (error instanceof Error && (error.message === 'INVALID_VOUCHER' || error.message === 'INVALID_SUBTOTAL')) {
      res.status(400).json({ error: 'Voucher is not applicable to this cart' });
      return;
    }
    handleDbError(res, 'POST /commerce/quote', error);
  }
});

router.get('/commerce/orders', requireAuth, async (req: AuthRequest, res) => {
  try {
    const orderRows = await db
      .select()
      .from(orders)
      .where(eq(orders.customerId, req.customer!.id))
      .orderBy(desc(orders.createdAt));

    if (orderRows.length === 0) {
      res.json([]);
      return;
    }

    const ids = orderRows.map((o) => o.id);
    const [itemsRows, comboRows] = await Promise.all([
      db.select().from(orderItems).where(inArray(orderItems.orderId, ids)),
      db.select().from(orderCombos).where(inArray(orderCombos.orderId, ids)),
    ]);

    const itemsByOrder = new Map<string, typeof itemsRows>();
    for (const item of itemsRows) {
      const arr = itemsByOrder.get(item.orderId) ?? [];
      arr.push(item);
      itemsByOrder.set(item.orderId, arr);
    }

    const combosByOrder = new Map<string, typeof comboRows>();
    for (const c of comboRows) {
      const arr = combosByOrder.get(c.orderId) ?? [];
      arr.push(c);
      combosByOrder.set(c.orderId, arr);
    }

    res.json(
      orderRows.map((o) => ({
        ...o,
        items: itemsByOrder.get(o.id) ?? [],
        combos: combosByOrder.get(o.id) ?? [],
      })),
    );
  } catch (error) {
    handleDbError(res, 'GET /commerce/orders', error);
  }
});

router.post('/commerce/checkout', requireAuth, async (req: AuthRequest, res) => {
  const customerId = req.customer!.id;
  const key = typeof req.body?.key === 'string' ? req.body.key.trim() : null;
  const recipient = typeof req.body?.recipient === 'string' ? req.body.recipient.trim() : '';
  const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
  const address = typeof req.body?.address === 'string' ? req.body.address.trim() : '';
  const payment = typeof req.body?.payment === 'string' ? req.body.payment.trim() : 'cod';
  const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
  const productIds: string[] = Array.isArray(req.body?.productIds)
    ? req.body.productIds.filter((id: unknown): id is string => typeof id === 'string')
    : [];

  if (!recipient || !phone || !address) {
    res.status(400).json({ error: 'Delivery details are required' });
    return;
  }

  try {
    if (key) {
      const existing = await db
        .select()
        .from(orders)
        .where(and(eq(orders.customerId, customerId), eq(orders.checkoutKey, key)))
        .limit(1);
      if (existing[0]) {
        const items = await db.select().from(orderItems).where(eq(orderItems.orderId, existing[0].id));
        res.json({ ...existing[0], items, combos: [] });
        return;
      }
    }

    const created = await db.transaction(async (tx) => {
      const cartRows = await tx
        .select({
          cart: cartItems,
          product: products,
          inventory: inventories,
          unit: productUnits,
        })
        .from(cartItems)
        .innerJoin(products, eq(cartItems.productId, products.id))
        .leftJoin(inventories, eq(inventories.productId, products.id))
        .leftJoin(productUnits, eq(cartItems.unitId, productUnits.id))
        .where(eq(cartItems.customerId, customerId));

      const selected =
        productIds.length > 0
          ? cartRows.filter((r) => {
              const lineKey = r.cart.unitId ? `${r.cart.productId}:${r.cart.unitId}` : r.cart.productId;
              return productIds.includes(lineKey) || productIds.includes(r.cart.productId);
            })
          : cartRows;

      if (selected.length === 0) {
        throw new Error('EMPTY_CART');
      }

      const baseNeededByProduct = new Map<string, { needed: number; available: number }>();
      for (const row of selected) {
        if (!row.product.active) throw new Error('INACTIVE_PRODUCT');
        const multiplier = row.unit?.multiplier ?? 1;
        const baseNeeded = row.cart.quantity * multiplier;
        const available = (row.inventory?.quantity ?? 0) - (row.inventory?.reservedQuantity ?? 0);
        const prev = baseNeededByProduct.get(row.product.id);
        baseNeededByProduct.set(row.product.id, {
          needed: (prev?.needed ?? 0) + baseNeeded,
          available,
        });
      }
      for (const { needed, available } of baseNeededByProduct.values()) {
        if (available < needed) throw new Error('OUT_OF_STOCK');
      }

      const subtotal = selected.reduce((sum, r) => {
        const itemPrice = r.unit?.price ?? r.product.price;
        return sum + itemPrice * r.cart.quantity;
      }, 0);
      let promo = null;
      if (code) {
        const promoRows = await tx
          .select()
          .from(promotions)
          .where(eq(promotions.code, code))
          .limit(1);
        promo = promoRows[0] ?? null;
        if (!promo) throw new Error('INVALID_VOUCHER');
      }

      const q = calculateQuote(subtotal, promo);
      const orderId = `DOP-${Date.now().toString(36).toUpperCase()}-${randomBytes(2).toString('hex').toUpperCase()}`;

      const [order] = await tx
        .insert(orders)
        .values({
          id: orderId,
          customerId,
          status: 'pending',
          checkoutKey: key,
          address,
          phone,
          recipient,
          payment,
          subtotal: q.subtotal,
          shippingFee: q.shippingFee,
          discount: q.discount,
          promotionCode: promo?.code ?? null,
          promotionKind: promo?.kind ?? null,
          promotionValue: promo?.value ?? null,
          merchandiseDiscount: q.merchandiseDiscount,
          shippingDiscount: q.shippingDiscount,
          total: q.total,
        })
        .returning();

      const insertedItems = [];
      for (const row of selected) {
        const multiplier = row.unit?.multiplier ?? 1;
        const baseDeducted = row.cart.quantity * multiplier;
        const itemPrice = row.unit?.price ?? row.product.price;
        const itemCost = row.product.costKnown ? Math.round(row.product.costPrice * multiplier) : null;
        const unitName = row.unit?.name ?? row.product.unit;

        await tx
          .update(inventories)
          .set({
            reservedQuantity: sql`${inventories.reservedQuantity} + ${baseDeducted}`,
            updatedAt: new Date(),
          })
          .where(eq(inventories.productId, row.product.id));

        const [item] = await tx
          .insert(orderItems)
          .values({
            id: `oi-${randomUUID()}`,
            orderId,
            productId: row.product.id,
            productNameAtSale: row.product.name,
            quantity: row.cart.quantity,
            unitPrice: itemPrice,
            unitCostAtSale: itemCost,
            unitName,
            unitMultiplier: multiplier,
            unitId: row.cart.unitId || null,
          })
          .returning();
        insertedItems.push(item);

        await tx
          .delete(cartItems)
          .where(
            and(
              eq(cartItems.customerId, customerId),
              eq(cartItems.productId, row.product.id),
              eq(cartItems.unitId, row.cart.unitId)
            )
          );
      }

      return { ...order, items: insertedItems, combos: [] };
    });

    res.status(201).json(created);
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === 'EMPTY_CART') {
        res.status(400).json({ error: 'Cart is empty' });
        return;
      }
      if (error.message === 'OUT_OF_STOCK' || error.message === 'INACTIVE_PRODUCT') {
        res.status(409).json({ error: 'One or more items are unavailable' });
        return;
      }
      if (error.message === 'INVALID_VOUCHER') {
        res.status(400).json({ error: 'Voucher cannot be applied' });
        return;
      }
    }
    handleDbError(res, 'POST /commerce/checkout', error);
  }
});

router.get('/commerce/group-orders', requireAuth, async (req: AuthRequest, res) => {
  try {
    const memberRows = await db
      .select({ group: groupOrders })
      .from(groupOrderMembers)
      .innerJoin(groupOrders, eq(groupOrderMembers.groupId, groupOrders.id))
      .where(eq(groupOrderMembers.customerId, req.customer!.id))
      .orderBy(desc(groupOrders.createdAt));

    res.json(memberRows.map((r) => r.group));
  } catch (error) {
    handleDbError(res, 'GET /commerce/group-orders', error);
  }
});

// ============================================================
// STAFF AUTH & ADMIN API (dml.sql STAFF ACCOUNTS)
// ============================================================
router.post('/auth/login', async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required' });
    return;
  }

  try {
    const rows = await db.select().from(staff).where(eq(staff.email, email)).limit(1);
    const user = rows[0];
    if (!user || !user.active || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid staff credentials' });
      return;
    }

    const sessionId = `ss-${randomUUID()}`;
    const refreshToken = randomToken();
    const expiresAt = new Date(Date.now() + STAFF_REFRESH_TTL_MS);

    await db.insert(staffSessions).values({
      id: sessionId,
      staffId: user.id,
      refreshHash: sha256Hex(refreshToken),
      expiresAt,
    });
    await db.insert(auditLogs).values({
      id: `al-${randomUUID()}`,
      staffId: user.id,
      action: 'staff.login',
    });

    const accessToken = issueStaffAccess(user.id, sessionId);
    res.json({
      accessToken,
      refreshToken,
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
    });
  } catch (error) {
    handleDbError(res, 'POST /auth/login', error);
  }
});

router.get('/auth/session', requireStaff, (req: StaffRequest, res) => {
  res.json({ user: req.staffUser });
});

router.post('/auth/logout', requireStaff, async (req: StaffRequest, res) => {
  try {
    await db
      .update(staffSessions)
      .set({ revokedAt: new Date() })
      .where(eq(staffSessions.id, req.staffUser!.sid));
    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, 'POST /auth/logout', error);
  }
});

router.get('/admin/products', requireStaff, async (_req, res) => {
  try {
    const [rows, allUnits] = await Promise.all([
      db
        .select({ product: products, inventory: inventories })
        .from(products)
        .leftJoin(inventories, eq(inventories.productId, products.id))
        .orderBy(asc(products.id)),
      db.select().from(productUnits).orderBy(asc(productUnits.sortOrder)),
    ]);

    const unitsByProduct = new Map<string, (typeof allUnits)[number][]>();
    for (const u of allUnits) {
      const list = unitsByProduct.get(u.productId) ?? [];
      list.push(u);
      unitsByProduct.set(u.productId, list);
    }

    res.json(
      rows.map((r) => ({
        ...r.product,
        inventory: r.inventory,
        units: unitsByProduct.get(r.product.id) ?? [],
      }))
    );
  } catch (error) {
    handleDbError(res, 'GET /admin/products', error);
  }
});

function requireManagerRole(req: StaffRequest, res: Response): boolean {
  if (!req.staffUser || !MANAGER_ROLES.has(req.staffUser.role)) {
    res.status(403).json({ error: 'Forbidden' });
    return false;
  }
  return true;
}

function parseCategoryMeta(body: Record<string, unknown>): { icon?: string; sortOrder?: number } {
  const meta: { icon?: string; sortOrder?: number } = {};
  if (body?.icon !== undefined) {
    if (typeof body.icon !== 'string' || body.icon.length > 255) {
      throw new Error('INVALID_ICON');
    }
    const trimmed = body.icon.trim();
    if (
      trimmed.startsWith('uploads/') &&
      (trimmed.includes('\\') || trimmed.split('/').includes('..') || !trimmed.startsWith('uploads/categories/'))
    ) {
      throw new Error('INVALID_ICON');
    }
    meta.icon = trimmed;
  }
  if (body?.sortOrder !== undefined) {
    const sortOrder = Number(body.sortOrder);
    if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 100000) {
      throw new Error('INVALID_SORT_ORDER');
    }
    meta.sortOrder = sortOrder;
  }
  return meta;
}

router.get('/admin/categories', requireStaff, async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(categories)
      .orderBy(asc(categories.sortOrder), asc(categories.name));
    res.json(rows);
  } catch (error) {
    handleDbError(res, 'GET /admin/categories', error);
  }
});

router.post('/admin/categories', requireStaff, async (req: StaffRequest, res) => {
  if (!requireManagerRole(req, res)) return;
  const id = typeof req.body?.id === 'string' ? req.body.id.trim() : '';
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  if (!id || id.length > 200 || !name || name.length > 200) {
    res.status(400).json({ error: 'Invalid category id or name' });
    return;
  }
  let meta: { icon?: string; sortOrder?: number };
  try {
    meta = parseCategoryMeta(req.body ?? {});
  } catch {
    res.status(400).json({ error: 'Invalid category metadata' });
    return;
  }

  try {
    const created = await db.transaction(async (tx) => {
      const existing = await tx
        .select({ id: categories.id })
        .from(categories)
        .where(eq(categories.id, id))
        .limit(1);
      if (existing.length > 0) throw new Error('DUPLICATE_CATEGORY');

      const [cat] = await tx
        .insert(categories)
        .values({
          id,
          name,
          icon: meta.icon ?? '',
          sortOrder: meta.sortOrder ?? 0,
        })
        .returning();
      await tx.insert(auditLogs).values({
        id: `al-${randomUUID()}`,
        staffId: req.staffUser!.id,
        action: `CATEGORY_CREATE:${id}`,
      });
      return cat;
    });
    res.status(201).json(created);
  } catch (error) {
    if (error instanceof Error && error.message === 'DUPLICATE_CATEGORY') {
      res.status(409).json({ error: 'Category already exists' });
      return;
    }
    handleDbError(res, 'POST /admin/categories', error);
  }
});

router.patch('/admin/categories/:id', requireStaff, async (req: StaffRequest, res) => {
  if (!requireManagerRole(req, res)) return;
  const id = req.params.id;
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  if (!name || name.length > 200) {
    res.status(400).json({ error: 'Invalid category name' });
    return;
  }
  let meta: { icon?: string; sortOrder?: number };
  try {
    meta = parseCategoryMeta(req.body ?? {});
  } catch {
    res.status(400).json({ error: 'Invalid category metadata' });
    return;
  }

  try {
    const updated = await db.transaction(async (tx) => {
      const existing = await tx
        .select({ id: categories.id })
        .from(categories)
        .where(eq(categories.id, id))
        .limit(1);
      if (existing.length === 0) throw new Error('NOT_FOUND');

      const [cat] = await tx
        .update(categories)
        .set({ name, ...meta })
        .where(eq(categories.id, id))
        .returning();
      await tx.insert(auditLogs).values({
        id: `al-${randomUUID()}`,
        staffId: req.staffUser!.id,
        action: `CATEGORY_UPDATE:${id}`,
      });
      return cat;
    });
    res.json(updated);
  } catch (error) {
    if (error instanceof Error && error.message === 'NOT_FOUND') {
      res.status(404).json({ error: 'Category not found' });
      return;
    }
    handleDbError(res, 'PATCH /admin/categories/:id', error);
  }
});

router.delete('/admin/categories/:id', requireStaff, async (req: StaffRequest, res) => {
  if (!requireManagerRole(req, res)) return;
  const id = req.params.id;
  try {
    const removedIcon = await db.transaction(async (tx) => {
      const inUse = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(products)
        .where(eq(products.category, id));
      if ((inUse[0]?.count ?? 0) > 0) throw new Error('CATEGORY_IN_USE');

      const existing = await tx
        .select({ id: categories.id, icon: categories.icon })
        .from(categories)
        .where(eq(categories.id, id))
        .limit(1);
      if (!existing[0]) throw new Error('NOT_FOUND');

      await tx.delete(categories).where(eq(categories.id, id));
      await tx.insert(auditLogs).values({
        id: `al-${randomUUID()}`,
        staffId: req.staffUser!.id,
        action: `CATEGORY_DELETE:${id}`,
      });
      return existing[0].icon;
    });

    if (removedIcon) {
      const stillReferenced = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(categories)
        .where(eq(categories.icon, removedIcon));
      if ((stillReferenced[0]?.count ?? 0) === 0) {
        await categoryImageStorage.removeUploaded(removedIcon).catch(() => {});
      }
    }
    res.json({ ok: true });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === 'CATEGORY_IN_USE') {
        res.status(409).json({ error: 'Category in use' });
        return;
      }
      if (error.message === 'NOT_FOUND') {
        res.status(404).json({ error: 'Category not found' });
        return;
      }
    }
    handleDbError(res, 'DELETE /admin/categories/:id', error);
  }
});

router.post('/admin/categories/:id/images', requireStaff, async (req: StaffRequest, res) => {
  if (!requireManagerRole(req, res)) return;
  const id = req.params.id;

  let fileBuffer: Buffer;
  try {
    fileBuffer = await readMultipartFile(req, 'file');
  } catch (error) {
    if (error instanceof InvalidImageError) {
      res.status(400).json({ error: error.message });
      return;
    }
    res.status(400).json({ error: 'Invalid upload request' });
    return;
  }

  try {
    const existing = await db
      .select({ id: categories.id, icon: categories.icon })
      .from(categories)
      .where(eq(categories.id, id))
      .limit(1);
    const current = existing[0];
    if (!current) {
      res.status(404).json({ error: 'Category not found' });
      return;
    }

    let nextPath: string;
    try {
      nextPath = await categoryImageStorage.save(id, fileBuffer);
    } catch (error) {
      if (error instanceof InvalidImageError) {
        res.status(400).json({ error: error.message });
        return;
      }
      throw error;
    }

    try {
      await db.update(categories).set({ icon: nextPath }).where(eq(categories.id, id));
    } catch (error) {
      await categoryImageStorage.removeUploaded(nextPath).catch(() => {});
      throw error;
    }

    await db
      .insert(auditLogs)
      .values({
        id: `al-${randomUUID()}`,
        staffId: req.staffUser!.id,
        action: `CATEGORY_IMAGE_UPLOAD:${id}`,
      })
      .catch(() => {});

    if (current.icon && current.icon !== nextPath) {
      const stillUsed = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(categories)
        .where(eq(categories.icon, current.icon));
      if ((stillUsed[0]?.count ?? 0) === 0) {
        await categoryImageStorage.removeUploaded(current.icon).catch(() => {});
      }
    }

    res.json({ id, icon: nextPath });
  } catch (error) {
    handleDbError(res, 'POST /admin/categories/:id/images', error);
  }
});

router.delete('/admin/categories/:id/images', requireStaff, async (req: StaffRequest, res) => {
  if (!requireManagerRole(req, res)) return;
  const id = req.params.id;
  try {
    const existing = await db
      .select({ id: categories.id, icon: categories.icon })
      .from(categories)
      .where(eq(categories.id, id))
      .limit(1);
    const current = existing[0];
    if (!current) {
      res.status(404).json({ error: 'Category not found' });
      return;
    }

    await db.update(categories).set({ icon: '' }).where(eq(categories.id, id));
    await db
      .insert(auditLogs)
      .values({
        id: `al-${randomUUID()}`,
        staffId: req.staffUser!.id,
        action: `CATEGORY_IMAGE_DELETE:${id}`,
      })
      .catch(() => {});

    if (current.icon) {
      const stillUsed = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(categories)
        .where(eq(categories.icon, current.icon));
      if ((stillUsed[0]?.count ?? 0) === 0) {
        await categoryImageStorage.removeUploaded(current.icon).catch(() => {});
      }
    }

    res.json({ ok: true });
  } catch (error) {
    handleDbError(res, 'DELETE /admin/categories/:id/images', error);
  }
});

router.get('/admin/customers', requireStaff, async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: customers.id,
        name: customers.name,
        email: customers.email,
        phone: customers.phone,
      })
      .from(customers)
      .orderBy(asc(customers.id))
      .limit(100);
    res.json(rows);
  } catch (error) {
    handleDbError(res, 'GET /admin/customers', error);
  }
});

router.get('/admin/staff', requireStaff, async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: staff.id,
        email: staff.email,
        name: staff.name,
        role: staff.role,
        active: staff.active,
      })
      .from(staff)
      .orderBy(asc(staff.id));
    res.json(rows);
  } catch (error) {
    handleDbError(res, 'GET /admin/staff', error);
  }
});

router.get('/admin/orders', requireStaff, async (_req, res) => {
  try {
    const rows = await db.select().from(orders).orderBy(desc(orders.createdAt)).limit(100);
    res.json(rows);
  } catch (error) {
    handleDbError(res, 'GET /admin/orders', error);
  }
});

router.get('/admin/dashboard', requireStaff, async (req, res) => {
  const from = new Date(String(req.query.from ?? ''));
  const to = new Date(String(req.query.to ?? ''));
  const chartFrom = new Date(String(req.query.chartFrom ?? ''));
  const chartTo = new Date(String(req.query.chartTo ?? ''));
  if (
    !Number.isFinite(from.getTime()) ||
    !Number.isFinite(to.getTime()) ||
    !Number.isFinite(chartFrom.getTime()) ||
    !Number.isFinite(chartTo.getTime())
  ) {
    res.status(400).json({ error: 'Invalid dashboard date range' });
    return;
  }
  try {
    const [productCount, customerCount, periodOrders, chartOrders] = await Promise.all([
      db.select({ count: sql<number>`count(*)::int` }).from(products).where(eq(products.active, true)),
      db.select({ count: sql<number>`count(*)::int` }).from(customers),
      db
        .select()
        .from(orders)
        .where(and(gte(orders.createdAt, from), lt(orders.createdAt, to))),
      db
        .select({ createdAt: orders.createdAt, total: orders.total })
        .from(orders)
        .where(and(eq(orders.status, 'completed'), gte(orders.createdAt, chartFrom), lt(orders.createdAt, chartTo)))
        .orderBy(asc(orders.createdAt)),
    ]);

    const completed = periodOrders.filter((o) => o.status === 'completed');
    const completedOrderRevenue = completed.reduce((s, o) => s + o.total, 0);

    res.json({
      products: productCount[0]?.count ?? 0,
      customers: customerCount[0]?.count ?? 0,
      orders: periodOrders.length,
      completedOrders: completed.length,
      completedOrderRevenue,
      completedOrderCogs: 0,
      completedOrderCostComplete: true,
      completedOrderGrossProfitBeforeVoucher: completedOrderRevenue,
      dailyCompletedOrders: chartOrders,
    });
  } catch (error) {
    handleDbError(res, 'GET /admin/dashboard', error);
  }
});

// ============================================================
// STOCK RECEIPTS (QUẢN LÝ NHẬP KHO & QUY ĐỔI ĐA ĐƠN VỊ)
// ============================================================
const handleGetReceipts = async (_req: Request, res: Response) => {
  try {
    const receiptRows = await db
      .select()
      .from(stockReceipts)
      .orderBy(desc(stockReceipts.createdAt))
      .limit(100);

    const result = await Promise.all(
      receiptRows.map(async (r) => {
        const itemRows = await db
          .select({
            item: stockReceiptItems,
            product: products,
          })
          .from(stockReceiptItems)
          .leftJoin(products, eq(stockReceiptItems.productId, products.id))
          .where(eq(stockReceiptItems.receiptId, r.id));

        return {
          ...r,
          items: itemRows.map((it) => ({
            id: it.item.id,
            productId: it.item.productId,
            quantity: it.item.quantity,
            unitCost: it.item.unitCost,
            unitName: it.item.unitName,
            multiplier: it.item.multiplier,
            product: it.product
              ? { name: it.product.name, unit: it.product.unit }
              : undefined,
          })),
        };
      })
    );

    res.json(result);
  } catch (error) {
    handleDbError(res, 'GET /inventory/receipts', error);
  }
};

router.get('/inventory/receipts', handleGetReceipts);
router.get('/admin/inventory/receipts', handleGetReceipts);

const handleCreateReceipt = async (req: Request, res: Response) => {
  try {
    const reference = typeof req.body?.reference === 'string' ? req.body.reference.trim() : '';
    const supplierName = typeof req.body?.supplierName === 'string' ? req.body.supplierName.trim() : '';
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : '';
    const items = Array.isArray(req.body?.items) ? req.body.items : [];

    if (!reference || !supplierName || items.length === 0) {
      res.status(400).json({ error: 'Kiểm tra mã phiếu, nhà cung cấp và danh sách sản phẩm' });
      return;
    }

    const receiptId = `rcpt-${randomUUID()}`;
    const staffId = (req as StaffRequest).staffUser?.id ?? 'seed-staff-1';

    await db.transaction(async (tx) => {
      await tx.insert(stockReceipts).values({
        id: receiptId,
        reference,
        supplierName,
        notes,
        status: 'DRAFT',
        createdBy: staffId,
      });

      for (const item of items) {
        const productId = String(item.productId);
        const quantity = Number(item.quantity) || 1;
        const unitCost = Number(item.unitCost) || 0;
        const multiplier = Number(item.multiplier) || 1;
        const unitName = typeof item.unitName === 'string' ? item.unitName : null;

        await tx.insert(stockReceiptItems).values({
          id: `ri-${randomUUID()}`,
          receiptId,
          productId,
          quantity,
          unitCost,
          unitName,
          multiplier,
        });
      }
    });

    res.status(201).json({ id: receiptId, reference, status: 'DRAFT' });
  } catch (error) {
    handleDbError(res, 'POST /inventory/receipts', error);
  }
};

router.post('/inventory/receipts', handleCreateReceipt);
router.post('/admin/inventory/receipts', handleCreateReceipt);

const handleConfirmReceipt = async (req: Request, res: Response) => {
  const receiptId = req.params.id;
  try {
    await db.transaction(async (tx) => {
      const receipt = await tx
        .select()
        .from(stockReceipts)
        .where(eq(stockReceipts.id, receiptId))
        .limit(1);

      if (!receipt[0] || receipt[0].status !== 'DRAFT') {
        throw new Error('RECEIPT_PROCESSED_OR_NOT_FOUND');
      }

      const items = await tx
        .select()
        .from(stockReceiptItems)
        .where(eq(stockReceiptItems.receiptId, receiptId));

      for (const line of items) {
        const multiplier = line.multiplier ?? 1;
        const baseQuantityAdded = line.quantity * multiplier;
        const costPerBaseUnit = Math.round(line.unitCost / multiplier);

        const inv = await tx
          .select({ inventory: inventories, product: products })
          .from(inventories)
          .innerJoin(products, eq(inventories.productId, products.id))
          .where(eq(inventories.productId, line.productId))
          .limit(1);

        const currentQty = inv[0]?.inventory?.quantity ?? 0;
        const currentCost = inv[0]?.product?.costPrice ?? 0;
        const costKnown = inv[0]?.product?.costKnown ?? false;

        const nextQty = currentQty + baseQuantityAdded;
        const nextCost =
          currentQty === 0 || !costKnown
            ? costPerBaseUnit
            : Math.round(
                (currentQty * currentCost + baseQuantityAdded * costPerBaseUnit) / nextQty
              );
        const existingUnits = await tx
          .select({ id: productUnits.id })
          .from(productUnits)
          .where(eq(productUnits.productId, line.productId))
          .limit(1);
        const hasCustomUnits = existingUnits.length > 0;
        const nextPrice = !hasCustomUnits && nextCost > 0 ? Math.round((nextCost * 1.15) / 100) * 100 : undefined;

        await tx
          .insert(inventories)
          .values({
            productId: line.productId,
            quantity: nextQty,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: inventories.productId,
            set: { quantity: nextQty, updatedAt: new Date() },
          });

        await tx
          .update(products)
          .set({
            costPrice: nextCost,
            costKnown: true,
            ...(nextPrice ? { price: nextPrice } : {}),
          })
          .where(eq(products.id, line.productId));

        const unitLabel = line.unitName ? ` (${line.quantity} ${line.unitName})` : '';
        await tx.insert(stockMovements).values({
          id: `sm-${randomUUID()}`,
          productId: line.productId,
          delta: baseQuantityAdded,
          reason: `Phiếu nhập ${receipt[0].reference}${unitLabel}`,
          receiptId,
        });
      }

      await tx
        .update(stockReceipts)
        .set({ status: 'CONFIRMED', confirmedAt: new Date() })
        .where(eq(stockReceipts.id, receiptId));
    });

    res.json({ ok: true, id: receiptId, status: 'CONFIRMED' });
  } catch (error) {
    handleDbError(res, 'POST /inventory/receipts/:id/confirm', error);
  }
};

router.post('/inventory/receipts/:id/confirm', handleConfirmReceipt);
router.post('/admin/inventory/receipts/:id/confirm', handleConfirmReceipt);

export { router as apiRouter };
