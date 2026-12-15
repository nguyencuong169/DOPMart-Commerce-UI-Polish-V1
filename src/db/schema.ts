import {
  boolean,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core';

export const categories = pgTable('Category', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  icon: text('icon').notNull().default(''),
  sortOrder: integer('sortOrder').notNull().default(0),
});

export const products = pgTable(
  'Product',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    unit: text('unit').notNull(),
    brand: text('brand').notNull(),
    origin: text('origin').notNull(),
    shelfLife: text('shelfLife').notNull(),
    calories: text('calories').notNull(),
    sugar: text('sugar').notNull(),
    sodium: text('sodium').notNull(),
    protein: text('protein').notNull(),
    category: text('category')
      .notNull()
      .references(() => categories.id, { onUpdate: 'cascade', onDelete: 'restrict' }),
    badge: text('badge').notNull(),
    desc: text('desc').notNull(),
    price: integer('price').notNull(),
    costPrice: integer('costPrice').notNull().default(0),
    costKnown: boolean('costKnown').notNull().default(false),
    target: integer('target').notNull().default(10),
    imagePath: text('imagePath'),
    oldPrice: integer('oldPrice'),
    isNew: boolean('isNew').notNull().default(false),
    isFeatured: boolean('isFeatured').notNull().default(false),
    active: boolean('active').notNull().default(true),
    variantGroup: text('variantGroup'),
    variantLabel: text('variantLabel'),
    baseUnit: text('baseUnit'),
  },
  (table) => [
    index('Product_category_active_idx').on(table.category, table.active),
    index('Product_imagePath_idx').on(table.imagePath),
    index('Product_variantGroup_idx').on(table.variantGroup),
  ],
);

export const productUnits = pgTable(
  'ProductUnit',
  {
    id: text('id').primaryKey(),
    productId: text('productId')
      .notNull()
      .references(() => products.id, { onUpdate: 'cascade', onDelete: 'cascade' }),
    name: text('name').notNull(),
    multiplier: integer('multiplier').notNull().default(1),
    price: integer('price').notNull(),
    oldPrice: integer('oldPrice'),
    imagePath: text('imagePath'),
    isDefault: boolean('isDefault').notNull().default(false),
    sortOrder: integer('sortOrder').notNull().default(0),
    createdAt: timestamp('createdAt', { precision: 3 }).notNull().defaultNow(),
  },
  (table) => [
    unique('ProductUnit_productId_name_key').on(table.productId, table.name),
    index('ProductUnit_productId_sortOrder_idx').on(table.productId, table.sortOrder),
  ],
);

export const inventories = pgTable('Inventory', {
  productId: text('productId')
    .primaryKey()
    .references(() => products.id, { onUpdate: 'cascade', onDelete: 'restrict' }),
  quantity: integer('quantity').notNull().default(0),
  reservedQuantity: integer('reservedQuantity').notNull().default(0),
  updatedAt: timestamp('updatedAt', { precision: 3 }).notNull().defaultNow(),
});

export const customers = pgTable('Customer', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  phone: text('phone'),
  passwordHash: text('passwordHash'),
});

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  customerId: text('customer_id').references(() => customers.id, {
    onUpdate: 'cascade',
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow(),
});

export const staff = pgTable('Staff', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  role: text('role').notNull(),
  passwordHash: text('passwordHash'),
  active: boolean('active').notNull().default(false),
});

export const orders = pgTable(
  'Order',
  {
    id: text('id').primaryKey(),
    customerId: text('customerId')
      .notNull()
      .references(() => customers.id, { onUpdate: 'cascade', onDelete: 'restrict' }),
    status: text('status').notNull().default('pending'),
    checkoutKey: text('checkoutKey'),
    address: text('address').notNull().default(''),
    phone: text('phone').notNull().default(''),
    recipient: text('recipient').notNull().default(''),
    payment: text('payment').notNull().default('cod'),
    subtotal: integer('subtotal').notNull().default(0),
    shippingFee: integer('shippingFee').notNull().default(0),
    discount: integer('discount').notNull().default(0),
    promotionCode: text('promotionCode'),
    promotionKind: text('promotionKind'),
    promotionValue: integer('promotionValue'),
    merchandiseDiscount: integer('merchandiseDiscount').notNull().default(0),
    shippingDiscount: integer('shippingDiscount').notNull().default(0),
    total: integer('total').notNull(),
    createdAt: timestamp('createdAt', { precision: 3 }).notNull().defaultNow(),
  },
  (table) => [
    unique('Order_customerId_checkoutKey_key').on(table.customerId, table.checkoutKey),
    index('Order_customerId_createdAt_idx').on(table.customerId, table.createdAt),
    index('Order_status_createdAt_idx').on(table.status, table.createdAt),
    index('Order_createdAt_idx').on(table.createdAt),
    index('Order_promotionCode_status_idx').on(table.promotionCode, table.status),
  ],
);

