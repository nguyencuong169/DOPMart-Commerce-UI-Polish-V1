export type TicketTone = 'neon' | 'amber' | 'coral' | 'sky';

export type OrderStatus = 'done' | 'go' | 'wait';

export type ProductStatusFilter = 'all' | 'urgent' | 'low' | 'out' | 'active';

export type ProductSortMode = 'urgent_first' | 'stock_asc' | 'price_desc' | 'name_asc';

export interface NavItemConfig {
  key: string;
  label: string;
  to: string;
  badge?: number | string;
  badgeTone?: 'amber' | 'coral' | 'neon';
}

export interface KpiMetricItem {
  id: string;
  code: string;
  tag: string;
  label: string;
  value: string;
  delta: string;
  deltaTone?: 'up' | 'warn' | 'coral' | 'sky';
  tone?: TicketTone;
  hint?: string;
  hero?: boolean;
}

export interface OrderRecord {
  id: string;
  code: string;
  customer: string;
  productsSummary: string;
  itemsCountLabel: string;
  productKey: string;
  totalAmount: number;
  totalFormatted: string;
  status: OrderStatus;
  statusLabel: string;
  createdAtText: string;
}

export interface ProductSkuItem {
  id: number;
  sku: string;
  name: string;
  category: string;
  price: number;
  unit: string;
  stock: number;
  target: number;
  selling: boolean;
  imagePath?: string | null;
}

export interface ProductStockMeta {
  stock: number;
  target: number;
  pct: number;
  isOut: boolean;
  isLow: boolean;
  suggestAdd: number;
}

export interface ToastMessageItem {
  id: number;
  text: string;
  tone?: TicketTone;
}

export interface Promotion {
  usedCount?: number;
  dailyAccountGroup?:string|null;
  id: string;
  code: string;
  kind: 'fixed' | 'percent' | 'shipping';
  value: number;
  minimum: number;
  quantityLimit: number;
  accountLimit?:number;
  active: boolean;
  startsAt: string | null;
  endsAt: string | null;
}

export interface PromotionUpsert {
  kind: 'fixed' | 'percent' | 'shipping';
  value: number;
  minimum: number;
  quantityLimit: number;
  accountLimit?:number;
  active: boolean;
  startsAt: string | null;
  endsAt: string | null;
}

export type PartnerStoreTone = 'orange' | 'navy' | 'green' | 'purple' | 'community';
export type PartnerStoreStatus = 'ACTIVE' | 'PAUSED' | 'ARCHIVED' | 'PENDING';
export type PartnerStoreAvailability = 'open' | 'paused' | 'outside_hours' | 'archived' | 'pending';

export interface PartnerStoreAdmin {
  selfManaged?: boolean;
  operationsContact?: string | null;
  id: string;
  name: string;
  tagline: string;
  description: string;
  ownerName: string;
  contactInfo: string;
  themeTone: PartnerStoreTone;
  status: PartnerStoreStatus;
  dailyHours: string | null;
  sortOrder: number;
  availability: PartnerStoreAvailability;
  isOpenNow: boolean;
  createdAt: string;
  updatedAt: string;
  totalProducts: number;
  activeProducts: number;
  lowStockProducts: number;
  outOfStockProducts: number;
}

export interface PartnerStoreUpsert {
  id?: string;
  name: string;
  tagline: string;
  description: string;
  ownerName: string;
  contactInfo: string;
  themeTone: PartnerStoreTone;
  status: PartnerStoreStatus;
  dailyHours: string | null;
  sortOrder: number;
  expectedStatus?: PartnerStoreStatus;
}
