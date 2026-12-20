export type FinancialSummary = {
  completedOrders: number;
  completedOrderRevenue: number;
  completedOrderSubtotal: number;
  completedOrderMerchandiseDiscount: number;
  completedOrderNetMerchandiseRevenue: number | null;
  completedOrderShippingFee: number;
  completedOrderShippingDiscount: number;
  completedOrderShippingCollected: number | null;
  completedOrderUnclassifiedDiscount: number;
  completedOrderUnreconciledCount: number;
  completedOrderCogs: number | null;
  completedOrderCostComplete: boolean;
  completedOrderGrossProfitBeforeVoucher: number | null;
  completedOrderNetProfit: number | null;
};

export type DashboardStats = FinancialSummary & {
  ordersCreatedInPeriod: number;
  dailyCompletedOrders: { createdAt: string; total: number; netMerchandiseRevenue: number | null }[];
};

export type RevenueOrder = {
  id: string;
  recognizedAt: string;
  usedCreatedAtFallback: boolean;
  promotionCode: string | null;
  subtotal: number;
  merchandiseDiscount: number;
  netMerchandiseRevenue: number | null;
  shippingCollected: number | null;
  unclassifiedDiscount: number;
  needsReconciliation: boolean;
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

export type RevenueWorkbookData = Omit<RevenuePage, 'rows'> & {
  rows: (RevenueOrder & { shippingFee: number; shippingDiscount: number })[];
};