export const orderItems = pgTable(
  'OrderItem',
  {
    id: text('id').primaryKey(),
    orderId: text('orderId')
      .notNull()
      .references(() => orders.id, { onUpdate: 'cascade', onDelete: 'restrict' }),
    productId: text('productId')
      .notNull()
      .references(() => products.id, { onUpdate: 'cascade', onDelete: 'restrict' }),
    productNameAtSale: text('productNameAtSale'),
    quantity: integer('quantity').notNull(),
    unitPrice: integer('unitPrice').notNull(),
    unitCostAtSale: integer('unitCostAtSale'),
    sourceComboId: text('sourceComboId'),
    unitName: text('unitName'),
    unitMultiplier: integer('unitMultiplier').notNull().default(1),
    unitId: text('unitId'),
  },
  (table) => [
    index('OrderItem_orderId_idx').on(table.orderId),
    index('OrderItem_productId_idx').on(table.productId),
  ],
);

export const promotions = pgTable('Promotion', {
  id: text('id').primaryKey(),
  code: text('code').notNull().unique(),
  kind: text('kind').notNull(),
  value: integer('value').notNull(),
  minimum: integer('minimum').notNull().default(0),
  quantityLimit: integer('quantityLimit').notNull().default(0),
  active: boolean('active').notNull().default(false),
  startsAt: timestamp('startsAt', { precision: 3 }),
  endsAt: timestamp('endsAt', { precision: 3 }),
});

export const savedVouchers = pgTable(
  'SavedVoucher',
  {
    customerId: text('customerId').notNull()
      .references(() => customers.id, { onUpdate: 'cascade', onDelete: 'cascade' }),
    promotionCode: text('promotionCode').notNull()
      .references(() => promotions.code, { onUpdate: 'cascade', onDelete: 'cascade' }),
    savedAt: timestamp('savedAt', { precision: 3 }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.customerId, table.promotionCode] }),
    index('SavedVoucher_promotionCode_idx').on(table.promotionCode),
  ],
);

export const combos = pgTable(
  'Combo',
  {
    id: text('id').primaryKey(),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    desc: text('desc'),
    status: text('status').notNull().default('active'),
    quantityLimit: integer('quantityLimit').notNull().default(0),
    quantitySold: integer('quantitySold').notNull().default(0),
    startDate: timestamp('startDate', { precision: 3 }),
    endDate: timestamp('endDate', { precision: 3 }),
    dailyHours: text('dailyHours'),
    comboPrice: integer('comboPrice').notNull(),
    discountPct: integer('discountPct').notNull().default(0),
    isActive: boolean('isActive').notNull().default(true),
    createdAt: timestamp('createdAt', { precision: 3 }).notNull().defaultNow(),
  },
  (table) => [index('Combo_isActive_status_idx').on(table.isActive, table.status)],
);

export const comboItems = pgTable(
  'ComboItem',
  {
    id: text('id').primaryKey(),
    comboId: text('comboId')
      .notNull()
      .references(() => combos.id, { onUpdate: 'cascade', onDelete: 'cascade' }),
    productId: text('productId')
      .notNull()
      .references(() => products.id, { onUpdate: 'cascade', onDelete: 'restrict' }),
    qty: integer('qty').notNull().default(1),
    discountPct: integer('discountPct'),
  },
  (table) => [unique('ComboItem_comboId_productId_key').on(table.comboId, table.productId)],
);

export const staffSessions = pgTable(
  'StaffSession',
  {
    id: text('id').primaryKey(),
    staffId: text('staffId')
      .notNull()
      .references(() => staff.id, { onUpdate: 'cascade', onDelete: 'cascade' }),
    refreshHash: text('refreshHash').notNull().unique(),
    expiresAt: timestamp('expiresAt', { precision: 3 }).notNull(),
    revokedAt: timestamp('revokedAt', { precision: 3 }),
  },
  (table) => [index('StaffSession_staffId_idx').on(table.staffId)],
);

