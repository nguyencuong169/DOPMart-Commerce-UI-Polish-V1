import { CATEGORIES, PRODUCTS } from './mockData';
import type { Promotion, PromotionUpsert } from './types/admin';

const STORAGE_KEY = 'dopmart_admin_mock_db_v1';
const SESSION_TOKEN_PREFIX = 'mock-admin-token:';

interface MockProduct {
  id: string;
  name: string;
  category: string;
  price: number;
  oldPrice: number | null;
  costPrice: number;
  costKnown: boolean;
  target: number;
  active: boolean;
  isNew: boolean;
  isFeatured: boolean;
  unit: string;
  brand: string;
  origin: string;
  shelfLife: string;
  calories: string;
  sugar: string;
  sodium: string;
  protein: string;
  badge: string;
  desc: string;
  imagePath?: string | null;
  inventory: { quantity: number };
}

interface MockCategory {
  id: string;
  name: string;
  icon: string;
  sortOrder: number;
}

interface MockComboItem {
  productId: string;
  qty: number;
  discountPct: number | null;
}

interface MockCombo {
  id: string;
  code: string;
  name: string;
  desc: string;
  status: 'active' | 'paused';
  comboPrice: number;
  discountPct: number;
  quantityLimit: number;
  quantitySold: number;
  startDate: string | null;
  endDate: string | null;
  dailyHours: string | null;
  isActive: boolean;
  createdAt: string;
  items: MockComboItem[];
}

interface MockOrderStatusEvent {
  id: string;
  status: string;
  staffId: string | null;
  staffName: string | null;
  createdAt: string;
}

interface MockOrder {
  id: string;
  status: string;
  total: number;
  recipient: string;
  address: string;
  phone: string;
  channel: string;
  time: string;
  createdAt: string;
  combos?: { comboId: string; name: string; quantity: number; unitPrice: number }[];
  items: { id: string; productId: string; quantity: number; unitPrice: number }[];
  statusHistory: MockOrderStatusEvent[];
}

interface MockCustomer {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  _count: { orders: number };
}

interface MockMovement {
  id: string;
  productId: string;
  delta: number;
  reason: string;
  staffId: string;
  createdAt: string;
}

interface MockReceiptLine {
  productId: string;
  quantity: number;
  unitCost: number;
}

interface MockReceipt {
  id: string;
  reference: string;
  supplierName: string;
  notes: string;
  status: 'DRAFT' | 'CONFIRMED';
  createdAt: string;
  confirmedAt: string | null;
  items: MockReceiptLine[];
}

interface MockBanner {
  id: string;
  title: string;
  image: string;
  href: string;
  sortOrder: number;
  active: boolean;
}

interface MockStaff {
  id: string;
  email: string;
  name: string;
  role: string;
  active: boolean;
  password: string;
}

interface MockDb {
  categories: MockCategory[];
  products: MockProduct[];
  combos: MockCombo[];
  promotions: Promotion[];
  orders: MockOrder[];
  customers: MockCustomer[];
  movements: MockMovement[];
  receipts: MockReceipt[];
  banners: MockBanner[];
  staff: MockStaff[];
}

