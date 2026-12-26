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
  completedOrderOriginalCogs?: number | null;
  completedOrderCostAdjustment?: number;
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
  originalCogs?: number | null;
  costAdjustment?: number;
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

export type SkuAmounts = {gross:string|null;discount:string|null;net:string|null;originalCost:string|null;adjustment:string;cost:string|null;profit:string|null};
export type SkuRow = SkuAmounts & { productId:string|null;productName:string;quantity:string|null;orderCount:number;lineCount:number;incompleteLines:number };
export type SkuReport = {page:number;pageSize:number;total:number;rows:SkuRow[];summary:SkuAmounts & {skuCount:number;orderCount:number;incompleteLines:number;unallocatedOrders:number;orderNet:string|null;revenueReconciled:boolean}};
export type SkuAdjustment = {id:string;receiptId:string;receiptReference:string;amount:string;previousCost:string;correctedCost:string;createdAt:string;reason:string|null;staffName:string|null};
export type SkuDetail = {page:number;pageSize:number;total:number;summary:SkuRow|null;rows:(SkuAmounts & {lineId:string;orderId:string;recognizedAt:string;quantity:string|null;sourceComboId:string|null;adjustments:SkuAdjustment[]})[]};