export const auditLogs = pgTable(
  'AuditLog',
  {
    id: text('id').primaryKey(),
    staffId: text('staffId').references(() => staff.id, {
      onUpdate: 'cascade',
      onDelete: 'set null',
    }),
    action: text('action').notNull(),
    createdAt: timestamp('createdAt', { precision: 3 }).notNull().defaultNow(),
  },
  (table) => [index('AuditLog_staffId_createdAt_idx').on(table.staffId, table.createdAt)],
);

export const stockReceipts = pgTable(
  'StockReceipt',
  {
    id: text('id').primaryKey(),
    reference: text('reference').notNull().unique(),
    supplierName: text('supplierName').notNull(),
    notes: text('notes').notNull().default(''),
    status: text('status').notNull().default('DRAFT'),
    createdBy: text('createdBy')
      .notNull()
      .references(() => staff.id, { onUpdate: 'cascade', onDelete: 'restrict' }),
    createdAt: timestamp('createdAt', { precision: 3 }).notNull().defaultNow(),
    confirmedAt: timestamp('confirmedAt', { precision: 3 }),
  },
  (table) => [
    index('StockReceipt_status_createdAt_idx').on(table.status, table.createdAt),
    index('StockReceipt_createdBy_idx').on(table.createdBy),
  ],
);

export const stockReceiptItems = pgTable(
  'StockReceiptItem',
  {
    id: text('id').primaryKey(),
    receiptId: text('receiptId')
      .notNull()
      .references(() => stockReceipts.id, { onUpdate: 'cascade', onDelete: 'cascade' }),
    productId: text('productId')
      .notNull()
      .references(() => products.id, { onUpdate: 'cascade', onDelete: 'restrict' }),
    quantity: integer('quantity').notNull(),
    unitCost: integer('unitCost').notNull(),
    unitName: text('unitName'),
    multiplier: integer('multiplier').notNull().default(1),
  },
  (table) => [
    unique('StockReceiptItem_receiptId_productId_key').on(table.receiptId, table.productId),
    index('StockReceiptItem_productId_idx').on(table.productId),
  ],
);

export const stockMovements = pgTable(
  'StockMovement',
  {
    id: text('id').primaryKey(),
    productId: text('productId')
      .notNull()
      .references(() => products.id, { onUpdate: 'cascade', onDelete: 'restrict' }),
    delta: integer('delta').notNull(),
    reason: text('reason').notNull(),
    staffId: text('staffId').references(() => staff.id, {
      onUpdate: 'cascade',
      onDelete: 'set null',
    }),
    receiptId: text('receiptId').references(() => stockReceipts.id, {
      onUpdate: 'cascade',
      onDelete: 'set null',
    }),
    createdAt: timestamp('createdAt', { precision: 3 }).notNull().defaultNow(),
  },
  (table) => [
    index('StockMovement_productId_createdAt_idx').on(table.productId, table.createdAt),
    index('StockMovement_receiptId_idx').on(table.receiptId),
    index('StockMovement_staffId_createdAt_idx').on(table.staffId, table.createdAt),
  ],
);

export const customerSessions = pgTable(
  'CustomerSession',
  {
    hash: text('hash').primaryKey(),
    customerId: text('customerId')
      .notNull()
      .references(() => customers.id, { onUpdate: 'cascade', onDelete: 'cascade' }),
    expiresAt: timestamp('expiresAt', { precision: 3 }).notNull(),
  },
  (table) => [
    index('CustomerSession_expiresAt_idx').on(table.expiresAt),
    index('CustomerSession_customerId_idx').on(table.customerId),
  ],
);

export const cartItems = pgTable(
  'CartItem',
  {
    customerId: text('customerId')
      .notNull()
      .references(() => customers.id, { onUpdate: 'cascade', onDelete: 'cascade' }),
    productId: text('productId')
      .notNull()
      .references(() => products.id, { onUpdate: 'cascade', onDelete: 'restrict' }),
    unitId: text('unitId').notNull().default(''),
    quantity: integer('quantity').notNull(),
  },
  (table) => [primaryKey({ columns: [table.customerId, table.productId, table.unitId] })],
);