function isoOffset(daysAgo: number, hour = 10, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

function formatViDateTime(iso: string): string {
  const d = new Date(iso);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()} • ${hh}:${min}`;
}

function createInitialDb(): MockDb {
  const categories: MockCategory[] = CATEGORIES.map((c, idx) => ({
    id: c.id,
    name: c.name,
    icon: ['🥤', '🍿', '🍜', '🍬', '🥜', '🎁', '🏷️'][idx] ?? '📦',
    sortOrder: idx + 1,
  }));

  const stockOverrides: Record<string, number> = {
    p1: 3,
    p2: 2,
    p3: 45,
    p4: 0,
    p5: 5,
    p6: 8,
    p7: 14,
    p8: 22,
    p9: 18,
    p10: 15,
    p11: 20,
  };

  const products: MockProduct[] = PRODUCTS.map((p) => {
    const qty = stockOverrides[p.id] ?? p.stock ?? 32;
    const costPrice = Math.round(p.price * 0.72);
    return {
      id: p.id,
      name: p.name,
      category: p.category,
      price: p.price,
      oldPrice: p.oldPrice ?? null,
      costPrice,
      costKnown: true,
      target: 10,
      active: true,
      isNew: Boolean(p.isNew),
      isFeatured: Boolean(p.isFeatured),
      unit: p.unit ?? 'Cái',
      brand: p.brand ?? 'DOP Mart',
      origin: p.origin ?? 'Việt Nam',
      shelfLife: p.shelfLife ?? '12 tháng',
      calories: p.calories ?? '',
      sugar: p.sugar ?? '',
      sodium: p.sodium ?? '',
      protein: p.protein ?? '',
      badge: p.badge ?? '',
      desc: p.desc ?? '',
      imagePath: null,
      inventory: { quantity: qty },
    };
  });

  const combos: MockCombo[] = [
    {
      id: 'combo-1',
      code: 'COMBO-ID01',
      name: 'Combo Giải lao văn phòng',
      desc: 'Coca-Cola + Lay’s Classic + Mì Hảo Hảo cho giờ nghỉ xế',
      status: 'active',
      comboPrice: 35000,
      discountPct: 15,
      quantityLimit: 50,
      quantitySold: 12,
      startDate: isoOffset(15, 0, 0),
      endDate: isoOffset(-30, 23, 59),
      dailyHours: '08:00 - 21:00',
      isActive: true,
      createdAt: isoOffset(4, 9, 30),
      items: [
        { productId: 'p1', qty: 1, discountPct: 15 },
        { productId: 'p2', qty: 1, discountPct: 15 },
        { productId: 'p5', qty: 1, discountPct: 10 },
      ],
    },
    {
      id: 'combo-2',
      code: 'COMBO-ID02',
      name: 'Combo Nạp năng lượng đêm',
      desc: 'Bánh Choco Pie cùng Đậu phộng cay Tân Tân',
      status: 'active',
      comboPrice: 59000,
      discountPct: 15,
      quantityLimit: 0,
      quantitySold: 7,
      startDate: null,
      endDate: null,
      dailyHours: null,
      isActive: true,
      createdAt: isoOffset(2, 11, 15),
      items: [
        { productId: 'p3', qty: 1, discountPct: 15 },
        { productId: 'p6', qty: 1, discountPct: 15 },
      ],
    },
  ];

  const promotions: Promotion[] = [
    {
      id: 'promo-dop15',
      code: 'DOP15',
      kind: 'percent',
      value: 15,
      minimum: 50000,
      quantityLimit: 0,
      active: true,
      startsAt: isoOffset(10, 0, 0),
      endsAt: isoOffset(-30, 23, 59),
    },
    {
      id: 'promo-freeship',
      code: 'FREESHIP',
      kind: 'shipping',
      value: 15000,
      minimum: 70000,
      quantityLimit: 0,
      active: true,
      startsAt: isoOffset(10, 0, 0),
      endsAt: isoOffset(-30, 23, 59),
    },
    {
      id: 'promo-snack20',
      code: 'SNACK20K',
      kind: 'fixed',
      value: 20000,
      minimum: 120000,
      quantityLimit: 0,
      active: false,
      startsAt: isoOffset(20, 0, 0),
      endsAt: isoOffset(-15, 23, 59),
    },
  ];

  const staff: MockStaff[] = [
    {
      id: 'staff_super_admin',
      email: 'super_admin@demo.invalid',
      name: 'Cường (Admin)',
      role: 'SUPER_ADMIN',
      active: true,
      password: 'DemoPass123!',
    },
    {
      id: 'staff_store_mgr',
      email: 'store_manager@demo.invalid',
      name: 'Minh Anh',
      role: 'STORE_MANAGER',
      active: true,
      password: 'DemoPass123!',
    },
    {
      id: 'staff_warehouse',
      email: 'warehouse_staff@demo.invalid',
      name: 'Hoàng Nam',
      role: 'WAREHOUSE_STAFF',
      active: true,
      password: 'DemoPass123!',
    },
    {
      id: 'staff_sales',
      email: 'sales_staff@demo.invalid',
      name: 'Thảo Vy',
      role: 'SALES_STAFF',
      active: true,
      password: 'DemoPass123!',
    },
  ];

  const orders: MockOrder[] = [
    {
      id: 'DM-2412-0012',
      status: 'pending',
      total: 81000,
      recipient: 'Nguyễn Hoàng Huy',
      address: '428 Lạc Long Quân, Tây Hồ, Hà Nội',
      phone: '0363 169 231',
      channel: 'Storefront Web',
      time: formatViDateTime(isoOffset(0, 10, 24)),
      createdAt: isoOffset(0, 10, 24),
      items: [
        { id: 'oi-1', productId: 'p1', quantity: 2, unitPrice: 15000 },
        { id: 'oi-2', productId: 'p2', quantity: 1, unitPrice: 18000 },
        { id: 'oi-3', productId: 'p6', quantity: 1, unitPrice: 24000 },
      ],
      statusHistory: [
        { id: 'sh-1', status: 'pending', staffId: null, staffName: 'Hệ thống', createdAt: isoOffset(0, 10, 24) },
      ],
    },
    {
      id: 'DM-2412-0011',
      status: 'completed',
      total: 108000,
      recipient: 'Trần Thu Hà',
      address: '12 Kim Mã, Ba Đình, Hà Nội',
      phone: '0912 448 390',
      channel: 'POS Quầy',
      time: formatViDateTime(isoOffset(0, 9, 12)),
      createdAt: isoOffset(0, 9, 12),
      items: [
        { id: 'oi-4', productId: 'p3', quantity: 2, unitPrice: 45000 },
        { id: 'oi-5', productId: 'p2', quantity: 1, unitPrice: 18000 },
      ],
      statusHistory: [
        { id: 'sh-2', status: 'pending', staffId: null, staffName: 'Hệ thống', createdAt: isoOffset(0, 9, 12) },
        { id: 'sh-3', status: 'completed', staffId: 'staff_super_admin', staffName: 'Cường (Admin)', createdAt: isoOffset(0, 9, 25) },
      ],
    },
    {
      id: 'DM-2412-0010',
      status: 'shipping',
      total: 69000,
      recipient: 'Lê Minh Tuấn',
      address: '89 Cầu Giấy, Hà Nội',
      phone: '0988 214 667',
      channel: 'Group Order',
      time: formatViDateTime(isoOffset(1, 15, 40)),
      createdAt: isoOffset(1, 15, 40),
      items: [
        { id: 'oi-6', productId: 'p3', quantity: 1, unitPrice: 45000 },
        { id: 'oi-7', productId: 'p6', quantity: 1, unitPrice: 24000 },
      ],
      statusHistory: [
        { id: 'sh-4', status: 'pending', staffId: null, staffName: 'Hệ thống', createdAt: isoOffset(1, 15, 40) },
        { id: 'sh-5', status: 'shipping', staffId: 'staff_sales', staffName: 'Thảo Vy', createdAt: isoOffset(1, 16, 0) },
      ],
    },
    {
      id: 'DM-2412-0009',
      status: 'completed',
      total: 97000,
      recipient: 'Phạm Khánh Linh',
      address: '27 Thượng Thanh, Long Biên, Hà Nội',
      phone: '0973 881 205',
      channel: 'Storefront Web',
      time: formatViDateTime(isoOffset(1, 11, 5)),
      createdAt: isoOffset(1, 11, 5),
      items: [
        { id: 'oi-8', productId: 'p8', quantity: 1, unitPrice: 49000 },
        { id: 'oi-9', productId: 'p6', quantity: 2, unitPrice: 24000 },
      ],
      statusHistory: [
        { id: 'sh-6', status: 'completed', staffId: 'staff_super_admin', staffName: 'Cường (Admin)', createdAt: isoOffset(1, 11, 30) },
      ],
    },
    {
      id: 'DM-2412-0008',
      status: 'confirmed',
      total: 54000,
      recipient: 'Vũ Đức Mạnh',
      address: '54 Nguyễn Trãi, Thanh Xuân, Hà Nội',
      phone: '0904 331 998',
      channel: 'POS Quầy',
      time: formatViDateTime(isoOffset(2, 14, 18)),
      createdAt: isoOffset(2, 14, 18),
      items: [
        { id: 'oi-10', productId: 'p2', quantity: 3, unitPrice: 18000 },
      ],
      statusHistory: [
        { id: 'sh-7', status: 'confirmed', staffId: 'staff_store_mgr', staffName: 'Minh Anh', createdAt: isoOffset(2, 14, 22) },
      ],
    },
    {
      id: 'DM-2412-0007',
      status: 'completed',
      total: 120000,
      recipient: 'Đỗ Ngọc Diệp',
      address: '108 Trần Duy Hưng, Cầu Giấy, Hà Nội',
      phone: '0936 774 512',
      channel: 'Storefront Web',
      time: formatViDateTime(isoOffset(3, 17, 10)),
      createdAt: isoOffset(3, 17, 10),
      items: [
        { id: 'oi-11', productId: 'p3', quantity: 2, unitPrice: 45000 },
        { id: 'oi-12', productId: 'p1', quantity: 2, unitPrice: 15000 },
      ],
      statusHistory: [
        { id: 'sh-8', status: 'completed', staffId: 'staff_super_admin', staffName: 'Cường (Admin)', createdAt: isoOffset(3, 17, 45) },
      ],
    },
    {
      id: 'DM-2412-0006',
      status: 'completed',
      total: 78000,
      recipient: 'Nguyễn Hoàng Huy',
      address: '428 Lạc Long Quân, Tây Hồ, Hà Nội',
      phone: '0363 169 231',
      channel: 'Storefront Web',
      time: formatViDateTime(isoOffset(4, 13, 30)),
      createdAt: isoOffset(4, 13, 30),
      items: [
        { id: 'oi-13', productId: 'p1', quantity: 2, unitPrice: 15000 },
        { id: 'oi-14', productId: 'p6', quantity: 2, unitPrice: 24000 },
      ],
      statusHistory: [
        { id: 'sh-9', status: 'completed', staffId: 'staff_sales', staffName: 'Thảo Vy', createdAt: isoOffset(4, 14, 0) },
      ],
    },
    {
      id: 'DM-2412-0005',
      status: 'completed',
      total: 88000,
      recipient: 'Bùi Quang Khải',
      address: '19 Hàng Bài, Hoàn Kiếm, Hà Nội',
      phone: '0945 102 334',
      channel: 'POS Quầy',
      time: formatViDateTime(isoOffset(5, 16, 5)),
      createdAt: isoOffset(5, 16, 5),
      items: [
        { id: 'oi-15', productId: 'p8', quantity: 1, unitPrice: 49000 },
        { id: 'oi-16', productId: 'p5', quantity: 3, unitPrice: 8000 },
        { id: 'oi-17', productId: 'p1', quantity: 1, unitPrice: 15000 },
      ],
      statusHistory: [
        { id: 'sh-10', status: 'completed', staffId: 'staff_super_admin', staffName: 'Cường (Admin)', createdAt: isoOffset(5, 16, 20) },
      ],
    },
    {
      id: 'DM-2412-0004',
      status: 'cancelled',
      total: 33000,
      recipient: 'Trần Thu Hà',
      address: '12 Kim Mã, Ba Đình, Hà Nội',
      phone: '0912 448 390',
      channel: 'Storefront Web',
      time: formatViDateTime(isoOffset(6, 10, 50)),
      createdAt: isoOffset(6, 10, 50),
      items: [
        { id: 'oi-18', productId: 'p1', quantity: 1, unitPrice: 15000 },
        { id: 'oi-19', productId: 'p2', quantity: 1, unitPrice: 18000 },
      ],
      statusHistory: [
        { id: 'sh-11', status: 'cancelled', staffId: 'staff_super_admin', staffName: 'Cường (Admin)', createdAt: isoOffset(6, 11, 0) },
      ],
    },
  ];

  const customers: MockCustomer[] = [
    { id: 'cust-01', name: 'Nguyễn Hoàng Huy', email: 'huy.dopmart@gmail.com', phone: '0363 169 231', _count: { orders: 12 } },
    { id: 'cust-02', name: 'Trần Thu Hà', email: 'thuha.tran@gmail.com', phone: '0912 448 390', _count: { orders: 7 } },
    { id: 'cust-03', name: 'Lê Minh Tuấn', email: 'tuan.le@company.vn', phone: '0988 214 667', _count: { orders: 5 } },
    { id: 'cust-04', name: 'Phạm Khánh Linh', email: 'linh.pham@gmail.com', phone: '0973 881 205', _count: { orders: 10 } },
    { id: 'cust-05', name: 'Vũ Đức Mạnh', email: 'manh.vu@gmail.com', phone: '0904 331 998', _count: { orders: 2 } },
    { id: 'cust-06', name: 'Đỗ Ngọc Diệp', email: 'diep.do@gmail.com', phone: '0936 774 512', _count: { orders: 4 } },
  ];

  const movements: MockMovement[] = [
    { id: 'mv-1', productId: 'p3', delta: 45, reason: 'Nhập hàng đầu kỳ', staffId: 'staff_warehouse', createdAt: isoOffset(3, 8, 30) },
    { id: 'mv-2', productId: 'p1', delta: -12, reason: 'Xuất bán POS & Online', staffId: 'staff_sales', createdAt: isoOffset(1, 17, 0) },
    { id: 'mv-3', productId: 'p4', delta: -20, reason: 'Xuất bán giao nhanh', staffId: 'staff_sales', createdAt: isoOffset(0, 8, 45) },
  ];

  const receipts: MockReceipt[] = [
    {
      id: 'rcpt-1',
      reference: 'PN-2026-001',
      supplierName: 'Nhà phân phối Coca-Cola & PepsiCo Hà Nội',
      notes: 'Nhập bổ sung đồ uống cuối tuần',
      status: 'CONFIRMED',
      createdAt: isoOffset(3, 8, 15),
      confirmedAt: isoOffset(3, 8, 30),
      items: [
        { productId: 'p1', quantity: 24, unitCost: 10500 },
        { productId: 'p2', quantity: 20, unitCost: 12500 },
      ],
    },
    {
      id: 'rcpt-2',
      reference: 'PN-2026-002',
      supplierName: 'Công ty TNHH La Vie Việt Nam',
      notes: 'Chờ kiểm đếm lô nước khoáng 500ml',
      status: 'DRAFT',
      createdAt: isoOffset(0, 9, 45),
      confirmedAt: null,
      items: [
        { productId: 'p4', quantity: 48, unitCost: 4800 },
        { productId: 'p5', quantity: 30, unitCost: 5800 },
      ],
    },
  ];

  const banners: MockBanner[] = [
    {
      id: 'banner-hero-1',
      title: 'Combo Giải Lao Văn Phòng - Tiết Kiệm 20%',
      image: '/assets/products/deals/office.webp',
      href: '/deals',
      sortOrder: 1,
      active: true,
    },
    {
      id: 'banner-hero-2',
      title: 'Nước Giải Khát & Snack Siêu Tốc 15 Phút',
      image: '/assets/products/deals/energy.webp',
      href: '/category/drinks',
      sortOrder: 2,
      active: true,
    },
  ];

  return { categories, products, combos, promotions, orders, customers, movements, receipts, banners, staff };
}

let memoryDb: MockDb | null = null;

function readDb(): MockDb {
  if (typeof localStorage === 'undefined') {
    if (!memoryDb) memoryDb = createInitialDb();
    return memoryDb;
  }
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as MockDb;
      // Upgrade persisted browser mock records created before voucher quotas existed.
      parsed.promotions = (parsed.promotions ?? []).map((promotion) => ({
        ...promotion,
        quantityLimit: Number.isSafeInteger(promotion.quantityLimit) && promotion.quantityLimit >= 0
          ? promotion.quantityLimit
          : 0,
      }));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
      return parsed;
    } catch {
      // fall through to seed
    }
  }
  const seeded = createInitialDb();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
  return seeded;
}

function writeDb(db: MockDb): void {
  if (typeof localStorage === 'undefined') {
    memoryDb = db;
    return;
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

function withinDailyHours(hours: string | null | undefined, now: Date): boolean {
  if (!hours?.trim()) return true;
  const match = /^([01]\d|2[0-3]):[0-5]\d\s*[-–—]\s*([01]\d|2[0-3]):[0-5]\d$/.test(hours.trim());
  if (!match) return false;
  const [start, end] = hours.trim().split(/\s*[-–—]\s*/).map((t) => {
    const [h, m] = t.split(':').map(Number);
    return h * 60 + m;
  });
  const local = new Date(now.getTime() + 7 * 3600000);
  const minute = local.getUTCHours() * 60 + local.getUTCMinutes();
  return start <= end ? minute >= start && minute <= end : minute >= start || minute <= end;
}

function resolveCombo(db: MockDb, combo: MockCombo) {
  const now = new Date();
  const itemsResolved = combo.items.map((item) => {
    const product = db.products.find((p) => p.id === item.productId);
    const retailPrice = product?.price ?? 0;
    const lineGross = retailPrice * item.qty;
    const stock = product?.inventory.quantity ?? 0;
    const maxBundlesBySku = item.qty > 0 ? Math.floor(stock / item.qty) : 0;
    const discountPct = item.discountPct;
    return {
      productId: item.productId,
      sku: item.productId,
      name: product?.name ?? item.productId,
      unit: product?.unit ?? 'Cái',
      qty: item.qty,
      retailPrice,
      costPrice: product?.costKnown ? product.costPrice : null,
      costKnown: Boolean(product?.costKnown),
      lineGross,
      lineCost: product?.costKnown ? product.costPrice * item.qty : null,
      discountPct,
      lineDiscount: discountPct === null || discountPct === undefined ? 0 : Math.round((lineGross * discountPct) / 100),
      lineNet: discountPct === null || discountPct === undefined ? lineGross : lineGross - Math.round((lineGross * discountPct) / 100),
      maxBundlesBySku,
      imagePath: product?.imagePath ?? null,
    };
  });

  const totalRetail = itemsResolved.reduce((s, x) => s + x.lineGross, 0);
  const totalDiscount = Math.max(0, totalRetail - combo.comboPrice);
  const savePct = totalRetail > 0 ? Math.round((totalDiscount / totalRetail) * 100) : 0;

  const startDateObj = combo.startDate ? new Date(combo.startDate) : null;
  const endDateObj = combo.endDate ? new Date(combo.endDate) : null;
  const scheduleOk =
    withinDailyHours(combo.dailyHours, now) &&
    (!startDateObj || startDateObj <= now) &&
    (!endDateObj || endDateObj >= now);

  const itemsValid =
    combo.items.length >= 2 &&
    combo.items.every((i) => {
      const p = db.products.find((prod) => prod.id === i.productId);
      return Boolean(p && p.active && p.category !== 'combo' && i.qty > 0);
    });

  let availabilityReason: 'paused' | 'scheduled' | 'invalid' | 'limit' | 'stock' | 'available' = 'available';
  if (!combo.isActive || combo.status !== 'active') availabilityReason = 'paused';
  else if (!scheduleOk) availabilityReason = 'scheduled';
  else if (!itemsValid) availabilityReason = 'invalid';
  else if (combo.quantityLimit > 0 && combo.quantitySold >= combo.quantityLimit) availabilityReason = 'limit';
  else if (itemsResolved.some((i) => i.maxBundlesBySku < 1)) availabilityReason = 'stock';

  const visible = availabilityReason !== 'paused' && availabilityReason !== 'scheduled' && availabilityReason !== 'invalid';
  const availableSets = visible
    ? Math.max(
        0,
        Math.min(
          99,
          combo.quantityLimit > 0 ? combo.quantityLimit - combo.quantitySold : 99,
          ...itemsResolved.map((i) => i.maxBundlesBySku),
        ),
      )
    : 0;

  return {
    ...combo,
    itemsResolved,
    totalRetail,
    totalDiscount,
    savePct,
    availableSets,
    availabilityReason,
    quantityRemaining: combo.quantityLimit > 0 ? Math.max(0, combo.quantityLimit - combo.quantitySold) : availableSets,
  };
}

function getStaffFromToken(db: MockDb, token: string): MockStaff | null {
  if (!token.startsWith(SESSION_TOKEN_PREFIX)) return null;
  const staffId = token.slice(SESSION_TOKEN_PREFIX.length);
  return db.staff.find((s) => s.id === staffId && s.active) ?? null;
}

export async function mockLogin(email: string, password: string) {
  const db = readDb();
  const normalized = email.trim().toLowerCase();
  const user = db.staff.find((s) => s.email.toLowerCase() === normalized && s.active);
  if (!user || user.password !== password) {
    throw Error('Yêu cầu thất bại (401)');
  }
  const token = SESSION_TOKEN_PREFIX + user.id;
  return { accessToken: token, refreshToken: token };
}

export async function mockSession(token: string) {
  const db = readDb();
  const user = getStaffFromToken(db, token);
  if (!user) throw Error('Yêu cầu thất bại (401)');
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

export async function mockRefresh(refreshToken: string) {
  const db = readDb();
  const user = getStaffFromToken(db, refreshToken);
  if (!user) throw Error('Yêu cầu thất bại (401)');
  const token = SESSION_TOKEN_PREFIX + user.id;
  return { accessToken: token, refreshToken: token };
}

export async function mockAdminRequest<T>(
  path: string,
  method = 'GET',
  body?: unknown,
  token = '',
): Promise<T> {
  const db = readDb();
  const actor = getStaffFromToken(db, token);
  if (!actor) throw Error('Phiên đăng nhập hết hạn');

  const url = new URL(path, 'http://mock.local');
  const pathname = url.pathname;

  // Products
  if (pathname === '/products' && method === 'GET') {
    const sorted = [...db.products].sort((a, b) => a.id.localeCompare(b.id));
    return sorted as unknown as T;
  }
  if (pathname === '/products' && method === 'POST') {
    const b = (body ?? {}) as any;
    let id = typeof b.id === 'string' && b.id.trim() ? b.id.trim() : '';
    if (!id) {
      let max = 0;
      for (const p of db.products) {
        const m = /^SKU-ID(\d+)$/.exec(p.id);
        if (m) max = Math.max(max, Number(m[1]));
      }
      id = 'SKU-ID' + String(max + 1).padStart(2, '0');
    }
    if (db.products.some((p) => p.id === id)) throw Error('Mã SKU đã tồn tại');
    const initialStock = Number.isInteger(b.initialStock) ? Math.max(0, b.initialStock) : 0;
    const costPrice = Number.isInteger(b.costPrice) ? Math.max(0, b.costPrice) : 0;
    const product: MockProduct = {
      id,
      name: String(b.name || '').trim(),
      category: String(b.category || 'drinks'),
      price: Number(b.price) || 0,
      oldPrice: b.oldPrice ?? null,
      costPrice,
      costKnown: costPrice > 0,
      target: Number(b.target) > 0 ? Number(b.target) : 10,
      active: b.active !== false,
      isNew: Boolean(b.isNew),
      isFeatured: Boolean(b.isFeatured),
      unit: String(b.unit ?? ''),
      brand: String(b.brand ?? ''),
      origin: String(b.origin ?? ''),
      shelfLife: String(b.shelfLife ?? ''),
      calories: String(b.calories ?? ''),
      sugar: String(b.sugar ?? ''),
      sodium: String(b.sodium ?? ''),
      protein: String(b.protein ?? ''),
      badge: String(b.badge ?? ''),
      desc: String(b.desc ?? ''),
      imagePath: b.imagePath ?? null,
      inventory: { quantity: initialStock },
    };
    db.products.push(product);
    if (initialStock > 0) {
      db.movements.unshift({
        id: 'mv-' + Date.now(),
        productId: id,
        delta: initialStock,
        reason: 'Tồn kho ban đầu khi tạo sản phẩm',
        staffId: actor.id,
        createdAt: new Date().toISOString(),
      });
    }
    writeDb(db);
    return product as unknown as T;
  }
  if (pathname.startsWith('/products/') && method === 'PATCH') {
    const id = decodeURIComponent(pathname.slice('/products/'.length));
    const idx = db.products.findIndex((p) => p.id === id);
    if (idx < 0) throw Error('Không tìm thấy sản phẩm (404)');
    const b = (body ?? {}) as any;
    const existing = db.products[idx];
    db.products[idx] = {
      ...existing,
      name: b.name !== undefined ? String(b.name).trim() : existing.name,
      category: b.category !== undefined ? String(b.category) : existing.category,
      price: b.price !== undefined ? Number(b.price) : existing.price,
      oldPrice: b.oldPrice !== undefined ? b.oldPrice : existing.oldPrice,
      target: b.target !== undefined ? Number(b.target) : existing.target,
      active: b.active !== undefined ? Boolean(b.active) : existing.active,
      isNew: b.isNew !== undefined ? Boolean(b.isNew) : existing.isNew,
      isFeatured: b.isFeatured !== undefined ? Boolean(b.isFeatured) : existing.isFeatured,
      unit: b.unit !== undefined ? String(b.unit) : existing.unit,
      brand: b.brand !== undefined ? String(b.brand) : existing.brand,
      origin: b.origin !== undefined ? String(b.origin) : existing.origin,
      shelfLife: b.shelfLife !== undefined ? String(b.shelfLife) : existing.shelfLife,
      calories: b.calories !== undefined ? String(b.calories) : existing.calories,
      sugar: b.sugar !== undefined ? String(b.sugar) : existing.sugar,
      sodium: b.sodium !== undefined ? String(b.sodium) : existing.sodium,
      protein: b.protein !== undefined ? String(b.protein) : existing.protein,
      badge: b.badge !== undefined ? String(b.badge) : existing.badge,
      desc: b.desc !== undefined ? String(b.desc) : existing.desc,
      imagePath: b.imagePath !== undefined ? b.imagePath : existing.imagePath,
    };
    writeDb(db);
    return db.products[idx] as unknown as T;
  }
  if (pathname.startsWith('/products/') && method === 'DELETE') {
    const id = decodeURIComponent(pathname.slice('/products/'.length));
    const prod = db.products.find((p) => p.id === id);
    if (!prod) throw Error('Không tìm thấy sản phẩm (404)');
    prod.active = false;
    writeDb(db);
    return { ok: true } as unknown as T;
  }

  // Categories
  if (pathname === '/categories' && method === 'GET') {
    const sorted = [...db.categories].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
    return sorted as unknown as T;
  }
  if (pathname === '/categories' && method === 'POST') {
    const b = (body ?? {}) as any;
    const id = String(b.id || '').trim();
    const name = String(b.name || '').trim();
    if (!id || !name) throw Error('Thiếu mã hoặc tên danh mục');
    if (db.categories.some((c) => c.id === id)) throw Error('Mã danh mục đã tồn tại');
    const cat: MockCategory = {
      id,
      name,
      icon: String(b.icon ?? ''),
      sortOrder: Number.isInteger(b.sortOrder) ? b.sortOrder : db.categories.length + 1,
    };
    db.categories.push(cat);
    writeDb(db);
    return cat as unknown as T;
  }
  if (pathname.startsWith('/categories/') && method === 'PATCH') {
    const id = decodeURIComponent(pathname.slice('/categories/'.length));
    const cat = db.categories.find((c) => c.id === id);
    if (!cat) throw Error('Danh mục không tồn tại (404)');
    const b = (body ?? {}) as any;
    if (b.name !== undefined) cat.name = String(b.name).trim();
    if (b.icon !== undefined) cat.icon = String(b.icon);
    if (b.sortOrder !== undefined) cat.sortOrder = Number(b.sortOrder);
    writeDb(db);
    return cat as unknown as T;
  }
  if (pathname.startsWith('/categories/') && method === 'DELETE') {
    const id = decodeURIComponent(pathname.slice('/categories/'.length));
    if (db.products.some((p) => p.category === id)) {
      throw Error('Danh mục đang sử dụng cho sản phẩm');
    }
    const idx = db.categories.findIndex((c) => c.id === id);
    if (idx < 0) throw Error('Danh mục không tồn tại (404)');
    db.categories.splice(idx, 1);
    writeDb(db);
    return { ok: true } as unknown as T;
  }

  // Combos
  if (pathname === '/combos' && method === 'GET') {
    return db.combos
      .filter((c) => c.isActive)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((c) => resolveCombo(db, c)) as unknown as T;
  }
  if (pathname === '/combos' && method === 'POST') {
    const b = (body ?? {}) as any;
    let max = 0;
    for (const c of db.combos) {
      const m = /^COMBO-ID(\d+)$/.exec(c.code);
      if (m) max = Math.max(max, Number(m[1]));
    }
    const code = 'COMBO-ID' + String(max + 1).padStart(2, '0');
    const combo: MockCombo = {
      id: 'combo-' + Date.now(),
      code,
      name: String(b.name || '').trim(),
      desc: String(b.desc ?? ''),
      status: b.status === 'paused' ? 'paused' : 'active',
      comboPrice: Number(b.comboPrice) || 0,
      discountPct: Number(b.discountPct) || 0,
      quantityLimit: Number(b.quantityLimit) || 0,
      quantitySold: 0,
      startDate: b.startDate || null,
      endDate: b.endDate || null,
      dailyHours: b.dailyHours || null,
      isActive: true,
      createdAt: new Date().toISOString(),
      items: Array.isArray(b.items)
        ? b.items.map((i: any) => ({
            productId: String(i.productId),
            qty: Number(i.qty) || 1,
            discountPct: i.discountPct ?? null,
          }))
        : [],
    };
    db.combos.unshift(combo);
    writeDb(db);
    return resolveCombo(db, combo) as unknown as T;
  }
  if (pathname.startsWith('/combos/') && method === 'PUT') {
    const id = decodeURIComponent(pathname.slice('/combos/'.length));
    const idx = db.combos.findIndex((c) => c.id === id);
    if (idx < 0) throw Error('Combo not found (404)');
    const b = (body ?? {}) as any;
    const cur = db.combos[idx];
    db.combos[idx] = {
      ...cur,
      name: b.name !== undefined ? String(b.name).trim() : cur.name,
      desc: b.desc !== undefined ? String(b.desc) : cur.desc,
      status: b.status !== undefined ? b.status : cur.status,
      comboPrice: b.comboPrice !== undefined ? Number(b.comboPrice) : cur.comboPrice,
      discountPct: b.discountPct !== undefined ? Number(b.discountPct) : cur.discountPct,
      quantityLimit: b.quantityLimit !== undefined ? Number(b.quantityLimit) : cur.quantityLimit,
      startDate: b.startDate !== undefined ? b.startDate || null : cur.startDate,
      endDate: b.endDate !== undefined ? b.endDate || null : cur.endDate,
      dailyHours: b.dailyHours !== undefined ? b.dailyHours || null : cur.dailyHours,
      isActive: b.isActive !== undefined ? Boolean(b.isActive) : cur.isActive,
      items: Array.isArray(b.items)
        ? b.items.map((i: any) => ({
            productId: String(i.productId),
            qty: Number(i.qty) || 1,
            discountPct: i.discountPct ?? null,
          }))
        : cur.items,
    };
    writeDb(db);
    return resolveCombo(db, db.combos[idx]) as unknown as T;
  }
  if (pathname.startsWith('/combos/') && method === 'DELETE') {
    const id = decodeURIComponent(pathname.slice('/combos/'.length));
    const combo = db.combos.find((c) => c.id === id);
    if (!combo) throw Error('Combo not found (404)');
    combo.isActive = false;
    writeDb(db);
    return { success: true } as unknown as T;
  }

  // Promotions
  if (pathname === '/promotions' && method === 'GET') {
    return [...db.promotions] as unknown as T;
  }
  if (pathname.startsWith('/promotions/') && method === 'PUT') {
    const code = decodeURIComponent(pathname.slice('/promotions/'.length)).trim().toUpperCase();
    const b = (body ?? {}) as PromotionUpsert;
    const idx = db.promotions.findIndex((p) => p.code.toUpperCase() === code);
    const updated: Promotion = {
      id: idx >= 0 ? db.promotions[idx].id : 'promo-' + code.toLowerCase(),
      code,
      kind: b.kind,
      value: Number(b.value),
      minimum: Number(b.minimum),
      quantityLimit: Number(b.quantityLimit ?? (idx >= 0 ? db.promotions[idx].quantityLimit : 0)),
      active: Boolean(b.active),
      startsAt: b.startsAt ?? null,
      endsAt: b.endsAt ?? null,
    };
    if (idx >= 0) db.promotions[idx] = updated;
    else db.promotions.unshift(updated);
    writeDb(db);
    return updated as unknown as T;
  }

  // Orders
  if (pathname === '/orders' && method === 'GET') {
    const sorted = [...db.orders].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
    return sorted as unknown as T;
  }
  if (pathname.startsWith('/orders/') && method === 'PATCH') {
    const id = decodeURIComponent(pathname.slice('/orders/'.length));
    const order = db.orders.find((o) => o.id === id);
    if (!order) throw Error('Không tìm thấy đơn hàng (404)');
    const b = (body ?? {}) as { status?: string };
    const nextStatus = b.status;
    if (!nextStatus) throw Error('Thiếu trạng thái mới');
    const prevStatus = order.status;
    order.status = nextStatus;
    const nowIso = new Date().toISOString();
    order.statusHistory.push({
      id: 'sh-' + Date.now(),
      status: nextStatus,
      staffId: actor.id,
      staffName: actor.name,
      createdAt: nowIso,
    });
    if (nextStatus === 'cancelled' && prevStatus !== 'cancelled') {
      for (const item of order.items) {
        const prod = db.products.find((p) => p.id === item.productId);
        if (prod) prod.inventory.quantity += item.quantity;
        db.movements.unshift({
          id: 'mv-' + Date.now() + '-' + item.productId,
          productId: item.productId,
          delta: item.quantity,
          reason: `Hoàn tồn kho do hủy đơn ${order.id}`,
          staffId: actor.id,
          createdAt: nowIso,
        });
      }
    }
    writeDb(db);
    return order as unknown as T;
  }

  // Customers
  if (pathname === '/customers' && method === 'GET') {
    return [...db.customers] as unknown as T;
  }
  if (pathname === '/customers' && method === 'POST') {
    const b = (body ?? {}) as any;
    const cust: MockCustomer = {
      id: 'cust-' + String(db.customers.length + 1).padStart(2, '0'),
      name: String(b.name || 'Khách mới'),
      email: String(b.email || `khach${Date.now()}@dopmart.local`),
      phone: b.phone ? String(b.phone) : null,
      _count: { orders: 0 },
    };
    db.customers.unshift(cust);
    writeDb(db);
    return cust as unknown as T;
  }
  if (pathname.startsWith('/customers/') && method === 'PATCH') {
    const id = decodeURIComponent(pathname.slice('/customers/'.length));
    const cust = db.customers.find((c) => c.id === id);
    if (!cust) throw Error('Không tìm thấy khách hàng (404)');
    const b = (body ?? {}) as any;
    if (b.name !== undefined) cust.name = String(b.name);
    if (b.phone !== undefined) cust.phone = b.phone ? String(b.phone) : null;
    if (b._count?.orders !== undefined) cust._count.orders = Number(b._count.orders);
    writeDb(db);
    return cust as unknown as T;
  }

  // Dashboard
  if (pathname === '/dashboard' && method === 'GET') {
    const from = new Date(url.searchParams.get('from') || isoOffset(0, 0, 0)).getTime();
    const to = new Date(url.searchParams.get('to') || isoOffset(-1, 0, 0)).getTime();
    const chartFrom = new Date(url.searchParams.get('chartFrom') || isoOffset(6, 0, 0)).getTime();
    const chartTo = new Date(url.searchParams.get('chartTo') || isoOffset(-1, 0, 0)).getTime();

    const periodOrders = db.orders.filter((o) => {
      const t = new Date(o.createdAt).getTime();
      return t >= from && t < to;
    });
    const completed = periodOrders.filter((o) => o.status === 'completed');
    const completedOrderRevenue = completed.reduce((sum, o) => sum + o.total, 0);

    let completedOrderCogs = 0;
    let completedOrderCostComplete = true;
    let lineGrossMargin = 0;
    for (const o of completed) {
      for (const line of o.items) {
        const prod = db.products.find((p) => p.id === line.productId);
        if (!prod || !prod.costKnown) {
          completedOrderCostComplete = false;
        } else {
          completedOrderCogs += prod.costPrice * line.quantity;
          lineGrossMargin += (line.unitPrice - prod.costPrice) * line.quantity;
        }
      }
    }

    const dailyCompletedOrders = db.orders
      .filter((o) => {
        const t = new Date(o.createdAt).getTime();
        return o.status === 'completed' && t >= chartFrom && t < chartTo;
      })
      .map((o) => ({ createdAt: o.createdAt, total: o.total }));

    return {
      products: db.products.filter((p) => p.active).length,
      customers: db.customers.length,
      orders: periodOrders.length,
      completedOrders: completed.length,
      completedOrderRevenue,
      completedOrderCogs,
      completedOrderCostComplete,
      completedOrderGrossProfitBeforeVoucher: completedOrderCostComplete ? lineGrossMargin : null,
      dailyCompletedOrders,
    } as unknown as T;
  }

  // Inventory movements & receipts
  if (pathname === '/inventory/movements' && method === 'GET') {
    return db.movements.slice(0, 100) as unknown as T;
  }
  if (pathname.startsWith('/inventory/') && pathname.endsWith('/movements') && method === 'POST') {
    const id = decodeURIComponent(pathname.slice('/inventory/'.length, -'/movements'.length));
    const b = (body ?? {}) as { delta?: number; reason?: string };
    const delta = Number(b.delta);
    const reason = String(b.reason || '').trim();
    const prod = db.products.find((p) => p.id === id);
    if (!prod || !Number.isInteger(delta) || delta === 0 || prod.inventory.quantity + delta < 0) {
      throw Error('Điều chỉnh tồn kho không hợp lệ');
    }
    prod.inventory.quantity += delta;
    if (delta > 0) prod.costKnown = false;
    const mv: MockMovement = {
      id: 'mv-' + Date.now(),
      productId: id,
      delta,
      reason: reason || 'Điều chỉnh tồn kho',
      staffId: actor.id,
      createdAt: new Date().toISOString(),
    };
    db.movements.unshift(mv);
    writeDb(db);
    return mv as unknown as T;
  }
  if (pathname === '/inventory/receipts' && method === 'GET') {
    const enriched = [...db.receipts]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 100)
      .map((r) => ({
        ...r,
        items: r.items.map((l) => {
          const prod = db.products.find((p) => p.id === l.productId);
          return {
            ...l,
            product: prod ? { name: prod.name, unit: prod.unit } : undefined,
          };
        }),
      }));
    return enriched as unknown as T;
  }
  if (pathname === '/inventory/receipts' && method === 'POST') {
    const b = (body ?? {}) as any;
    const receipt: MockReceipt = {
      id: 'rcpt-' + Date.now(),
      reference: String(b.reference || '').trim(),
      supplierName: String(b.supplierName || '').trim(),
      notes: String(b.notes ?? ''),
      status: 'DRAFT',
      createdAt: new Date().toISOString(),
      confirmedAt: null,
      items: Array.isArray(b.items)
        ? b.items.map((l: any) => ({
            productId: String(l.productId),
            quantity: Number(l.quantity) || 1,
            unitCost: Number(l.unitCost) || 0,
          }))
        : [],
    };
    db.receipts.unshift(receipt);
    writeDb(db);
    return receipt as unknown as T;
  }
  if (pathname.startsWith('/inventory/receipts/') && pathname.endsWith('/confirm') && method === 'POST') {
    const id = decodeURIComponent(pathname.slice('/inventory/receipts/'.length, -'/confirm'.length));
    const receipt = db.receipts.find((r) => r.id === id);
    if (!receipt) throw Error('Không tìm thấy phiếu nhập kho');
    if (receipt.status === 'CONFIRMED') throw Error('Phiếu đã được xác nhận');
    const nowIso = new Date().toISOString();
    for (const line of receipt.items) {
      const prod = db.products.find((p) => p.id === line.productId);
      if (prod) {
        const oldQty = prod.inventory.quantity;
        const newQty = oldQty + line.quantity;
        if (prod.costKnown && newQty > 0) {
          prod.costPrice = Math.round((oldQty * prod.costPrice + line.quantity * line.unitCost) / newQty);
        } else {
          prod.costPrice = line.unitCost;
        }
        prod.costKnown = true;
        prod.inventory.quantity = newQty;
        db.movements.unshift({
          id: 'mv-' + Date.now() + '-' + line.productId,
          productId: line.productId,
          delta: line.quantity,
          reason: `Nhập kho theo phiếu ${receipt.reference}`,
          staffId: actor.id,
          createdAt: nowIso,
        });
      }
    }
    receipt.status = 'CONFIRMED';
    receipt.confirmedAt = nowIso;
    writeDb(db);
    return receipt as unknown as T;
  }

  // Banners
  if (pathname === '/banners' && method === 'GET') {
    const sorted = [...db.banners].sort((a, b) => a.sortOrder - b.sortOrder);
    return sorted as unknown as T;
  }
  if (pathname.startsWith('/banners/') && method === 'PUT') {
    const id = decodeURIComponent(pathname.slice('/banners/'.length));
    const b = (body ?? {}) as any;
    const row: MockBanner = {
      id,
      title: String(b.title || '').trim(),
      image: String(b.image || '/assets/'),
      href: String(b.href ?? ''),
      sortOrder: Number(b.sortOrder) || 0,
      active: Boolean(b.active),
    };
    const idx = db.banners.findIndex((x) => x.id === id);
    if (idx >= 0) db.banners[idx] = row;
    else db.banners.push(row);
    writeDb(db);
    return row as unknown as T;
  }

  // Staff
  if (pathname === '/staff' && method === 'GET') {
    return db.staff.map(({ password: _pw, ...rest }) => rest) as unknown as T;
  }
  if (pathname === '/staff' && method === 'POST') {
    const b = (body ?? {}) as any;
    const email = String(b.email || '').trim().toLowerCase();
    if (!email || db.staff.some((s) => s.email.toLowerCase() === email)) {
      throw Error('Email nhân viên đã tồn tại hoặc không hợp lệ');
    }
    const created: MockStaff = {
      id: 'staff_' + Date.now(),
      email,
      name: String(b.name || '').trim(),
      role: String(b.role || 'SALES_STAFF'),
      active: true,
      password: String(b.password || 'DemoPass123!'),
    };
    db.staff.push(created);
    writeDb(db);
    const { password: _pw, ...safe } = created;
    return safe as unknown as T;
  }
  if (pathname.startsWith('/staff/') && method === 'PATCH') {
    const id = decodeURIComponent(pathname.slice('/staff/'.length));
    const row = db.staff.find((s) => s.id === id);
    if (!row) throw Error('Không tìm thấy nhân viên (404)');
    const b = (body ?? {}) as any;
    if (b.role !== undefined) row.role = String(b.role);
    if (b.active !== undefined) row.active = Boolean(b.active);
    writeDb(db);
    const { password: _pw, ...safe } = row;
    return safe as unknown as T;
  }

  throw Error(`Unsupported mock admin endpoint: ${method} ${pathname}`);
}
