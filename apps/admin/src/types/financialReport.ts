export type FinancialSummary = {
  completedOrders: number;
  completedOrderRevenue: number;
  completedOrderSubtotal: number;
  completedOrderMerchandiseDiscount: number;
  completedOrderNetMerchandiseRevenue: number;
  completedOrderShippingFee: number;
  completedOrderShippingDiscount: number;
  completedOrderShippingCollected: number;
  completedOrderCogs: number | null;
  completedOrderCostComplete: boolean;
  completedOrderGrossProfitBeforeVoucher: number | null;
  completedOrderNetProfit: number | null;
};

export type DashboardStats = FinancialSummary & {
  ordersCreatedInPeriod: number;
  dailyCompletedOrders: { createdAt: string; total: number; netMerchandiseRevenue: number }[];
};

export type RevenueOrder = {
  id: string;
  recognizedAt: string;
  usedCreatedAtFallback: boolean;
  promotionCode: string | null;
  subtotal: number;
  merchandiseDiscount: number;
  netMerchandiseRevenue: number;
  shippingCollected: number;
  total: number;
  cogs: number | null;
  grossProfit: number | null;
};

export type RevenuePage = {
  summary: FinancialSummary;
  rows: RevenueOrder[];
  total: number;
  page: number;
  pageSize: number;
};