export const customerAddresses = pgTable(
  'CustomerAddress',
  {
    id: text('id').primaryKey(),
    customerId: text('customerId')
      .notNull()
      .references(() => customers.id, { onUpdate: 'cascade', onDelete: 'cascade' }),
    recipient: text('recipient').notNull(),
    phone: text('phone').notNull(),
    address: text('address').notNull(),
  },
  (table) => [index('CustomerAddress_customerId_idx').on(table.customerId)],
);

export const wishlistItems = pgTable(
  'WishlistItem',
  {
    customerId: text('customerId')
      .notNull()
      .references(() => customers.id, { onUpdate: 'cascade', onDelete: 'cascade' }),
    productId: text('productId')
      .notNull()
      .references(() => products.id, { onUpdate: 'cascade', onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.customerId, table.productId] })],
);

export const orderCombos = pgTable(
  'OrderCombo',
  {
    orderId: text('orderId')
      .notNull()
      .references(() => orders.id, { onUpdate: 'cascade', onDelete: 'cascade' }),
    comboId: text('comboId')
      .notNull()
      .references(() => combos.id, { onUpdate: 'cascade', onDelete: 'restrict' }),
    name: text('name').notNull(),
    quantity: integer('quantity').notNull(),
    unitPrice: integer('unitPrice').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.orderId, table.comboId] }),
    index('OrderCombo_comboId_idx').on(table.comboId),
  ],
);

export const groupOrders = pgTable(
  'GroupOrder',
  {
    id: text('id').primaryKey(),
    inviteCode: text('inviteCode').notNull().unique(),
    name: text('name').notNull(),
    ownerId: text('ownerId')
      .notNull()
      .references(() => customers.id, { onUpdate: 'cascade', onDelete: 'restrict' }),
    status: text('status').notNull().default('OPEN'),
    revision: integer('revision').notNull().default(1),
    ownerCartSnapshot: jsonb('ownerCartSnapshot'),
    expiresAt: timestamp('expiresAt', { precision: 3 }).notNull(),
    createdAt: timestamp('createdAt', { precision: 3 }).notNull().defaultNow(),
    closedAt: timestamp('closedAt', { precision: 3 }),
    orderId: text('orderId')
      .unique()
      .references(() => orders.id, { onUpdate: 'cascade', onDelete: 'set null' }),
  },
  (table) => [
    index('GroupOrder_ownerId_createdAt_idx').on(table.ownerId, table.createdAt),
    index('GroupOrder_status_expiresAt_idx').on(table.status, table.expiresAt),
  ],
);

export const groupOrderMembers = pgTable(
  'GroupOrderMember',
  {
    id: text('id').primaryKey(),
    groupId: text('groupId')
      .notNull()
      .references(() => groupOrders.id, { onUpdate: 'cascade', onDelete: 'cascade' }),
    customerId: text('customerId')
      .notNull()
      .references(() => customers.id, { onUpdate: 'cascade', onDelete: 'cascade' }),
    joinedAt: timestamp('joinedAt', { precision: 3 }).notNull().defaultNow(),
    readyAt: timestamp('readyAt', { precision: 3 }),
  },
  (table) => [
    unique('GroupOrderMember_groupId_customerId_key').on(table.groupId, table.customerId),
    unique('GroupOrderMember_groupId_id_key').on(table.groupId, table.id),
    index('GroupOrderMember_customerId_joinedAt_idx').on(table.customerId, table.joinedAt),
  ],
);

export const groupOrderItems = pgTable(
  'GroupOrderItem',
  {
    id: text('id').primaryKey(),
    groupId: text('groupId')
      .notNull()
      .references(() => groupOrders.id, { onUpdate: 'cascade', onDelete: 'cascade' }),
    memberId: text('memberId').notNull(),
    productId: text('productId')
      .notNull()
      .references(() => products.id, { onUpdate: 'cascade', onDelete: 'restrict' }),
    unitId: text('unitId').notNull().default(''),
    quantity: integer('quantity').notNull(),
  },
  (table) => [
    foreignKey({
      name: 'GroupOrderItem_groupId_memberId_fkey',
      columns: [table.groupId, table.memberId],
      foreignColumns: [groupOrderMembers.groupId, groupOrderMembers.id],
    })
      .onUpdate('cascade')
      .onDelete('cascade'),
    unique('GroupOrderItem_memberId_productId_unitId_key').on(table.memberId, table.productId, table.unitId),
    index('GroupOrderItem_groupId_productId_idx').on(table.groupId, table.productId),
  ],
);
