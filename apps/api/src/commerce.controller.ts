import { reviewedCustomerEdit } from "./reviewed-customer-edit";
import { groupCheckoutInProgress, tryGroupCheckoutLock } from "./group-checkout-lock";
import { applyCartClaim, readCartClaim } from './cart-claim';
import { applyCartRebuy, readRebuyRequest } from './cart-rebuy';
import { availableWalletCount, partnerVoucherCatalog, partnerVoucherCards, partnerWalletInclude } from './partner-voucher-catalog';
import { guestExpiryMinutes } from './guest-expiry-policy';
import { releaseReservedInventory, restoreOrderComboQuota } from './order-stock-release';
import { customerRebuySummary } from './customer-rebuy-summary';
import { customerOrderPage, customerOrderFilter, customerOrderIds, customerOrderCounts } from './customer-order-page';
import { guestPendingPolicy, guestPendingAllowed } from './guest-pending-policy';
import { isGuestCustomer, isGuestEmail, guestIdentity, guestKey, guestLines, guestDelivery, guestReceipt, guestRecoveryProof, validGuestRecoveryProof, GUEST_CUSTOMER_PREFIX, GUEST_PICKUP_ADDRESS } from './guest-checkout';
import { createGroupMemberSnapshot, groupAllocationFor, compatibilityGroupItems, type PlannedGroupSelection } from './group-member-allocation';
import { hasPrepaidVoucherConflict, prepaidOrderAmounts } from './prepaid-domain';
import { debitPrepaid, preparePrepaid, prepaidReviewRequired, refundPrepaid } from './prepaid-settlement';
import { sellerVoucherUsesWhere } from './seller-voucher-usage';
import { dopOrderScope } from './dop-order-scope';
import { advanceSellerOrder, refreshParentOrder } from './seller-fulfillment';
import { combinedSellerStatus, buildSellerBuckets, sellerKeyOf, type SellerIdentity } from './seller-checkout-domain';
import { effectivePromotionUsage, publicVoucherCard, voucherUsage, dailyVoucherConfigurationValid, dailyVoucherGroupsUsed, accountVoucherBlocked, ownVoucherUsage, voucherAvailability, type DailyVoucherPolicy } from './voucher-catalog';
import { lineIdentity, resolveSaleUnit, type SellableProduct } from './sale-unit';
import { merge, of, interval, map, takeUntil, timer, concatMap, takeWhile, finalize } from "rxjs";
import { SseConnectionLimiter } from "./rate-limit";
import {
  Controller,
  Sse,
  Header,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  Req,
  Headers,
  UseGuards,
  BadRequestException,
  ConflictException,
  UnauthorizedException,
  ForbiddenException,
  NotFoundException,
  HttpException,
  HttpStatus,
} from "@nestjs/common";
import { PrismaService } from "./prisma.service";
import { DOP_APP_ORDER_SOURCE, adminGroupPacking, adminOrderIncludes, loadAdminOrderWorklist, type AdminOrderRecord } from "./admin-order-worklist";
import { customerInbox, customerInboxHistory, notifyOrderPlaced, notifyOrderStatus, readCustomerNotifications, readStaffNotifications, staffInbox } from "./notifications";
import { notificationPreferences, saveNotificationPreferences } from "./announcements";
import { orderItemImage } from "./order-item-image";
import { Prisma } from "@prisma/client";
import { AuthService, StaffGuard, RequireRoles } from "./auth";
import { NotificationEvents, adminDashboardScopes, publishDashboardChanges, invalidateGroup, publishCustomerCommerce } from "./notification-events";
import { digest, randomToken, hashPasswordAsync, verifyPasswordAsync, PasswordWorkBusy } from "./security";
import {
  quote,
  bestVoucherRecommendation,
  dopVoucherEligibleSubtotal,
  checkoutReviewToken,
  NoBenefitVoucherError,
  VoucherMinimumError,
  promotionQuotaAvailable,
  transition,
  sanitizePublicProduct,
  sanitizeCustomerOrder,
  groupIsOpen,
  groupCanEditOwnItems,
  groupCanCheckout,
  groupCanCancel,
  groupCanLeave,
  groupAfterLeave,
} from "./commerce-domain";
import {
  comboOrderLines,
  comboComponentUnit,
  comboProduct,
  comboIsVisible,
  comboAvailable,
  managedComboId,
  cartProductIdFromSelectionKey,
} from "./combo-domain";
import { assertReviewedCombo, ensureComboReference, findCombosByIds } from "./combo-offers";
import { assertReviewedSale } from "./reviewed-sale-offer";
import { assertReviewedCartCapacity } from "./reviewed-cart-capacity";
import { partnerStoreIsOpen, publicPartnerStoreSummary, type PartnerStoreStateLike } from "./partner-store";
function selection(b: any) {
  if (b?.productIds === undefined) return {};
  if (
    !Array.isArray(b.productIds) ||
    !b.productIds.length ||
    b.productIds.length > 100 ||
    b.productIds.some(
      (x: unknown) => typeof x !== "string" || !x || x.length > 200,
    )
  )
    throw new BadRequestException("Invalid product selection");
  const extracted = (b.productIds as string[]).map(cartProductIdFromSelectionKey);
  return { productId: { in: [...new Set<string>(extracted)] } };
}
/** Stable codes let every storefront explain why an order could not go through. */
const stockShort = () => new ConflictException({ code: "INSUFFICIENT_STOCK", message: "Có món đã hết hoặc không đủ hàng. Kiểm tra lại đơn trước khi xác nhận." });
const productUnavailable = () => new ConflictException({ code: "PRODUCT_UNAVAILABLE", message: "Có món đã ngừng bán. Kiểm tra lại đơn trước khi xác nhận." });
const storeClosed = () => new ConflictException({ code: "STORE_CLOSED", message: "Gian hàng liên kết hiện đang tạm nghỉ hoặc ngoài giờ mở bán." });
const sales = ["SUPER_ADMIN", "STORE_MANAGER", "SALES_STAFF"];
const managers = ["SUPER_ADMIN", "STORE_MANAGER", "PRODUCT_MANAGER"];
function str(v: unknown, max = 254) {
  if (typeof v !== "string" || !v.trim() || v.length > max)
    throw new BadRequestException("Invalid text");
  return v.trim();
}
// Same phone policy as the signed-in storefront forms. Guest pickup is a separate endpoint.
function assertDeliveryPhone(phone: string) {
  if (!/^\+?[0-9\s.-]{8,16}$/.test(phone) || phone.replace(/\D/g, '').length < 8)
    throw new BadRequestException({code:"INVALID_DELIVERY_PHONE",field:"phone",message:"Nhập số điện thoại người nhận hợp lệ."});
}
// Saved address clients (including V43) accept formatted landline numbers.
// Keep checkout/profile policy unchanged and validate digits rather than display width.
function validAddressPhone(phone: string) {
  const digits = phone.replace(/\D/g, '').length;
  return /^\+?[0-9()\s.-]{8,30}$/.test(phone) && digits >= 8 && digits <= 16;
}
function assertAddressPhone(phone: string) {
  if (!validAddressPhone(phone))
    throw new BadRequestException({code:"INVALID_DELIVERY_PHONE",field:"phone",message:"Nhập số điện thoại người nhận hợp lệ."});
}
function int(v: unknown, min = 0, max = 100000000) {
  if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max)
    throw new BadRequestException("Invalid number");
  return v;
}
type CheckoutPromotion = NonNullable<Parameters<typeof quote>[1]> & {code:string; quantityLimit:number; dailyAccountGroup?:string|null; accountLimit?:number};
const voucherCurrency = new Intl.NumberFormat("vi-VN");
function voucherError(code: string, message: string, exhausted = false, sellerStoreId?:string): never {
  const detail = { code, message, ...(sellerStoreId?{sellerStoreId}:{}) };
  if (exhausted) throw new ConflictException(detail);
  throw new BadRequestException(detail);
}
function assertVoucherActive(p: Pick<CheckoutPromotion, "active"|"startsAt"|"endsAt">, now = new Date()) {
  if (!p.active) voucherError("VOUCHER_PAUSED", "Mã ưu đãi đang tạm dừng.");
  if (p.startsAt && p.startsAt > now) voucherError("VOUCHER_NOT_STARTED", "Mã ưu đãi chưa đến thời gian sử dụng.");
  if (p.endsAt && p.endsAt <= now) voucherError("VOUCHER_EXPIRED", "Mã ưu đãi đã hết hạn.");
}
async function recommendMerchandiseVoucher(db: Prisma.TransactionClient, subtotal: number, customerId:string, now=new Date(), automatic=false) {
  const rows = await db.promotion.findMany({
    where: { active: true, minimum: { lte: subtotal }, kind: { in: ["fixed", "percent"] }, AND: [
      { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
      { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
    ] },
  });
  const usedGroups=await dailyVoucherGroupsUsed(db,customerId,rows,now);
  const own=await ownVoucherUsage(db,customerId,rows.map(p=>p.code));
  const eligible=rows.filter(p=>dailyVoucherConfigurationValid(p)&&(!p.dailyAccountGroup||!usedGroups.has(p.dailyAccountGroup))&&
    !accountVoucherBlocked(p,own.get(p.code)??0)&&(!automatic||(!p.dailyAccountGroup&&!p.accountLimit)));
  const used = await voucherUsage(db, eligible);
  const recommendation = bestVoucherRecommendation(subtotal, eligible.map(p => ({...p, used: used.get(p.code) ?? 0})), now);
  const promotion=rows.find(p=>p.code===recommendation?.code)??null;
  return { recommendation:recommendation&&{...recommendation,requiresConfirmation:!!promotion&&(!!promotion.dailyAccountGroup||promotion.accountLimit>0)}, promotion };
}
async function checkoutTotals(db: Pick<Prisma.TransactionClient, "order">,subtotal:number,eligibleSubtotal:number,promotion:CheckoutPromotion|null,customerId:string,now:Date) {
  if (promotion) {
    assertVoucherActive(promotion,now);
    if(!dailyVoucherConfigurationValid(promotion)) voucherError("VOUCHER_CAMPAIGN_CONFIGURATION","Mã khai trương chưa có lịch và giới hạn hợp lệ.");
    if(!promotion.dailyAccountGroup&&promotion.accountLimit && accountVoucherBlocked(promotion,await db.order.count({where:{customerId,promotionCode:promotion.code,...effectivePromotionUsage}})))
      voucherError("VOUCHER_ACCOUNT_LIMIT","Bạn đã dùng hết lượt của mã ưu đãi này.",true);
    if(promotion.dailyAccountGroup&&(await dailyVoucherGroupsUsed(db,customerId,[promotion],now)).has(promotion.dailyAccountGroup))
      voucherError("VOUCHER_DAILY_LIMIT","Bạn đã dùng một mã khai trương hôm nay. Mỗi tài khoản được dùng một mã/ngày (giờ Việt Nam).",true);
  }
  let totals: ReturnType<typeof quote>;
  // Compute the voucher against eligible full-price goods, but keep total merchandise
  // and fulfillment amounts for the entire DOP portion of the order.
  try {
    totals = quote(promotion ? eligibleSubtotal : subtotal,promotion,now);
    totals.subtotal = subtotal;
    totals.total = subtotal + totals.shippingFee - totals.discount;
  }
  catch (error) {
    if(error instanceof VoucherMinimumError) {
      // Do not suggest a minimum for a code that has already used up its quota.
      await ensurePromotionQuota(db,promotion);
      throw new BadRequestException({
        code:"VOUCHER_MINIMUM_NOT_MET",
        minimumSubtotal:error.minimum,
        eligibleSubtotal:error.subtotal,
        shortfall:error.shortfall,
        message:`Mã yêu cầu món lẻ nguyên giá từ ${voucherCurrency.format(error.minimum)}đ. Còn thiếu ${voucherCurrency.format(error.shortfall)}đ hợp lệ.`,
      });
    }
    if(error instanceof NoBenefitVoucherError) {
      throw new BadRequestException({
        code: "VOUCHER_NO_BENEFIT",
        message: promotion?.kind==="shipping" ? "Đơn giao nội bộ đã miễn phí, không cần dùng mã vận chuyển." : "Voucher chỉ áp dụng món lẻ nguyên giá của DOP Mart, không áp dụng combo hoặc món đang giảm.",
      });
    }
    throw new BadRequestException("Invalid voucher or total");
  }
  await ensurePromotionQuota(db,promotion);
  return totals;
}
function assertCheckoutReview(body:any,total:number,reviewToken:string) {
  if(!Number.isSafeInteger(body.expectedTotal) || body.expectedTotal!==total ||
      (body.reviewToken!==undefined && body.reviewToken!==reviewToken))
    throw new ConflictException({code:"CHECKOUT_REVIEW_REQUIRED",message:"Giỏ hàng hoặc ưu đãi đã thay đổi. Kiểm tra lại tổng tiền trước khi xác nhận."});
}
async function ensurePromotionQuota(
  db: Pick<Prisma.TransactionClient, "order">,
  promotion: { code: string; quantityLimit: number } | null,
) {
  if (!promotion || promotion.quantityLimit === 0) return;
  const usedCount = await db.order.count({
    where: { promotionCode: promotion.code, ...effectivePromotionUsage },
  });
  if (!promotionQuotaAvailable(promotion.quantityLimit, usedCount))
    voucherError("VOUCHER_EXHAUSTED", "Mã ưu đãi đã hết lượt sử dụng.", true);
}
type SellerPlan = { lines: Omit<Prisma.OrderItemCreateManyInput, 'orderId' | 'sellerOrderId'>[]; subtotal: number };
const sellerOrderSelect = {
  id: true, partnerStoreId: true, sellerName: true, subtotal: true, shippingFee: true,
  discount: true, total: true, voucherCode: true, status: true, completedAt: true, createdAt: true,
} as const;
const customerCheckoutInclude = { items: true, combos: true, sellerOrders: { select: sellerOrderSelect, orderBy: { sellerKey: 'asc' } } } satisfies Prisma.OrderInclude;
const groupHistoricalItems = {id:true,productId:true,unitId:true,quantity:true,unitPrice:true,unitName:true,unitMultiplier:true,productNameAtSale:true,sourceComboId:true,sellerOrderId:true} as const;
const groupHistoryMembers = {select:{id:true,customerId:true,customer:{select:{name:true}},items:{select:{id:true,productId:true,unitId:true,quantity:true,product:{select:{name:true,imagePath:true}}}}},orderBy:[{joinedAt:'asc'},{id:'asc'}]} satisfies Prisma.GroupOrder$membersArgs;


async function checkoutBySeller(db: Prisma.TransactionClient, plan: SellerPlan, body: any, customerId:string, autoVoucher = false) {
  const voucherAt=new Date();
  // This is a whole-order tender rule, including partner vouchers and automatic selection.
  // Existing idempotent order reads occur before reaching this calculation.
  if (hasPrepaidVoucherConflict(body)) {
    throw new BadRequestException({code: 'PREPAID_VOUCHER_EXCLUSIVE',
      message: 'Chỉ dùng thẻ trả trước hoặc voucher cho mỗi đơn hàng. Hãy bỏ một lựa chọn.'});
  }
  const products = await db.product.findMany({
    where: { id: { in: [...new Set(plan.lines.map(line => line.productId))] } },
    select: { id: true, partnerStoreId:true, oldPrice:true, units:{select:{id:true,oldPrice:true}}, partnerStore: { select: { id: true, name: true, ownerCustomerId: true } } },
  });
  const storeByItem = new Map<string,SellerIdentity|null>(products.map(p => [p.id, p.partnerStore]));
  let buckets: ReturnType<typeof buildSellerBuckets>;
  try { buckets = buildSellerBuckets(plan.lines,storeByItem); }
  catch { throw new ConflictException('Combo DOP không bán kèm sản phẩm của gian hàng tự vận hành.'); }
  const dopSubtotal = buckets.find(b => !b.partnerStoreId)?.subtotal ?? 0;
  const productsById=new Map(products.map(p=>[p.id,p]));
  const voucherEligibleSubtotal = dopVoucherEligibleSubtotal(plan.lines,productsById);
  const promotion = body?.code
    ? await db.promotion.findUnique({ where: { code: str(body.code, 80).trim().toUpperCase() } })
    : autoVoucher && voucherEligibleSubtotal > 0 ? (await recommendMerchandiseVoucher(db, voucherEligibleSubtotal,customerId,voucherAt,true)).promotion : null;
  if (body?.code && !promotion) voucherError("VOUCHER_NOT_FOUND", "Không tìm thấy voucher DOP Mart.");
  const rawCodes = body?.sellerVoucherCodes;
  if (rawCodes !== undefined && (!rawCodes || typeof rawCodes !== 'object' || Array.isArray(rawCodes) || Object.keys(rawCodes).length > 30))
    throw new BadRequestException('Danh sách voucher gian hàng không hợp lệ.');
  const codes = new Map<string,string>(Object.entries(rawCodes ?? {}).map(([id, value]) => [id, str(value, 80).toUpperCase()]));
  for (const id of codes.keys()) {
    if (!buckets.some(b => b.partnerStoreId === id && b.managedBySeller)) voucherError("VOUCHER_SCOPE", "Voucher không thuộc gian hàng trong phần đang thanh toán.",false,id);
  }
  if (promotion && !dopSubtotal) voucherError("VOUCHER_SCOPE", "Voucher DOP Mart chỉ áp dụng cho món DOP Mart.");
  const dopTotals = await checkoutTotals(db,dopSubtotal,voucherEligibleSubtotal,promotion,customerId,voucherAt);
  const specs = [];
  const eligibleBySeller=new Map<string,number>();
  for (const bucket of buckets) {
    let values = bucket.partnerStoreId ? quote(bucket.subtotal, null) : dopTotals;
    const eligible=bucket.partnerStoreId?dopVoucherEligibleSubtotal(plan.lines,productsById,bucket.partnerStoreId):voucherEligibleSubtotal;
    eligibleBySeller.set(bucket.sellerKey,eligible);
    const code = bucket.partnerStoreId ? codes.get(bucket.partnerStoreId) ?? null : promotion?.code ?? null;
    if (bucket.partnerStoreId && code) {
      const partnerVoucher = await db.partnerVoucher.findUnique({
        where: { partnerStoreId_code: { partnerStoreId: bucket.partnerStoreId, code } },
      });
      const reject=(code:string,message:string,conflict=false):never=>voucherError(code,message,conflict,bucket.partnerStoreId!);
      if(!partnerVoucher)throw reject('VOUCHER_NOT_FOUND','Không tìm thấy voucher của '+bucket.sellerName+'.');
      if(!partnerVoucher.active)reject('VOUCHER_PAUSED','Voucher của '+bucket.sellerName+' đang tạm dừng.');
      if(partnerVoucher.startsAt&&partnerVoucher.startsAt>voucherAt)reject('VOUCHER_NOT_STARTED','Voucher của '+bucket.sellerName+' chưa đến thời gian sử dụng.');
      if(partnerVoucher.endsAt&&partnerVoucher.endsAt<=voucherAt)reject('VOUCHER_EXPIRED','Voucher của '+bucket.sellerName+' đã hết hạn.');
      if(partnerVoucher.accountLimit && await db.sellerOrder.count({where:{...sellerVoucherUsesWhere(bucket.partnerStoreId),voucherCode:code,order:{customerId}}})>=partnerVoucher.accountLimit)
        reject('VOUCHER_ACCOUNT_LIMIT','Bạn đã dùng hết lượt voucher của '+bucket.sellerName+'.',true);
      if (partnerVoucher.quantityLimit && await db.sellerOrder.count({
        where: { ...sellerVoucherUsesWhere(bucket.partnerStoreId), voucherCode: code },
      }) >= partnerVoucher.quantityLimit) reject('VOUCHER_EXHAUSTED', 'Voucher của ' + bucket.sellerName + ' đã hết lượt.', true);
      try { values = quote(eligible, partnerVoucher,voucherAt); values.subtotal=bucket.subtotal; values.total=bucket.subtotal+values.shippingFee-values.discount; }
      catch (error) {
        if (error instanceof VoucherMinimumError) throw new BadRequestException({
          code: "VOUCHER_MINIMUM_NOT_MET",
          sellerStoreId:bucket.partnerStoreId,
          minimumSubtotal: error.minimum, eligibleSubtotal: error.subtotal, shortfall: error.shortfall,
          message: 'Voucher của ' + bucket.sellerName + ' yêu cầu mua từ ' + voucherCurrency.format(error.minimum) + 'đ; còn thiếu ' + voucherCurrency.format(error.shortfall) + 'đ món lẻ nguyên giá tại quầy này.',
        });
        reject("VOUCHER_NO_BENEFIT", 'Voucher của ' + bucket.sellerName + ' không giảm tiền cho đơn này.');
      }
    }
    specs.push({ ...bucket, shippingFee: values.shippingFee, discount: values.discount, total: values.total, voucherCode: code });
  }
  const totals = quote(plan.subtotal, null);
  const discount = specs.reduce((sum,p) => sum+p.discount,0);
  totals.discount = discount; totals.merchandiseDiscount = discount; totals.total -= discount;
  // Keep compatibility for ordinary DOP checkouts. Seller allocation/order status is new only for baskets with partner goods.
  const split = specs.some(b => b.partnerStoreId !== null);
  const publicGroups = split ? specs.map(({ sellerKey: _key, managedBySeller: _managed, ...part }) => ({...part,voucherEligible:!part.partnerStoreId||_managed,voucherEligibleSubtotal:eligibleBySeller.get(_key)??0})) : [];
  const baseReviewCode = split ? JSON.stringify(specs.map(p => [p.sellerKey,p.sellerName,p.managedBySeller,p.voucherCode,p.subtotal,p.discount,p.voucherCode?eligibleBySeller.get(p.sellerKey):null])) : promotion?.code ?? null;
  const reviewCode = promotion ? JSON.stringify([baseReviewCode,voucherEligibleSubtotal]) : baseReviewCode;
  return { totals, promotion, voucherAt, specs: split ? specs : [], publicGroups, reviewCode, dopSubtotal, voucherEligibleSubtotal, storeByItem,
    prepaidEligible: Math.max(0,dopSubtotal-dopTotals.merchandiseDiscount), prepaidFullPriceEligible:voucherEligibleSubtotal, dopDiscount:dopTotals.discount };
}

type SellerCheckout = Awaited<ReturnType<typeof checkoutBySeller>>;
function personalReviewToken(customerId:string, plan: Parameters<typeof checkoutReviewToken>[1], seller:SellerCheckout,
  credit?:{applied:number;eligible:number;remaining:number}){
  const scope = credit
    ? JSON.stringify(['prepaid',seller.reviewCode,credit.eligible,credit.applied,credit.remaining])
    : seller.reviewCode;
  return checkoutReviewToken(customerId,plan,scope,seller.totals);
}
function showPersonalOrder<T extends Parameters<typeof prepaidOrderAmounts>[0] & Parameters<typeof sanitizeCustomerOrder>[0]>(order:T){
  return {...sanitizeCustomerOrder(order),...prepaidOrderAmounts(order)};
}
function prepaidPreference(body:{usePrepaid?:unknown}|null|undefined){
  const use=body?.usePrepaid;
  if(use!==undefined&&typeof use!=='boolean')throw new BadRequestException('Lựa chọn dùng thẻ không hợp lệ.');
  return use;
}

async function createCustomerOrder(tx:Prisma.TransactionClient, data:Prisma.OrderUncheckedCreateInput, plan:SellerPlan, seller:Awaited<ReturnType<typeof checkoutBySeller>>) {
  if (!seller.specs.length) return tx.order.create({
    data:{...data,items:{create:plan.lines}}, include: customerCheckoutInclude,
  });
  const order = await tx.order.create({
    data:{...data,sellerOrders:{create:seller.specs}}, include:{sellerOrders:true},
  });
  const partIds = new Map(order.sellerOrders.map(part => [part.sellerKey,part.id]));
  await tx.orderItem.createMany({
    data:plan.lines.map(line => ({
      ...line, orderId:order.id, sellerOrderId:partIds.get(sellerKeyOf(seller.storeByItem.get(line.productId),line))!,
    })),
  });
  return tx.order.findUniqueOrThrow({where:{id:order.id},include:customerCheckoutInclude});
}

async function reserveInventory(tx: Prisma.TransactionClient, deductions: Map<string, number>) {
  for (const [productId, quantity] of deductions) {
    const current = await tx.inventory.findUnique({ where: { productId } });
    if (!current || current.quantity - current.reservedQuantity < quantity)
      throw stockShort();
    const changed = await tx.inventory.updateMany({
      where: { productId, quantity: current.quantity, reservedQuantity: current.reservedQuantity },
      data: { reservedQuantity: { increment: quantity } },
    });
    if (changed.count !== 1) throw new ConflictException("Inventory changed; retry");
  }
}
async function deliverReservedInventory(tx: Prisma.TransactionClient, items: { productId: string; quantity: number; unitMultiplier?: number | null }[], orderId: string, staffId: string) {
  const quantities = new Map<string, number>();
  for (const item of items) {
    const baseQty = item.quantity * (item.unitMultiplier ?? 1);
    quantities.set(item.productId, (quantities.get(item.productId) ?? 0) + baseQty);
  }
  for (const [productId, quantity] of quantities) {
    const current = await tx.inventory.findUnique({ where: { productId } });
    if (!current || current.quantity < quantity || current.reservedQuantity < quantity)
      throw new ConflictException("Cannot deliver unreserved stock");
    const changed = await tx.inventory.updateMany({
      where: { productId, quantity: current.quantity, reservedQuantity: current.reservedQuantity },
      data: { quantity: { decrement: quantity }, reservedQuantity: { decrement: quantity } },
    });
    if (changed.count !== 1) throw new ConflictException("Inventory changed; retry");
    await tx.stockMovement.create({
      data: { productId, delta: -quantity, reason: "ORDER_DELIVERED:" + orderId, staffId },
    });
  }
}
@Controller("customer")
export class CustomerController {
  constructor(private db: PrismaService) {}
  @Post("register") async register(@Body() b: any) {
    const email = str(b?.email).toLowerCase(),
      password = str(b?.password, 128);
    if (isGuestEmail(email) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 12)
      throw new BadRequestException("Invalid email or password");
    const name = str(b?.name, 200);
    try {
      const c = await this.db.customer.create({
        data: { email, name, passwordHash: await hashPasswordAsync(password) },
      });
      return { id: c.id };
    } catch (error) {
      if (error instanceof PasswordWorkBusy) throw new HttpException({code:"RATE_LIMITED",message:"Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút."},HttpStatus.TOO_MANY_REQUESTS);
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("Customer already exists");
      }
      throw error;
    }
  }
  @Post("login") async login(@Body() b: any) {
    const email = str(b?.email).toLowerCase(), password = str(b?.password, 128);
    const c = await this.db.customer.findUnique({where:{email}});
    let valid = false;
    try { valid = await verifyPasswordAsync(password,c?.passwordHash); }
    catch (error) { if (error instanceof PasswordWorkBusy) throw new HttpException({code:"RATE_LIMITED",message:"Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút."},HttpStatus.TOO_MANY_REQUESTS); throw error; }
    if (!c?.passwordHash || isGuestCustomer(c.id) || !valid) throw new UnauthorizedException();
    const token = randomToken();
    await this.db.customerSession.create({
      data: {
        hash: digest(token),
        customerId: c.id,
        expiresAt: new Date(Date.now() + 86400000),
      },
    });
    return { token };
  }
}
@Controller("commerce")
export class CommerceController {
  constructor(private db: PrismaService, private notificationEvents: NotificationEvents) {}
  private async customer(h?: string) {
    if (!h?.startsWith("Bearer ")) throw new UnauthorizedException();
    const s = await this.db.customerSession.findUnique({
      where: { hash: digest(h.slice(7)) },
    });
    if (!s || isGuestCustomer(s.customerId) || s.expiresAt <= new Date()) throw new UnauthorizedException();
    return s.customerId;
  }
  @Get("notification-preferences") async preferences(@Headers("authorization") h?: string) {
    return notificationPreferences(this.db, await this.customer(h));
  }
  @Patch("notification-preferences") async savePreferences(@Headers("authorization") h: string, @Body() body: unknown) {
    return saveNotificationPreferences(this.db, await this.customer(h), body);
  }
  @Get("notifications") async notifications(@Headers("authorization") h?: string) {
    return customerInbox(this.db, await this.customer(h));
  }
  @Get("notifications/history") async notificationHistory(
    @Headers("authorization") h: string | undefined, @Query("kind") kind?: string, @Query("before") before?: string,
  ) {
    return customerInboxHistory(this.db, await this.customer(h), kind, before);
  }
  @Sse("notifications/events")
  @Header("X-Accel-Buffering", "no")
  async notificationStream(@Headers("authorization") h?: string) {
    const id = await this.customer(h);
    return this.notificationEvents.stream({ type: "customer", id }, async () => await this.customer(h) === id);
  }
  @Patch("notifications/:id/read") async readNotification(@Headers("authorization") h: string, @Param("id") id: string) {
    return readCustomerNotifications(this.db, await this.customer(h), str(id, 200));
  }
  @Post("notifications/read-all") async readAllNotifications(@Headers("authorization") h?: string) {
    return readCustomerNotifications(this.db, await this.customer(h));
  }
  @Post("logout") async logout(@Headers("authorization") h?: string) {
    await this.customer(h);
    await this.db.customerSession.deleteMany({
      where: { hash: digest(h!.slice(7)) },
    });
    return { ok: true };
  }
  @Get("profile") async profile(@Headers("authorization") h?: string) {
    return this.db.customer.findUniqueOrThrow({
      where: { id: await this.customer(h) },
      select: { id: true, name: true, email: true, phone: true },
    });
  }
  @Patch("profile") async updateProfile(
    @Headers("authorization") h: string,
    @Body() b: any,
  ) {
    const id = await this.customer(h);
    const phone = b?.phone === null ? null : str(b?.phone, 30);
    if (phone !== null) assertDeliveryPhone(phone);
    const name=str(b?.name,200), desired={name,phone};
    const select={id:true,name:true,email:true,phone:true} as const;
    // Older clients keep the full-form contract. V1 supplies the baseline of
    // what was reviewed; only changed fields participate in the atomic CAS.
    if(b?.expected===undefined)return this.db.customer.update({where:{id},data:desired,select});
    const {expected,changed}=reviewedCustomerEdit(b.expected,desired,{name:200,phone:30},["phone"]);
    const data:Prisma.CustomerUpdateManyMutationInput={}, AND:Prisma.CustomerWhereInput[]=[];
    if(changed.includes("name")){data.name=name;AND.push({OR:[{name:expected.name},{name}]});}
    if(changed.includes("phone")){
      data.phone=phone;
      AND.push({OR:[{phone:expected.phone},{phone},...(expected.phone===null?[{phone:""}]:[])]});
    }
    return this.db.$transaction(async tx=>{
      if(changed.length){
        const written=await tx.customer.updateMany({where:{id,AND},data});
        if(!written.count)throw new ConflictException({code:"PROFILE_CHANGED",message:"Thông tin vừa thay đổi trên thiết bị khác. Kiểm tra lại trước khi lưu."});
      }
      return tx.customer.findUniqueOrThrow({where:{id},select});
    });
  }
  private addressCreationId(customerId: string, raw: unknown) {
    const key = str(raw, 100);
    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(key)) {
      throw new BadRequestException("Invalid address creation key");
    }
    return "addr-" + digest(JSON.stringify([customerId, key.toLowerCase()]));
  }
  @Get("addresses") async addresses(@Headers("authorization") h: string, @Query("creationKey") key?: string) {
    const customerId = await this.customer(h);
    return this.db.customerAddress.findMany({
      where: { customerId, ...(key === undefined ? {} : { id: this.addressCreationId(customerId, key) }) },
      orderBy: { id: "asc" },
    });
  }
  @Post("addresses") async addAddress(
    @Headers("authorization") h: string,
    @Body() b: any,
  ) {
    const customerId = await this.customer(h);
    const data = {
      customerId,
      recipient: str(b?.recipient, 200),
      phone: str(b?.phone, 30),
      address: str(b?.address, 500),
    };
    if (b?.key === undefined) {
      assertAddressPhone(data.phone);
      return this.db.customerAddress.create({ data });
    }
    // A committed create whose response was lost can be queried or retried without adding a duplicate.
    const id = this.addressCreationId(customerId, b.key);
    if (validAddressPhone(data.phone)) {
      await this.db.customerAddress.createMany({ data: { id, ...data }, skipDuplicates: true });
    }
    // A retry of an old, already committed address is still safe; never insert an invalid number.
    const row = await this.db.customerAddress.findUnique({ where: { id } });
    if (!row) {
      assertAddressPhone(data.phone);
      throw new NotFoundException();
    }
    if (row.customerId !== customerId || row.recipient !== data.recipient || row.phone !== data.phone || row.address !== data.address) {
      throw new ConflictException("Address creation key already used");
    }
    return row;
  }
  @Patch("addresses/:id") async editAddress(
    @Headers("authorization") h: string,
    @Param("id") id: string,
    @Body() b: any,
  ) {
    const customerId=await this.customer(h);
    const desired={recipient:str(b?.recipient,200),phone:str(b?.phone,30),address:str(b?.address,500)};
    if(b?.expected===undefined){
      // Legacy clients may edit an unrelated field on an existing address.
      // An invalid phone can only be retained if it already belongs to this exact row.
      const invalidPhone=!validAddressPhone(desired.phone);
      const r=await this.db.customerAddress.updateMany({where:{id,customerId,...(invalidPhone?{phone:desired.phone}:{})},data:desired});
      if(!r.count){
        if(invalidPhone&&await this.db.customerAddress.findFirst({where:{id,customerId},select:{id:true}}))assertAddressPhone(desired.phone);
        throw new NotFoundException();
      }
      return {ok:true};
    }
    const {expected,changed}=reviewedCustomerEdit(b.expected,desired,{recipient:200,phone:30,address:500});
    if(changed.includes('phone')) assertAddressPhone(desired.phone);
    const data:Prisma.CustomerAddressUpdateManyMutationInput={},AND:Prisma.CustomerAddressWhereInput[]=[];
    for(const key of changed){
      data[key]=desired[key];
      AND.push({OR:[{[key]:expected[key]},{[key]:desired[key]}]});
    }
    return this.db.$transaction(async tx=>{
      if(changed.length){
        const written=await tx.customerAddress.updateMany({where:{id,customerId,AND},data});
        if(!written.count){
          if(!await tx.customerAddress.findFirst({where:{id,customerId},select:{id:true}}))throw new NotFoundException();
          throw new ConflictException({code:"ADDRESS_CHANGED",message:"Địa chỉ vừa thay đổi trên thiết bị khác. Kiểm tra lại trước khi lưu."});
        }
      }
      const row=await tx.customerAddress.findFirst({where:{id,customerId}});
      if(!row)throw new NotFoundException();
      return {ok:true,...row};
    });
  }
  @Delete("addresses/:id") async deleteAddress(
    @Headers("authorization") h: string,
    @Param("id") id: string,
    @Body() b?: any,
  ) {
    const customerId=await this.customer(h);
    if(b?.expected===undefined){
      await this.db.customerAddress.deleteMany({where:{id,customerId}});
      return {ok:true};
    }
    const {expected}=reviewedCustomerEdit(b.expected,{recipient:"",phone:"",address:""},{recipient:200,phone:30,address:500});
    return this.db.$transaction(async tx=>{
      const removed=await tx.customerAddress.deleteMany({where:{id,customerId,...expected}});
      if(!removed.count&&await tx.customerAddress.findFirst({where:{id,customerId},select:{id:true}}))
        throw new ConflictException({code:"ADDRESS_CHANGED",message:"Địa chỉ vừa thay đổi. Kiểm tra lại trước khi xóa."});
      return {ok:true};
    });
  }
  @Get("wishlist") async wishlist(@Headers("authorization") h: string) {
    const rows = await this.db.wishlistItem.findMany({
      where: { customerId: await this.customer(h) },
      include: { product: true },
    });
    const comboIds = rows.map(row => managedComboId(row.productId)).filter((id): id is string => id !== null);
    const combosById = await findCombosByIds(this.db, comboIds);
    return rows
      .map((row) => {
        const id = managedComboId(row.productId);
        if (id === null) return row.product.active ? { ...row, product: sanitizePublicProduct(row.product) } : null;
        const c = combosById.get(id);
        return c && comboIsVisible(c)
          ? { ...row, product: comboProduct(c) }
          : null;
      })
      .filter((row) => row !== null);
  }
  @Put("wishlist/:id") async favorite(
    @Headers("authorization") h: string,
    @Param("id") productId: string,
  ) {
    const customerId = await this.customer(h);
    if (
      !(await ensureComboReference(this.db, productId)) &&
      !(await this.db.product.findFirst({
        where: { id: productId, active: true, category: { not: "combo" } },
      }))
    )
      throw new NotFoundException();
    return this.db.$transaction(async tx=>{
      const created=await tx.wishlistItem.createMany({data:{customerId,productId},skipDuplicates:true});
      if(created.count)await publishCustomerCommerce(tx,customerId,"wishlist");
      return {customerId,productId};
    });
  }
  @Delete("wishlist/:id") async unfavorite(
    @Headers("authorization") h: string,
    @Param("id") productId: string,
  ) {
    const customerId=await this.customer(h);
    await this.db.$transaction(async tx=>{
      const removed=await tx.wishlistItem.deleteMany({where:{customerId,productId}});
      if(removed.count)await publishCustomerCommerce(tx,customerId,"wishlist");
    });
    return {ok:true};
  }
  @Get("voucher-catalog") async voucherCatalog(@Headers("authorization") h?: string) {
    const customerId = h ? await this.customer(h) : null;
    const now = new Date();
    const [wallet, redemptions] = customerId ? await Promise.all([
      this.db.savedVoucher.findMany({where:{customerId},select:{promotionCode:true}}),
      this.db.order.groupBy({
        by:["promotionCode"],
        where:{customerId,promotionCode:{not:null},OR:[{promotionKind:null},{promotionKind:{not:"shipping"}}],...effectivePromotionUsage},
        _count:{_all:true},
      }),
    ]) : [[], []];
    const saved = new Set(wallet.map(r=>r.promotionCode));
    const own = new Map(redemptions.flatMap(r=>r.promotionCode ? [[r.promotionCode,r._count._all] as const] : []));
    const personalCodes = [...new Set([...saved,...own.keys()])];
    const promotions = await this.db.promotion.findMany({
      where:{kind:{not:"shipping"},OR:[
        {active:true,AND:[
          {OR:[{startsAt:null},{startsAt:{lte:now}}]},
          {OR:[{endsAt:null},{endsAt:{gt:now}}]},
        ]},
        ...(personalCodes.length?[{code:{in:personalCodes}}]:[]),
      ]},
      select:{code:true,kind:true,value:true,minimum:true,quantityLimit:true,active:true,startsAt:true,endsAt:true,dailyAccountGroup:true,accountLimit:true},
      orderBy:[{startsAt:{sort:"desc",nulls:"last"}},{code:"asc"}],
    });
    const currentUsage = await voucherUsage(this.db, promotions);
    const usedGroups=await dailyVoucherGroupsUsed(this.db,customerId,promotions,now);
    const live = promotions.map(p=>publicVoucherCard(p,currentUsage.get(p.code)??0,customerId?(own.get(p.code)??0):null,saved.has(p.code),now,!!p.dailyAccountGroup&&usedGroups.has(p.dailyAccountGroup)));
    const currentCodes = new Set(live.map(p=>p.code));
    const old = customerId ? [...own.keys()].filter(code=>!currentCodes.has(code)) : [];
    const historical = old.length ? await this.db.order.findMany({
      where:{customerId:customerId!,promotionCode:{in:old},OR:[{promotionKind:null},{promotionKind:{not:"shipping"}}],...effectivePromotionUsage},
      distinct:["promotionCode"],orderBy:[{createdAt:"desc"},{id:"desc"}],
      select:{promotionCode:true,promotionKind:true,promotionValue:true},
    }) : [];
    return {signedIn:!!customerId,offers:[...live,...historical.map(r=>({
      code:r.promotionCode!,kind:r.promotionKind,value:r.promotionValue,minimum:null,
      startsAt:null,endsAt:null,status:"archived",isNew:false,ownUses:own.get(r.promotionCode!)??0,saved:false,
    }))]};
  }
  @Get("saved-vouchers") async savedVouchers(@Headers("authorization") h: string) {
    return this.db.savedVoucher.findMany({
      where: { customerId: await this.customer(h) },
      select: { promotionCode: true },
      orderBy: [{ savedAt: "desc" }, { promotionCode: "asc" }],
    });
  }
  @Put("saved-vouchers/:code") async saveVoucher(
    @Headers("authorization") h: string,
    @Param("code") raw: string,
  ) {
    const customerId = await this.customer(h);
    const promotionCode = raw.trim().toUpperCase();
    if (!promotionCode || promotionCode.length > 50) throw new BadRequestException("Invalid voucher");
    // Serializable predicate read prevents two different saves exceeding the cap.
    for(let attempt=0;attempt<4;attempt++){
      try{return await this.db.$transaction(async tx=>{
        if(await tx.savedVoucher.findUnique({where:{customerId_promotionCode:{customerId,promotionCode}}}))return {ok:true};
        const now=new Date();
        const promotion=await tx.promotion.findUnique({where:{code:promotionCode}});
        if(!promotion||promotion.kind==='shipping')throw new NotFoundException("Voucher unavailable");
        const [card]=await voucherAvailability(tx,customerId,[promotion],now);
        if(["paused","scheduled","expired"].includes(card.status))throw new NotFoundException({code:"VOUCHER_UNAVAILABLE",message:"Mã ưu đãi không còn khả dụng."});
        if(card.status!=='available')throw new ConflictException({code:"VOUCHER_UNAVAILABLE",message:"Mã ưu đãi không còn khả dụng."});
        if(await availableWalletCount(tx,customerId,now)>=30)
          throw new ConflictException({code:"VOUCHER_WALLET_LIMIT",message:"Kho mã đã đủ 30 voucher. Bỏ lưu một mã khả dụng để lưu mã mới."});
        const saved=await tx.savedVoucher.createMany({data:{customerId,promotionCode},skipDuplicates:true});
        if(saved.count)await publishCustomerCommerce(tx,customerId,"wallet");
        return {ok:true};
      },{isolationLevel:"Serializable"});}
      catch(e){if((e as {code?:string})?.code!=='P2034')throw e;if(attempt===3)throw new ConflictException("Kho mã vừa thay đổi. Hãy thử lại.");}
    }
    throw new ConflictException("Kho mã vừa thay đổi. Hãy thử lại.");
  }
  @Delete("saved-vouchers/:code") async removeSavedVoucher(
    @Headers("authorization") h: string,
    @Param("code") raw: string,
  ) {
    const customerId = await this.customer(h);
    const promotionCode = raw.trim().toUpperCase();
    if (!promotionCode || promotionCode.length > 50) throw new BadRequestException("Invalid voucher");
    await this.db.$transaction(async tx=>{
      const removed=await tx.savedVoucher.deleteMany({ where: { customerId, promotionCode } });
      if(removed.count)await publishCustomerCommerce(tx,customerId,"wallet");
    });
    return { ok: true };
  }
  @Get("partner-voucher-catalog") async partnerVoucherCatalog(@Headers("authorization") h?: string) {
    const customerId=h?await this.customer(h):null;
    return this.db.$transaction(tx=>partnerVoucherCatalog(tx,customerId,new Date()),{isolationLevel:"RepeatableRead"});
  }
  @Put("saved-partner-vouchers/:id") async savePartnerVoucher(@Headers("authorization") h:string,@Param("id") raw:string){
    const customerId=await this.customer(h),partnerVoucherId=str(raw,200);
    for(let attempt=0;attempt<4;attempt++){
      try{return await this.db.$transaction(async tx=>{
        if(await tx.savedPartnerVoucher.findUnique({where:{customerId_partnerVoucherId:{customerId,partnerVoucherId}}}))return {ok:true};
        const voucher=await tx.partnerVoucher.findUnique({where:{id:partnerVoucherId},include:partnerWalletInclude});
        if(!voucher)throw new NotFoundException("Không tìm thấy voucher gian hàng.");
        const now=new Date(),[card]=await partnerVoucherCards(tx,[voucher],customerId,new Set(),now);
        if(card.status!=='available')throw new ConflictException({code:"VOUCHER_UNAVAILABLE",message:"Voucher gian hàng không còn khả dụng."});
        if(await availableWalletCount(tx,customerId,now)>=30)
          throw new ConflictException({code:"VOUCHER_WALLET_LIMIT",message:"Kho đã đủ 30 voucher khả dụng. Bỏ lưu một mã để lưu mã mới."});
        const saved=await tx.savedPartnerVoucher.createMany({data:{customerId,partnerVoucherId},skipDuplicates:true});
        if(saved.count)await publishCustomerCommerce(tx,customerId,"wallet");
        return {ok:true};
      },{isolationLevel:"Serializable"});}
      catch(e){if((e as {code?:string})?.code!=='P2034')throw e;if(attempt===3)throw new ConflictException("Kho mã vừa thay đổi. Hãy thử lại.");}
    }
    throw new ConflictException("Kho mã vừa thay đổi. Hãy thử lại.");
  }
  @Delete("saved-partner-vouchers/:id") async removeSavedPartnerVoucher(@Headers("authorization") h:string,@Param("id") raw:string){
    const customerId=await this.customer(h),partnerVoucherId=str(raw,200);
    await this.db.$transaction(async tx=>{
      const removed=await tx.savedPartnerVoucher.deleteMany({where:{customerId,partnerVoucherId}});
      if(removed.count)await publishCustomerCommerce(tx,customerId,"wallet");
    });
    return {ok:true};
  }
  @Post("quote") async preview(
    @Headers("authorization") h: string,
    @Body() b: any,
  ) {
    const customerId = await this.customer(h);
    return this.db.$transaction(async tx => {
      const plan = await this.planOrder(tx, customerId, b);
      const seller = await checkoutBySeller(tx, plan, b, customerId,b?.autoVoucher === true);
      const {totals, promotion, publicGroups, voucherEligibleSubtotal} = seller;
      const recommendation = b?.includeVoucherRecommendation === true && prepaidPreference(b) !== true && voucherEligibleSubtotal > 0
        ? (await recommendMerchandiseVoucher(tx, voucherEligibleSubtotal,customerId,seller.voucherAt)).recommendation : null;
      if (recommendation) recommendation.total = totals.total + seller.dopDiscount - recommendation.discount;
      const preference=prepaidPreference(b);
      const calculation=preference===undefined?undefined:
        await preparePrepaid(tx,customerId,seller.prepaidEligible,preference,seller.prepaidFullPriceEligible);
      const giftPossible=calculation && !preference && calculation.balance>0 && calculation.eligible===0 && seller.dopSubtotal>0
        ? (await preparePrepaid(tx,customerId,seller.dopSubtotal,false,seller.prepaidFullPriceEligible)).eligible>0
        : !!calculation&&calculation.balance>0&&calculation.eligible>0;
      const credit=calculation && {balance:calculation.balance,eligible:calculation.eligible,
        applied:calculation.applied,remaining:calculation.remaining};
      const cartLines = plan.cart.map(row => {
        const id = row.unitId ? `${row.productId}:${row.unitId}` : row.productId;
        const comboId = managedComboId(row.productId);
        if (comboId !== null) {
          const combo = plan.snapshots.find(item => item.comboId === comboId)!;
          return {id, quantity: row.quantity, unitPrice: combo.unitPrice};
        }
        // planCartRows already validated the exact sale unit in this transaction.
        const sale = resolveSaleUnit(row.product!, row.unitId)!;
        return {id, quantity: row.quantity, unitPrice: sale.price, unitName: sale.name, unitMultiplier: sale.multiplier};
      });
      return {...totals, cartLines, reviewToken: personalReviewToken(customerId, plan, seller, credit),
        ...(credit?{prepaid:credit,amountDue:totals.total-credit.applied,giftPossible}:{}),
        sellerOrders: publicGroups, voucherEligibleSubtotal, appliedVoucherCode: promotion?.code ?? null,
        ...(b?.includeVoucherRecommendation === true ? { voucherRecommendation: recommendation } : {})};
    }, {isolationLevel: "RepeatableRead"});
  }
  @Get("cart") async cart(@Headers("authorization") h?: string) {
    const now = new Date();
    const rows = await this.db.cartItem.findMany({
      where: { customerId: await this.customer(h) },
      include: { product: { include: { inventory: true, partnerStore: true, units: { orderBy: { sortOrder: "asc" } } } } },
    });
    const comboIds = rows.map(row => managedComboId(row.productId)).filter((id): id is string => id !== null);
    const combosById = await findCombosByIds(this.db, comboIds);
    return rows.map((row) => {
      const id = managedComboId(row.productId);
      if (id === null) {
        const unit = resolveSaleUnit(row.product,row.unitId);
        const multiplier = unit?.multiplier ?? 1;
        const storeOpen = !row.product.partnerStore || partnerStoreIsOpen(row.product.partnerStore, now);
        const availableBase = row.product.active && unit && storeOpen
          ? Math.max(0, (row.product.inventory?.quantity ?? 0) - (row.product.inventory?.reservedQuantity ?? 0))
          : 0;
        const availableInUnit = Math.floor(availableBase / multiplier);
        const effectivePrice = unit?.price ?? row.product.price;
        const effectiveOldPrice = unit?.id ? unit.oldPrice ?? null : row.product.oldPrice;

        return {
          ...row,
          unitName: unit?.name ?? row.product.unit,
          unitMultiplier: multiplier,
          unitPrice: effectivePrice,
          availableUnitStock: availableInUnit,
          unit: unit ?? null,
          product: {
            ...sanitizePublicProduct(row.product),
            partnerStore: row.product.partnerStore ? publicPartnerStoreSummary(row.product.partnerStore, now) : null,
            imagePath: unit?.imagePath ?? (unit?.id===resolveSaleUnit(row.product)?.id ? row.product.imagePath : null),
            price: effectivePrice,
            oldPrice: effectiveOldPrice,
            inventory: {
              quantity: row.product.active ? (row.product.inventory?.quantity ?? 0) : 0,
              availableQuantity: availableBase,
            },
          },
        };
      }
      const c = combosById.get(id);
      return {
        ...row,
        product: c
          ? comboProduct(c)
          : { ...sanitizePublicProduct(row.product), active: false, inventory: { quantity: 0 } },
      };
    });
  }
  @Post("cart/rebuy") async rebuy(@Headers("authorization") h:string,@Body() b:unknown){
    const customerId=await this.customer(h),request=readRebuyRequest(b);
    for(let i=0;i<4;i++){
      try{
        const result=await this.db.$transaction(async tx=>{
          const result=await applyCartRebuy(tx,customerId,request);
          if(result.groupId&&!result.replayed)await this.planGroupOrder(tx,result.groupId);
          else if(!result.replayed&&result.added)await publishCustomerCommerce(tx,customerId,"cart");
          return result;
        },{isolationLevel:'Serializable'});
        if(result.groupId&&!result.replayed)await invalidateGroup(this.db,result.groupId);
        return result;
      }catch(error){
        const code=(error as {code?:string})?.code;
        if(code!=='P2034'&&code!=='P2002')throw error;
        if(i===3)throw new ConflictException({code:'REBUY_BUSY',message:'Giỏ vừa thay đổi. Kiểm tra lại trước khi mua lại.'});
      }
    }
  }
  @Post("cart/claim") async claimCart(@Headers("authorization") h:string,@Body() b:unknown){
    const customerId=await this.customer(h),claim=readCartClaim(b);
    for(let i=0;i<4;i++){
      try{return await this.db.$transaction(async tx=>{
        const result=await applyCartClaim(tx,customerId,claim);
        if(result.added&&!result.replayed)await publishCustomerCommerce(tx,customerId,"cart");
        return result;
      },{isolationLevel:'Serializable'});}
      catch(error){
        const code=(error as {code?:string})?.code;
        if(code!=='P2034'&&code!=='P2002')throw error;
        if(i===3)throw new ConflictException({code:'CART_CLAIM_BUSY',message:'Giỏ hàng vừa thay đổi. Vui lòng thử lại cùng yêu cầu.'});
      }
    }
  }
  @Put("cart/:id") async set(
    @Headers("authorization") h: string,
    @Param("id") productId: string,
    @Body() b: any,
  ) {
    const customerId = await this.customer(h),
      quantity = int(b?.quantity, 0, 99);
    const unitId = typeof b?.unitId === "string" ? b.unitId.trim() : "";
    const expected = b?.expectedQuantity===undefined ? undefined : int(b.expectedQuantity,0,99);
    try {
      return await this.db.$transaction(async db => {
        const previous=await db.cartItem.findUnique({where:{customerId_productId_unitId:{customerId,productId,unitId}},select:{quantity:true}});
        if(expected!==undefined&&expected!==(previous?.quantity??0))
          throw new ConflictException({code:'CART_CHANGED',message:'Giỏ hàng vừa thay đổi. Hãy kiểm tra số lượng mới.'});
        if (!quantity) {
          const removed=await db.cartItem.deleteMany({ where: { customerId, productId, unitId } });
          if(removed.count)await publishCustomerCommerce(db,customerId,"cart");
          return { ok: true };
        }
        if (managedComboId(productId) !== null && (unitId || (b.unitId !== undefined && typeof b.unitId !== "string")))
          throw new BadRequestException("Combo does not accept a sale unit");
        // A reviewed Catalog edit may trim an existing exact row even if the
        // offer has become unavailable; no new reference or stock is created.
        if(b?.reviewedBrowse===true&&expected!==undefined&&previous&&quantity<=previous.quantity){
          const row=await db.cartItem.update({where:{customerId_productId_unitId:{customerId,productId,unitId}},data:{quantity}});
          if(previous.quantity!==quantity)await publishCustomerCommerce(db,customerId,"cart");
          return row;
        }
        const comboId=managedComboId(productId);
        if(comboId!==null&&quantity>(previous?.quantity??0))
          await assertReviewedCombo(db,comboId,b?.expectedOfferSignature);
        const isCombo = await ensureComboReference(db, productId, quantity);
        if(isCombo&&b?.reviewedBrowse===true&&quantity>(previous?.quantity??0))
          await assertReviewedCartCapacity(db,customerId,productId,unitId,quantity);
        if (!isCombo) {
          const prod = await db.product.findFirst({
            where: { id: productId, active: true, category: { not: "combo" } },
            include: { partnerStore: true, inventory: true, units: true },
          });
          if(quantity>(previous?.quantity??0))assertReviewedSale(prod,unitId,b?.expectedSaleTerms);
          if (!prod) throw new NotFoundException();
          if (prod.partnerStore && !partnerStoreIsOpen(prod.partnerStore)) {
            throw storeClosed();
          }
          if (unitId) {
            const unit = await db.productUnit.findFirst({
              where: { id: unitId, productId },
              select: { id: true },
            });
            if (!unit) throw new BadRequestException("Invalid product unit");
          }
          // Raising a line past what is on the shelf is refused here; lowering one never is, so a line
          // that outgrew stock after a sale can still be trimmed. Checkout re-checks stock regardless.
          const saleUnit = resolveSaleUnit(prod, unitId);
          const inCart = previous?.quantity ?? 0;
          // All sale units draw from one physical SKU. Read the whole predicate
          // inside this Serializable transaction so concurrent requests inserting
          // different unit rows cannot each consume the same available stock.
          const siblings = quantity > inCart
            ? await db.cartItem.findMany({where:{customerId,productId},select:{unitId:true,quantity:true}})
            : [];
          if (saleUnit && quantity > inCart) {
            const onShelf = Math.max(0, (prod.inventory?.quantity ?? 0) - (prod.inventory?.reservedQuantity ?? 0));
            let usedBase = 0;
            for (const row of siblings) {
              if (row.unitId === unitId) continue;
              const sibling = resolveSaleUnit(prod,row.unitId);
              if (!sibling) throw new ConflictException({code:'CART_CHANGED',message:'Quy cách trong giỏ đã thay đổi. Hãy kiểm tra lại giỏ hàng.'});
              usedBase += row.quantity * sibling.multiplier;
            }
            const room = Math.floor(Math.max(0,onShelf-usedBase)/saleUnit.multiplier);
            if (quantity > room) throw new ConflictException({
              code:'INSUFFICIENT_STOCK',
              message:room>0 ? `Chỉ còn ${room} ${saleUnit.name || 'sản phẩm'} khả dụng cho quy cách này.` : 'Không đủ tồn kho cho các quy cách trong giỏ.',
            });
          }
          if(b?.reviewedBrowse===true&&quantity>inCart)await assertReviewedCartCapacity(db,customerId,productId,unitId,quantity);
          if(expected!==undefined&&saleUnit&&saleUnit.id===resolveSaleUnit(prod)?.id&&saleUnit.id){
            const aliases=quantity>inCart?siblings.filter(row=>!row.unitId||row.unitId===saleUnit.id):
              await db.cartItem.findMany({where:{customerId,productId,unitId:{in:['',saleUnit.id]}}});
            const merged=quantity+aliases.filter(row=>row.unitId!==unitId).reduce((n,row)=>n+row.quantity,0);
            if(quantity>inCart&&merged>99)
              throw new ConflictException({code:'INSUFFICIENT_STOCK',message:'Không đủ tồn kho hoặc vượt giới hạn 99 sản phẩm cùng quy cách.'});
            if(unitId!==saleUnit.id||aliases.some(row=>row.unitId!==unitId)){
              await db.cartItem.deleteMany({where:{customerId,productId,unitId:''}});
              const row=await db.cartItem.upsert({where:{customerId_productId_unitId:{customerId,productId,unitId:saleUnit.id}},
                create:{customerId,productId,unitId:saleUnit.id,quantity:merged},update:{quantity:merged}});
              await publishCustomerCommerce(db,customerId,"cart");
              return row;
            }
          }
        }
        const row=await db.cartItem.upsert({
          where: { customerId_productId_unitId: { customerId, productId, unitId } },
          create: { customerId, productId, unitId, quantity },
          update: { quantity },
        });
        if(previous?.quantity!==quantity)await publishCustomerCommerce(db,customerId,"cart");
        return row;
      },{isolationLevel:'Serializable'});
    } catch (error) {
      if((error as {code?:string})?.code==='P2034')throw new ConflictException({code:'CART_CHANGED',message:'Giỏ hàng vừa thay đổi. Hãy kiểm tra số lượng mới.'});
      throw error;
    }
  }
  /** Quote and checkout share a single server-authoritative price, selection and stock plan.
   * Legacy comboIds requests are still supported and counted as one set per occurrence. */
  private async planOrder(
    tx: Prisma.TransactionClient,
    customerId: string,
    b: any,
  ) {
    const cart = await tx.cartItem.findMany({
      where: { customerId, ...selection(b) },
      include: { product: { include: { partnerStore: true, units: true } } },
      orderBy: { productId: "asc" },
    });
    const selectedCart = b?.productIds
      ? cart.filter((i) => {
          const lineKey = i.unitId ? `${i.productId}:${i.unitId}` : i.productId;
          return b.productIds.includes(lineKey) || b.productIds.includes(i.productId);
        })
      : cart;
    if (b?.productIds && selectedCart.length !== new Set(b.productIds).size)
      throw new ConflictException("Invalid cart selection");
    return this.planCartRows(tx, selectedCart, b);
  }

  private async planCartRows(tx:Prisma.TransactionClient, selectedCart: Array<{
    productId:string;unitId:string;quantity:number;
    product: Prisma.ProductGetPayload<{include:{partnerStore:true;units:true}}> | null;
  }>, b: any = {}) {
    const now = new Date();
    const managed = new Map<string, number>();
    const lines: {
      productId: string;
      quantity: number;
      unitPrice: number;
      sourceComboId?: string;
      unitCostAtSale?: number | null;
      productNameAtSale?: string;
      unitName?: string | null;
      unitMultiplier?: number;
      unitId?: string | null;
    }[] = [];
    for (const i of selectedCart) {
      const id = managedComboId(i.productId);
      if (id !== null) {
        if (i.unitId) throw new ConflictException("Invalid combo sale unit");
        managed.set(id, (managed.get(id) ?? 0) + i.quantity);
        continue;
      }
      if (!i.product || !i.product.active || i.product.category === "combo")
        throw productUnavailable();
      if (i.product.partnerStore && !partnerStoreIsOpen(i.product.partnerStore, now))
        throw storeClosed();
      const unit = resolveSaleUnit(i.product,i.unitId);
      if(!unit)throw productUnavailable();
      const unitPrice = unit.price;
      const multiplier = unit.multiplier;
      lines.push({
        productId: i.productId,
        quantity: i.quantity,
        unitPrice,
        unitName: unit.name,
        unitMultiplier: multiplier,
        unitId: unit.id || null,
      });
    }
    if (b?.comboIds !== undefined) {
      if (
        !Array.isArray(b.comboIds) ||
        b.comboIds.length > 100 ||
        b.comboIds.some(
          (id: unknown) => typeof id !== "string" || !id || id.length > 200,
        )
      )
        throw new BadRequestException("Invalid combos");
      for (const id of b.comboIds as string[])
        managed.set(id, (managed.get(id) ?? 0) + 1);
    }
    const snapshots: {
      comboId: string;
      name: string;
      quantity: number;
      unitPrice: number;
    }[] = [];
    const managedCombos = await findCombosByIds(tx, [...managed.keys()]);
    for (const [id, qty] of managed) {
      const c = managedCombos.get(id);
      if (!c) throw new ConflictException("Combo unavailable");
      try {
        lines.push(
          ...comboOrderLines(c, qty, now).map((line) => ({
            ...line,
            sourceComboId: id,
          })),
        );
        snapshots.push({
          comboId: id,
          name: c.name,
          quantity: qty,
          unitPrice: c.comboPrice,
        });
      } catch {
        throw new ConflictException("Combo unavailable or insufficient stock");
      }
    }
    if (!lines.length) throw new ConflictException("Empty cart");
    const subtotal = lines.reduce((n, i) => n + i.quantity * i.unitPrice, 0);
    const deductions = new Map<string, number>();
    for (const i of lines) {
      const multiplier = i.unitMultiplier ?? 1;
      const baseQty = i.quantity * multiplier;
      deductions.set(
        i.productId,
        (deductions.get(i.productId) ?? 0) + baseQty,
      );
    }
    const stocks = await tx.inventory.findMany({
      where: { productId: { in: [...deductions.keys()] } },
    });
    const available = new Map(stocks.map((i) => [i.productId, i.quantity - i.reservedQuantity]));
    for (const [id, qty] of deductions)
      if (qty > (available.get(id) ?? 0))
        throw stockShort();
    const costRows = await tx.product.findMany({
      where: { id: { in: [...deductions.keys()] } },
      select: { id: true, name: true, costPrice: true, costKnown: true },
    });
    const costById = new Map(
      costRows.map((p) => [p.id, p.costKnown ? p.costPrice : null]),
    );
    const nameById = new Map(costRows.map((p) => [p.id, p.name]));
    for (const line of lines) {
      const baseCost = costById.get(line.productId) ?? null;
      line.unitCostAtSale = baseCost !== null ? Math.round(baseCost * (line.unitMultiplier ?? 1)) : null;
      line.productNameAtSale = nameById.get(line.productId);
    }
    return { cart: selectedCart, managed, lines, subtotal, deductions, snapshots };
  }

  private async decorateGroupItems(items: any[]) {
    const now = new Date();
    const comboIds = items.map(item => managedComboId(item.productId)).filter((id): id is string => id !== null);
    const combosById = await findCombosByIds(this.db, comboIds);
    return items.map((item) => {
      const comboId = managedComboId(item.productId);
      if (comboId === null) {
        const sale=resolveSaleUnit(item.product,item.unitId);
        const {units:_units,...product}=item.product;
        const storeOpen=!product.partnerStore||partnerStoreIsOpen(product.partnerStore,now);
        return {...item,resolvedUnitId:sale?.id,unitMultiplier:sale?.multiplier??null,availableUnitStock:sale&&storeOpen?Math.floor(Math.max(0,(product.inventory?.quantity??0)-(product.inventory?.reservedQuantity??0))/sale.multiplier):0,product:{
          ...product,
          partnerStore:product.partnerStore?publicPartnerStoreSummary(product.partnerStore,now):null,
          active:product.active&&!!sale&&storeOpen,price:sale?.price??product.price,
          oldPrice:sale?.id?sale.oldPrice??null:product.oldPrice??null,
          unit:sale?.name??product.unit,imagePath:sale?.imagePath??product.imagePath,
        }};
      }
      const combo = combosById.get(comboId);
      return combo && comboIsVisible(combo)
        ? { ...item, product: comboProduct(combo) }
        : {
            ...item,
            product: {
              ...item.product,
              active: false,
              inventory: { quantity: 0 },
            },
          };
    });
  }
  private async groupView(id: string, customerId: string) {
    const group = await this.db.groupOrder.findFirst({
      where: { id, members: { some: { customerId } } },
      include: {
        order: { select: { id:true,status:true,total:true,subtotal:true,shippingFee:true,merchandiseDiscount:true,shippingDiscount:true,sellerOrders:customerCheckoutInclude.sellerOrders,items:{select:groupHistoricalItems},combos:true } },
        owner: { select: { id: true, name: true } },
        members: {
          include: {
            customer: { select: { id: true, name: true } },
            items: {
              include: {
                product: {
                  select: {
                    id: true,
                    name: true,
                    price: true,
                    oldPrice: true,
                    unit: true,
                    imagePath: true,
                    active: true,
                    partnerStoreId: true,
                    partnerStore: true,
                    inventory: { select: { quantity: true, reservedQuantity:true } },
                    units:{orderBy:[{sortOrder:"asc"},{id:"asc"}]},
                  },
                },
              },
            },
          },
          orderBy: { joinedAt: "asc" },
        },
        items: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                price: true,
                oldPrice: true,
                unit: true,
                imagePath: true,
                active: true,
                partnerStoreId: true,
                partnerStore: true,
                inventory: { select: { quantity: true, reservedQuantity:true } },
                    units:{orderBy:[{sortOrder:"asc"},{id:"asc"}]},
              },
            },
            member: { select: { customerId: true } },
          },
        },
      },
    });
    if (!group) {
      if (await this.db.groupOrder.findUnique({where:{id},select:{id:true}})) throw new ForbiddenException("Join this group first");
      throw new NotFoundException("Group order not found");
    }
    const isMember = group.members.some((m) => m.customerId === customerId);
    if (!isMember) throw new ForbiddenException("Join this group first");
    const ordered=group.status==='ORDERED';
    const allocation=groupAllocationFor(group,ordered?(group.order??null):null);
    const items=ordered?compatibilityGroupItems(id,allocation.memberAllocations):await this.decorateGroupItems(group.items);
    const members=await Promise.all(group.members.map(async m=>{
      const saved=allocation.memberAllocations?.find(a=>a.memberId===m.id);
      return {...m,customer:saved?{id:m.customerId,name:saved.customerName}:m.customer,isMe:m.customerId===customerId,
        items:items.filter(i=>i.memberId===m.id).map(i=>{if(ordered)return i;const {member:_member,...row}=i;return row;})};
    }));
    const itemCount=ordered?allocation.memberAllocations
      ? allocation.memberAllocations.reduce((sum,m)=>sum+m.items.reduce((n,i)=>n+i.quantity,0),0)
      : (group.order?.items.filter(i=>!i.sourceComboId).reduce((sum,i)=>sum+i.quantity,0)??0)+(group.order?.combos.reduce((sum,i)=>sum+i.quantity,0)??0)
      : items.reduce((sum,i)=>sum+i.quantity,0);
    return {
      ...group,
      memberAllocationSnapshot: undefined,
      ownerCartSnapshot: undefined,
      ...allocation,
      checkoutInProgress: group.status==="LOCKED" && await groupCheckoutInProgress(this.db,id),
      members,
      items,
      isOwner: group.ownerId === customerId,
      isMember,
      total: ordered?(group.order?.total??0):items.reduce((sum, i) => sum + i.quantity * i.product.price, 0),
      itemCount,
    };
  }
  private async planGroupOrder(tx: Prisma.TransactionClient, groupId: string) {
    const items = await tx.groupOrderItem.findMany({
      where: { groupId },
      include: { product: {include:{partnerStore:true,units:{orderBy:[{sortOrder:"asc"},{id:"asc"}]}}} },
      orderBy: [{ productId: "asc" },{unitId:"asc"},{memberId:"asc"},{id:"asc"}],
    });
    return this.planGroupItems(tx, items);
  }

  private async planGroupItems(
    tx: Prisma.TransactionClient,
    items: { id?:string;memberId?:string;productId: string; unitId: string; quantity: number; product: SellableProduct & { name:string;active: boolean; category: string; partnerStore?: PartnerStoreStateLike | null } }[],
    { now = new Date(), includeCost = true } = {},
  ) {
    if (!items.length) throw new ConflictException("Group cart is empty");
    const managed = new Map<string, number>();
    const selections:PlannedGroupSelection[]=[];
    const lines: {
      productId: string;
      quantity: number;
      unitPrice: number;
      unitId?: string | null;
      unitName?: string | null;
      unitMultiplier?: number;
      sourceComboId?: string;
      unitCostAtSale?: number | null;
      productNameAtSale?: string;
    }[] = [];
    const snapshots: {
      comboId: string;
      name: string;
      quantity: number;
      unitPrice: number;
    }[] = [];
    for (const item of items) {
      const comboId = managedComboId(item.productId);
      if (comboId !== null) {
        managed.set(comboId, (managed.get(comboId) ?? 0) + item.quantity);
        continue;
      }
      if (!item.product.active || item.product.category === "combo")
        throw new ConflictException("A product is unavailable");
      if (item.product.partnerStore && !partnerStoreIsOpen(item.product.partnerStore, now))
        throw storeClosed();
      const sale=resolveSaleUnit(item.product,item.unitId);
      if(!sale)throw new ConflictException("Group sale unit unavailable");
      lines.push({productId:item.productId,quantity:item.quantity,unitPrice:sale.price,
        unitName:sale.name,unitId:sale.id||null,unitMultiplier:sale.multiplier});
      if(item.memberId&&item.id)selections.push({memberId:item.memberId,groupItemId:item.id,productId:item.productId,
        unitId:sale.id,productName:item.product.name,unitName:sale.name,unitMultiplier:sale.multiplier,
        quantity:item.quantity,unitPrice:sale.price,imagePath:sale.imagePath??item.product.imagePath??null,
        sellerStoreId:item.product.partnerStore?.id??null,sellerName:item.product.partnerStore?.name??'DOP Mart'});

    }
    const groupCombos = await findCombosByIds(tx, [...managed.keys()]);
    for (const [comboId, quantity] of managed) {
      const combo = groupCombos.get(comboId);
      if (!combo) throw new ConflictException("Combo unavailable");
      try {
        lines.push(
          ...comboOrderLines(combo, quantity, now).map((line) => ({
            ...line,
            sourceComboId: comboId,
          })),
        );
        snapshots.push({
          comboId,
          name: combo.name,
          quantity,
          unitPrice: combo.comboPrice,
        });
        for(const item of items.filter(i=>managedComboId(i.productId)===comboId)){
          if(!item.memberId||!item.id)continue;
          selections.push({memberId:item.memberId,groupItemId:item.id,productId:item.productId,unitId:'',productName:combo.name,
            unitName:'gói',unitMultiplier:1,quantity:item.quantity,unitPrice:combo.comboPrice,imagePath:null,comboId,
            sellerStoreId:null,sellerName:'DOP Mart',components:combo.items.map(c=>{
              const sale=comboComponentUnit(c);
              return {productId:c.productId,unitId:sale.id,productName:c.product.name,unitName:sale.name,
                unitMultiplier:sale.multiplier,quantity:item.quantity*c.qty,imagePath:sale.imagePath??c.product.imagePath??null};
            })});
        }
      } catch {
        throw new ConflictException("Combo unavailable or insufficient stock");
      }
    }
    const subtotal = lines.reduce(
      (sum, line) => sum + line.quantity * line.unitPrice,
      0,
    );
    const deductions = new Map<string, number>();
    for (const line of lines)
      deductions.set(
        line.productId,
        (deductions.get(line.productId) ?? 0) + line.quantity * (line.unitMultiplier??1),
      );
    const stocks = await tx.inventory.findMany({
      where: { productId: { in: [...deductions.keys()] } },
    });
    const available = new Map(
      stocks.map((row) => [row.productId, row.quantity - row.reservedQuantity]),
    );
    for (const [productId, quantity] of deductions)
      if (quantity > (available.get(productId) ?? 0))
        throw stockShort();
    if (!includeCost) return { managed, lines, snapshots, subtotal, deductions, selections };
    const costRows = await tx.product.findMany({
      where: { id: { in: [...deductions.keys()] } },
      select: { id: true, name: true, costPrice: true, costKnown: true },
    });
    const costById = new Map(
      costRows.map((p) => [p.id, p.costKnown ? p.costPrice : null]),
    );
    const nameById = new Map(costRows.map((p) => [p.id, p.name]));
    for (const line of lines) {
      const cost=costById.get(line.productId)??null;
      line.unitCostAtSale=cost===null?null:cost*(line.unitMultiplier??1);
      line.productNameAtSale = nameById.get(line.productId);
    }
    return { managed, lines, snapshots, subtotal, deductions, selections };
  }
  private async expireGroup(id: string) {
    const expired = await this.db.groupOrder.updateMany({
      where: { id, status: "OPEN", expiresAt: { lte: new Date() } },
      data: { status: "EXPIRED", revision: { increment: 1 } },
    });
    if(expired.count)await invalidateGroup(this.db,id);
  }
  // A fresh browser has no saved invite. Only return rooms this customer belongs to.
  @Get("group-orders/active")
  async activeGroupOrders(@Headers("authorization") h?: string) {
    const customerId = await this.customer(h);
    const rooms = await this.db.groupOrder.findMany({
      where: {
        members: { some: { customerId } },
        OR: [
          { status: "OPEN", expiresAt: { gt: new Date() } },
          { status: "LOCKED" },
          { status: "ORDERED", order: { status: { in: ["pending", "confirmed", "shipping"] } } },
        ],
      },
      select: {
        id: true, inviteCode: true, name: true, status: true, ownerId: true,
        _count: { select: { members: true } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    return rooms.map(({ ownerId, _count, ...room }) => ({
      ...room, isOwner: ownerId === customerId, memberCount: _count.members,
    }));
  }
  @Get("group-orders") async groupOrderHistory(@Headers("authorization") h?: string) {
    const customerId = await this.customer(h);
    const rows = await this.db.groupOrder.findMany({
      where: { members:{some:{customerId}}, status: "ORDERED", orderId: { not: null } },
      select: {
        id: true,
        inviteCode: true,
        name: true,
        ownerId:true,
        status: true,
        expiresAt: true,
        order: { select: { id:true,status: true, total: true, sellerOrders:{select:{status:true,total:true}} } },
      },
      orderBy: [{ closedAt: "desc" }, { id: "desc" }],
    });
    return rows.map(row => ({ ...row, isOwner: row.ownerId===customerId }));
  }
  @Post("group-orders") async createGroupOrder(
    @Headers("authorization") h: string,
    @Body() b: any,
  ) {
    const ownerId = await this.customer(h),
      duration = int(b?.durationMinutes ?? 30, 15, 60);
    if (![15, 30, 60].includes(duration))
      throw new BadRequestException("Duration must be 15, 30 or 60 minutes");
    // Use the existing primary key as a durable, owner-scoped idempotency identity.
    // Invite codes remain randomly generated secrets, independent of the client key.
    const key = b?.key === undefined ? undefined : str(b.key, 100);
    if (key !== undefined && !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(key))
      throw new BadRequestException({code:"INVALID_GROUP_CREATE_KEY",message:"Mã tạo nhóm không hợp lệ."});
    const creationId = key ? "grp-" + digest(JSON.stringify(["group-create-v1",ownerId,key.toLowerCase()])) : undefined;
    const replay = async () => {
      if (!creationId) return null;
      const existing = await this.db.groupOrder.findUnique({where:{id:creationId},select:{id:true,ownerId:true,inviteCode:true}});
      if (!existing || existing.ownerId !== ownerId) return null;
      return {...await this.groupView(existing.id,ownerId),inviteUrl:"/group-order/"+existing.inviteCode};
    };
    const prior = await replay();
    if (prior) return prior;
    // A room cannot be created without an intentional project/group name.
    // Already-committed keys replay above, including legacy requests whose
    // original caller omitted the name, so deployments never duplicate a room.
    const name = typeof b?.name === "string" ? b.name.trim() : "";
    if (!name || name.length > 100)
      throw new BadRequestException({
        code:"INVALID_GROUP_NAME",field:"name",
        message:name ? "Tên nhóm tối đa 100 ký tự." : "Vui lòng nhập tên nhóm / dự án.",
      });
    const group = await this.groupMutation(async (tx) => {
      const row = await tx.groupOrder.create({
        data: {
          ...(creationId ? {id:creationId} : {}),
          inviteCode: randomToken(),
          name,
          ownerId,
          expiresAt: new Date(Date.now() + duration * 60000),
        },
      });
      const member = await tx.groupOrderMember.create({
        data: { groupId: row.id, customerId: ownerId },
      });
      const cart = await tx.cartItem.findMany({
        where: { customerId: ownerId },
        include: { product: { include: { partnerStore: true, units: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] } } } },
        orderBy: [{ productId: "asc" }, { unitId: "asc" }],
      });
      // An invite is independent of stale personal-cart lines. Only carry lines
      // that can be ordered together; skipped lines remain in the personal cart.
      const normalize = (items: typeof cart) => {
        const merged = new Map<string, (typeof cart)[number]>();
        for (const item of items) {
          const unitId = managedComboId(item.productId) !== null ? "" : resolveSaleUnit(item.product, item.unitId)?.id;
          if (unitId === undefined) throw new ConflictException("Cart sale unit unavailable");
          const key = lineIdentity(item.productId, unitId);
          const quantity = (merged.get(key)?.quantity ?? 0) + item.quantity;
          if (quantity < 1 || quantity > 99) throw new ConflictException("Cart quantity exceeds group line limit");
          merged.set(key, { ...item, unitId, quantity });
        }
        return [...merged.values()];
      };
      const now = new Date();
      const validate = async (items: typeof cart) => {
        const normalized = normalize(items);
        await this.planGroupItems(tx, normalized, { now, includeCost: false });
        return normalized;
      };
      let accepted = cart;
      let initial: typeof cart = [];
      if (cart.length) {
        try {
          initial = await validate(cart);
        } catch (error) {
          if (!(error instanceof ConflictException)) throw error;
          accepted = [];
          for (const item of cart) {
            try {
              initial = await validate([...accepted, item]);
              accepted.push(item);
            } catch (candidateError) {
              if (!(candidateError instanceof ConflictException)) throw candidateError;
            }
          }
        }
      }
      if (initial.length) {
        await tx.groupOrderItem.createMany({ data: initial.map(({ productId, unitId, quantity }) => ({
          groupId: row.id, memberId: member.id, productId, unitId, quantity,
        })) });
      }
      return { id: row.id, inviteCode: row.inviteCode, skippedCartLineCount: cart.length - accepted.length };
    }).catch(async (error) => {
      // A concurrent request may have committed the same creation while ours was rejected.
      const existing = await replay();
      if (existing) return {id:existing.id,inviteCode:existing.inviteCode,skippedCartLineCount:undefined};
      throw error;
    });
    return {
      ...(await this.groupView(group.id, ownerId)),
      skippedCartLineCount: group.skippedCartLineCount,
      inviteUrl: "/group-order/" + group.inviteCode,
    };
  }
  @Get("group-orders/invite/:code") async groupInvite(
    @Headers("authorization") h: string,
    @Param("code") code: string,
  ) {
    const customerId = await this.customer(h),
      group = await this.db.groupOrder.findUnique({
        where: { inviteCode: code },
        select: { id: true },
      });
    if (!group) throw new NotFoundException("Invite link not found");
    await this.expireGroup(group.id);
    const row = await this.db.groupOrder.findUnique({
      where: { id: group.id },
      include: {
        owner: { select: { id: true, name: true } },
        members: { select: { customerId: true } },
      },
    });
    if (!row) throw new NotFoundException();
    const isMember = row.members.some((m) => m.customerId === customerId);
    if (isMember) return this.groupView(group.id, customerId);
    return {
      id:row.id, name:row.name, inviteCode:row.inviteCode, ownerId:row.ownerId, owner:row.owner, status:row.status, expiresAt:row.expiresAt, revision:row.revision,
      isOwner: row.ownerId === customerId,
      isMember,
      inviteUrl: "/group-order/" + code,
    };
  }
  @Post("group-orders/join") async joinGroupOrder(
    @Headers("authorization") h: string, @Body() b: any,
  ) {
    const customerId = await this.customer(h), code = str(b?.inviteCode, 200);
    const id = await this.groupMutation(async tx => {
      const group = await tx.groupOrder.findUnique({where:{inviteCode:code},include:{members:true}});
      if (!group) throw new NotFoundException("Invite link not found");
      if (group.members.some(m=>m.customerId===customerId)) return group.id;
      if (!groupIsOpen(group.status,group.expiresAt)) throw new ConflictException("Group is closed");
      const configured=Number(process.env.GROUP_MAX_MEMBERS??100);
      const memberLimit=Number.isSafeInteger(configured)&&configured>=2&&configured<=1000?configured:100;
      if(group.members.length>=memberLimit) throw new ConflictException({code:"GROUP_MEMBER_LIMIT",message:"Nhóm đã đạt giới hạn thành viên. Hãy tạo nhóm mới."});
      await tx.groupOrderMember.create({data:{groupId:group.id,customerId}});
      await tx.groupOrder.update({where:{id:group.id},data:{revision:{increment:1}}});
      return group.id;
    });
    await invalidateGroup(this.db,id);
    return this.groupView(id,customerId);
  }
  private async groupMutation<T>(fn:(tx:Prisma.TransactionClient)=>Promise<T>):Promise<T>{
    try{return await this.db.$transaction(fn,{isolationLevel:"Serializable"});}
    catch(e){if((e as {code?:string})?.code==="P2034")throw new ConflictException("Group changed; refresh and retry");throw e;}
  }
  @Post("group-orders/:id/ready") async readyGroupOrder(
    @Headers("authorization") h:string,@Param("id") id:string,
  ){
    const customerId=await this.customer(h);
    const lockFailure=await this.groupMutation(async tx=>{
      const group=await tx.groupOrder.findUnique({where:{id},include:{members:true}});
      if(!group)throw new NotFoundException();
      const member=group.members.find(m=>m.customerId===customerId);
      if(!member)throw new ForbiddenException();
      if(member.readyAt)return;
      if(!groupIsOpen(group.status,group.expiresAt))throw new ConflictException("Group is closed");
      const allReady=group.members.every(m=>m.id===member.id||m.readyAt!==null);
      if(!(await tx.groupOrderItem.count({where:{groupId:id}})))throw new ConflictException("Cannot ready an empty group");
      if(allReady){
        try{await this.planGroupOrder(tx,id);}
        catch(error){
          if(!(error instanceof ConflictException))throw error;
          // The previously ready shares may now exceed stock. Reopen editing
          // for everyone rather than leaving those members unable to correct it.
          if(group.members.some(m=>m.readyAt)){
            await tx.groupOrderMember.updateMany({where:{groupId:id},data:{readyAt:null}});
            await tx.groupOrder.update({where:{id},data:{revision:{increment:1}}});
          }
          return error;
        }
      }
      const now=new Date();
      await tx.groupOrderMember.update({where:{id:member.id},data:{readyAt:now}});
      await tx.groupOrder.update({where:{id},data:{revision:{increment:1},...(allReady?{status:"LOCKED",closedAt:now}:{})}});
    });
    await invalidateGroup(this.db,id);
    if(lockFailure)throw lockFailure;
    return this.groupView(id,customerId);
  }
  private readonly groupSseLimiter = new SseConnectionLimiter(5, 500);
  @Sse("group-orders/:id/events")
  @Header("X-Accel-Buffering", "no")
  async groupEvents(@Headers("authorization") h:string,@Param("id") id:string){
    const customerId=await this.customer(h);
    const member=await this.db.groupOrderMember.findUnique({where:{groupId_customerId:{groupId:id,customerId}}});
    if(!member)throw new ForbiddenException("Join this group first");
    const ownerKey=`group:${customerId}`;
    if(!this.groupSseLimiter.acquire(ownerKey)){
      throw new HttpException("Quá nhiều kết nối nhóm đang mở.", HttpStatus.TOO_MANY_REQUESTS);
    }
    const hash=digest(h.slice(7));
    return merge(
      of("sync"),
      this.notificationEvents.groupChanges(id).pipe(map(()=>"sync")),
      interval(15000).pipe(map(()=>"heartbeat")),
    ).pipe(
      concatMap(async kind=>{
        try {
          // A group member may leave or be removed while their SSE is open.
          // Check both the live session and membership before every signal.
          const authorized=await this.db.customerSession.findFirst({
            where:{hash,customerId,expiresAt:{gt:new Date()},customer:{groupMemberships:{some:{groupId:id}}}},
            select:{customerId:true},
          });
          return authorized ? kind : null;
        } catch { return null; }
      }),
      takeWhile(kind=>kind!==null),
      map(kind=>({data:{kind}})),
      takeUntil(timer(300000)),
      finalize(()=>{this.groupSseLimiter.release(ownerKey);}),
    );
  }
  @Get("group-orders/:id") async getGroupOrder(
    @Headers("authorization") h: string,
    @Param("id") id: string,
  ) {
    const customerId = await this.customer(h);
    await this.expireGroup(id);
    return this.groupView(id, customerId);
  }
  @Put("group-orders/:id/items/:productId") async setGroupOrderItem(
    @Headers("authorization") h: string,
    @Param("id") id: string,
    @Param("productId") productId: string,
    @Body() b: any,
  ) {
    const customerId = await this.customer(h),
      quantity = int(b?.quantity, 0, 99);
    try {
      const result = await this.db.$transaction(
        async (tx) => {
          const group = await tx.groupOrder.findUnique({
            where: { id },
            include: { members: true },
          });
          if (!group) throw new NotFoundException();
          if (!groupIsOpen(group.status, group.expiresAt))
            throw new ConflictException("Group is closed");
          const member = group.members.find((m) => m.customerId === customerId);
          if (!member)
            throw new ForbiddenException("Join this group first");
          if (
            !groupCanEditOwnItems(
              group.status,
              group.expiresAt,
              Boolean(member),
            )
          )
            throw new ForbiddenException("Join this group first");
          if (member.readyAt) throw new ConflictException("Member already ready");
          await tx.groupOrder.update({where:{id},data:{revision:{increment:1}}});
          if(b?.unitId!==undefined&&typeof b.unitId!=="string")throw new BadRequestException("Invalid sale unit");
          const requested=(b?.unitId as string|undefined)?.trim()??"";
          if(requested.length>200)throw new BadRequestException("Invalid sale unit");
          let unitId=requested;
          let unavailable:Error|undefined;
          let verifySaleTerms=()=>{};
          const comboId=managedComboId(productId);
          if(comboId!==null){
            if(requested)throw new BadRequestException("Combo does not accept a sale unit");
          }else{
            const product=await tx.product.findFirst({where:{id:productId,active:true,category:{not:"combo"}},
              include:{partnerStore:true,units:{orderBy:[{sortOrder:"asc"},{id:"asc"}]}}});
            verifySaleTerms=()=>assertReviewedSale(product,requested,b?.expectedSaleTerms);
            if(!product)unavailable=new NotFoundException("Product unavailable");
            else if(product.partnerStore&&!partnerStoreIsOpen(product.partnerStore))unavailable=storeClosed();
            const sale=product?resolveSaleUnit(product,requested):null;
            if(!sale&&!unavailable)unavailable=new ConflictException("Group sale unit unavailable");
            // Existing no-unit group rows still mean the advertised default, and are edited in place.
            const legacy=!requested?await tx.groupOrderItem.findUnique({
              where:{memberId_productId_unitId:{memberId:member.id,productId,unitId:""}},
            }):null;
            if(!legacy&&sale)unitId=sale.id;
          }
          const exact={memberId:member.id,productId,unitId};
          const key={memberId_productId_unitId:exact};
          const own=await tx.groupOrderItem.findUnique({where:key});
          if(b?.expectedQuantity!==undefined&&int(b.expectedQuantity,0,99)!==(own?.quantity??0))
            throw new ConflictException("Quantity changed; refresh and retry");
          if(quantity===0){
            if(own){
              const remaining=await tx.groupOrderItem.count({where:{groupId:id,NOT:exact}});
              if(!remaining&&group.members.some(m=>m.readyAt))throw new ConflictException("Cannot empty a group with ready members");
              await tx.groupOrderItem.delete({where:key});
            }
            return {ok:true};
          }
          // A stale group basket is not a reservation. Reductions must still work
          // when stock fell; the last ready and checkout validate the full plan.
          const increasing = quantity > (own?.quantity ?? 0);
          if(increasing&&comboId===null)verifySaleTerms();
          if(increasing&&unavailable)throw unavailable;
          if(increasing&&comboId!==null){
            // HOME and Catalog V1 supply the reviewed terms. Reductions remain legal.
            await assertReviewedCombo(tx,comboId,b?.expectedOfferSignature);
            await ensureComboReference(tx,productId,quantity);
          }
          await tx.groupOrderItem.upsert({where:key,create:{groupId:id,...exact,quantity},update:{quantity}});
          if(increasing)await this.planGroupOrder(tx,id);
          return { ok: true };
        },
        { isolationLevel: "Serializable" },
      );
      await invalidateGroup(this.db,id);
      return result;
    } catch (e) {
      if ((e as { code?: string })?.code === "P2034")
        throw new ConflictException(
          "Group changed while updating; refresh and retry",
        );
      throw e;
    }
  }
  @Post("group-orders/:id/close") async closeGroupOrder(
    @Headers("authorization") h:string,@Param("id") id:string,
  ){
    const customerId=await this.customer(h);
    const group=await this.db.groupOrder.findUnique({where:{id}});
    if(!group)throw new NotFoundException();
    if(group.ownerId!==customerId)throw new ForbiddenException();
    return this.readyGroupOrder(h,id);
  }
  @Post("group-orders/:id/cancel") async cancelGroupOrder(
    @Headers("authorization") h:string,@Param("id") id:string,
  ){
    const customerId=await this.customer(h);
    await this.expireGroup(id);
    await this.groupMutation(async tx=>{
      const group=await tx.groupOrder.findUnique({where:{id}});
      if(!group)throw new NotFoundException();
      if(group.ownerId!==customerId)throw new ForbiddenException();
      if(group.status==="CANCELLED")return;
      if(!await tryGroupCheckoutLock(tx,id,false))throw new ConflictException("Checkout already in progress");
      if(!groupCanCancel(group.status,true,false))
        throw new ConflictException(group.status==="ORDERED"?"Group already ordered":"Group cannot be cancelled");
      // Disbanding drops every member's group basket (nothing moves into personal carts);
      // the owner's personal cart was only copied at creation, so it stays as it was.
      await tx.groupOrderItem.deleteMany({where:{groupId:id}});
      await tx.groupOrder.update({where:{id},data:{status:"CANCELLED",closedAt:new Date(),revision:{increment:1}}});
    });
    await invalidateGroup(this.db,id);
    return this.groupView(id,customerId);
  }
  /** Removes one member and their group items, then re-evaluates the lock (shared by leave and remove). */
  private async dropMember(tx:Prisma.TransactionClient,id:string,members:{id:string;readyAt:Date|null}[],memberId:string){
    await tx.groupOrderItem.deleteMany({where:{memberId}});
    await tx.groupOrderMember.delete({where:{id:memberId}});
    const remaining=members.filter(m=>m.id!==memberId).map(m=>({ready:m.readyAt!==null}));
    let next=groupAfterLeave(remaining,await tx.groupOrderItem.count({where:{groupId:id}}));
    if(next==="lock"){
      // A failed lock must let surviving members correct their cart and ready again.
      try{await this.planGroupOrder(tx,id);}catch(e){if(!(e instanceof ConflictException))throw e;next="reset";}
    }
    if(next==="reset")await tx.groupOrderMember.updateMany({where:{groupId:id},data:{readyAt:null}});
    await tx.groupOrder.update({where:{id},data:{revision:{increment:1},...(next==="lock"?{status:"LOCKED",closedAt:new Date()}:{})}});
  }
  @Delete("group-orders/:id/members/:memberId") async removeGroupMember(
    @Headers("authorization") h:string,@Param("id") id:string,@Param("memberId") memberId:string,
  ){
    const customerId=await this.customer(h);
    await this.expireGroup(id);
    const removed=await this.groupMutation(async tx=>{
      const group=await tx.groupOrder.findUnique({where:{id},include:{members:true}});
      if(!group)throw new NotFoundException();
      if(group.ownerId!==customerId)throw new ForbiddenException();
      const member=group.members.find(m=>m.id===memberId);
      if(!member)return false;
      if(member.customerId===group.ownerId)throw new ConflictException("The owner cannot be removed; cancel the group instead");
      if(!groupIsOpen(group.status,group.expiresAt))throw new ConflictException("Group is closed");
      await this.dropMember(tx,id,group.members,member.id);
      return true;
    });
    if(removed)await invalidateGroup(this.db,id);
    return this.groupView(id,customerId);
  }
  @Post("group-orders/:id/leave") async leaveGroupOrder(
    @Headers("authorization") h:string,@Param("id") id:string,
  ){
    const customerId=await this.customer(h);
    await this.expireGroup(id);
    const left=await this.groupMutation(async tx=>{
      const group=await tx.groupOrder.findUnique({where:{id},include:{members:true}});
      if(!group)throw new NotFoundException();
      const member=group.members.find(m=>m.customerId===customerId);
      if(!member)return false;
      if(group.ownerId===customerId)throw new ConflictException("Owner cannot leave; cancel the group instead");
      if(!groupCanLeave(group.status,group.expiresAt,false))throw new ConflictException("Group is closed");
      await this.dropMember(tx,id,group.members,member.id);
      return true;
    });
    if(left)await invalidateGroup(this.db,id);
    return {ok:true,left};
  }
  @Post("group-orders/:id/extend") async extendGroupOrder(
    @Headers("authorization") h:string,@Param("id") id:string,@Body() b:any,
  ){
    const customerId=await this.customer(h),minutes=int(b?.minutes??30,15,60);
    if(![15,30,60].includes(minutes))throw new BadRequestException("Invalid duration");
    await this.groupMutation(async tx=>{
      const group=await tx.groupOrder.findUnique({where:{id}});
      if(!group)throw new NotFoundException();
      if(group.ownerId!==customerId)throw new ForbiddenException();
      if(!groupIsOpen(group.status,group.expiresAt))throw new ConflictException("Group cannot be extended");
      await tx.groupOrder.update({where:{id},data:{expiresAt:new Date(group.expiresAt.getTime()+minutes*60000),revision:{increment:1}}});
    });
    await invalidateGroup(this.db,id);
    return this.groupView(id,customerId);
  }
  // V1 opts in after a failed review/checkout. Recheck in a separate serializable
  // transaction: no stock/payment writes from a rejected checkout may survive.
  private async reopenGroupForStock(id:string,customerId:string,revision:number|undefined,error:unknown){
    const unavailable=(e:unknown)=>{
      if(!(e instanceof ConflictException))return false;
      const response=e.getResponse();
      return (typeof response==='object'&&response!==null&&['INSUFFICIENT_STOCK','STORE_CLOSED'].includes((response as {code?:string}).code??''))||
        ['A product is unavailable','Group sale unit unavailable','Combo unavailable','Combo unavailable or insufficient stock'].includes(e.message);
    };
    if(revision===undefined||!unavailable(error))return false;
    try{
      const reopened=await this.groupMutation(async tx=>{
        if(!await tryGroupCheckoutLock(tx,id,false))return false;
        const current=await tx.groupOrder.findUnique({where:{id}});
        if(!current||current.ownerId!==customerId||current.status!=='LOCKED'||current.orderId||current.revision!==revision)return false;
        try{await this.planGroupOrder(tx,id);return false;}
        catch(e){if(!unavailable(e))return false;}
        await tx.groupOrderMember.updateMany({where:{groupId:id},data:{readyAt:null}});
        await tx.groupOrder.update({where:{id},data:{status:'OPEN',closedAt:null,revision:{increment:1},
          expiresAt:new Date(Math.max(current.expiresAt.getTime(),Date.now()+15*60000))}});
        return true;
      });
      if(reopened)await invalidateGroup(this.db,id);
      return reopened;
    }catch(e){if(e instanceof ConflictException)return false;throw e;}
  }
  private groupStockReopened(){
    return new ConflictException({code:'GROUP_STOCK_REOPENED',message:'Có món không còn đủ hàng, ngừng bán hoặc gian hàng đang tạm nghỉ/ngoài giờ mở bán. Nhóm đã mở lại; từng thành viên cần kiểm tra và chốt món lại.'});
  }
  @Post("group-orders/:id/quote") async quoteGroupOrder(
    @Headers("authorization") h: string,
    @Param("id") id: string,
    @Body() b: any,
  ) {
    const customerId=await this.customer(h);
    if(prepaidPreference(b)===true)throw new BadRequestException('Thẻ trả trước chỉ dùng cho đơn cá nhân.');
    let revision:number|undefined;
    try{return await this.db.$transaction(async tx=>{
      const group=await tx.groupOrder.findUnique({where:{id},select:{ownerId:true,status:true,revision:true}});
      if(!group)throw new NotFoundException();
      if(group.ownerId!==customerId)throw new ForbiddenException();
      if(!groupCanCheckout(group.status,true))throw new ConflictException("Close the group before checkout");
      revision=group.revision;
      const plan=await this.planGroupOrder(tx,id);
      const seller=await checkoutBySeller(tx,plan,b,customerId,b?.autoVoucher===true);
      const cartLines=plan.selections.map(row=>({id:row.groupItemId,quantity:row.quantity,unitPrice:row.unitPrice,
        unitName:row.unitName??undefined,unitMultiplier:row.unitMultiplier??undefined}));
      const recommendation=b?.includeVoucherRecommendation===true&&seller.voucherEligibleSubtotal>0
        ?(await recommendMerchandiseVoucher(tx,seller.voucherEligibleSubtotal,customerId,seller.voucherAt)).recommendation:null;
      if(recommendation)recommendation.total=seller.totals.total+seller.dopDiscount-recommendation.discount;
      return {...seller.totals,cartLines,...(b?.reopenOnStockConflict===true?{groupRevision:group.revision}:{}),...(b?.includeVoucherRecommendation===true?{voucherRecommendation:recommendation}:{}),voucherEligibleSubtotal:seller.voucherEligibleSubtotal,appliedVoucherCode:seller.promotion?.code??null,sellerOrders:seller.publicGroups,reviewToken:checkoutReviewToken(id,plan,seller.reviewCode,seller.totals)};
    },{isolationLevel:"RepeatableRead"});}
    catch(e){
      if(b?.reopenOnStockConflict===true&&await this.reopenGroupForStock(id,customerId,revision,e))
        throw this.groupStockReopened();
      throw e;
    }
  }
  @Post("group-orders/:id/checkout") async checkoutGroupOrder(
    @Headers("authorization") h: string,
    @Param("id") id: string,
    @Body() b: any,
  ) {
    const customerId = await this.customer(h),
      key = str(b?.key, 100),
      address = str(b?.address, 500),
      phone = str(b?.phone, 30),
      recipient = str(b?.recipient, 200);
    if(prepaidPreference(b)===true)throw new BadRequestException('Thẻ trả trước chỉ dùng cho đơn cá nhân.');
    if (b?.payment !== "cod") throw new BadRequestException("COD only");
    const before=await this.db.groupOrder.findUnique({where:{id},select:{ownerId:true,status:true}});
    if(!before)throw new NotFoundException();
    if(before.ownerId!==customerId)throw new ForbiddenException();
    let locked=false;
    let revision:number|undefined;
    try {
      const result = await this.db.$transaction(
        async (tx) => {
          if(!await tryGroupCheckoutLock(tx,id,true))throw new ConflictException("Checkout already in progress");
          locked=true;
          // An existing dedicated LISTEN connection publishes the start without
          // taking a second Prisma pool slot while this transaction owns the lock.
          this.notificationEvents.groupCheckoutStarted(id);
          const group = await tx.groupOrder.findUnique({
            where: { id }, include: { members: groupHistoryMembers },
          });
          if (!group) throw new NotFoundException();
          if (group.ownerId !== customerId) throw new ForbiddenException();
          if (group.status === "ORDERED" && group.orderId) {
            const done = await tx.order.findUnique({
              where: { id: group.orderId },
              include: customerCheckoutInclude,
            });
            if (done) {
              return {...sanitizeCustomerOrder(done),groupOrder:{id:group.id,name:group.name,ownerId:group.ownerId,inviteCode:group.inviteCode,...groupAllocationFor(group,done)}};
            }
          }
          if (!groupCanCheckout(group.status, group.ownerId === customerId))
            throw new ConflictException("Group must be locked before checkout");
          if(b?.groupRevision!==undefined&&b.groupRevision!==group.revision)
            throw new ConflictException({code:'CHECKOUT_REVIEW_REQUIRED',message:'Nhóm vừa thay đổi. Kiểm tra lại tổng tiền trước khi đặt đơn.'});
          revision=group.revision;
          const checkoutKey = "GROUP:" + id + ":" + key;
          const existing = await tx.order.findUnique({
            where: { customerId_checkoutKey: { customerId, checkoutKey } },
            include: customerCheckoutInclude,
          });
          if (existing) {
            // The order already exists. Retrying an old checkout never clears a later personal cart.
            await tx.groupOrder.update({
              where: { id },
              data: { status: "ORDERED", orderId: existing.id, revision: { increment: 1 } },
            });
            return {...sanitizeCustomerOrder(existing),groupOrder:{id:group.id,name:group.name,ownerId:group.ownerId,inviteCode:group.inviteCode,...groupAllocationFor(group,existing)}};
          }
          assertDeliveryPhone(phone);
          const plan = await this.planGroupOrder(tx, id);
          const seller=await checkoutBySeller(tx,plan,b,customerId);
          const {totals,promotion,reviewCode}=seller;
          if(seller.specs.some(p=>p.managedBySeller)&&typeof b?.reviewToken!=='string')
            throw new ConflictException({code:"CHECKOUT_REVIEW_REQUIRED",message:"Vui lòng kiểm tra phần đơn của từng gian hàng."});
          assertCheckoutReview(b,totals.total,checkoutReviewToken(id,plan,reviewCode,totals));
          const order=await createCustomerOrder(tx,{
            customerId,
            checkoutKey,
            sourceChannel: DOP_APP_ORDER_SOURCE,
            address,phone,recipient,payment:"cod",
            ...totals,
            promotionCode: promotion?.code ?? null,
            promotionKind: promotion?.kind ?? null,
            promotionValue: promotion?.value ?? null,
            promotionDailyAccountGroup: promotion?.dailyAccountGroup ?? null,
            ...(promotion?.dailyAccountGroup?{createdAt:seller.voucherAt}:{}),
            combos: {create:plan.snapshots},
          },plan,seller);
          for (const [comboId, quantity] of plan.managed)
            await tx.combo.update({
              where: { id: comboId },
              data: { quantitySold: { increment: quantity } },
            });
          await reserveInventory(tx, plan.deductions);
          const memberAllocationSnapshot=createGroupMemberSnapshot(group.members,plan.selections,order);
          // Clear only the owner's entire personal cart, once, in the same order transaction.
          // The ORDERED/existing-order retry branches above deliberately never delete cart rows.
          await tx.cartItem.deleteMany({where:{customerId}});
          await tx.groupOrder.update({
            where: { id },
            data: {
              status: "ORDERED",
              revision: { increment: 1 },
              orderId: order.id,
              memberAllocationSnapshot,
              closedAt: new Date(),
            },
          });
          await notifyOrderPlaced(tx, order, group, {managed:seller.specs.some(p=>p.managedBySeller),staff:seller.specs.length===0||seller.specs.some(p=>!p.managedBySeller)});
          return {...sanitizeCustomerOrder(order),groupOrder:{id:group.id,name:group.name,ownerId:group.ownerId,inviteCode:group.inviteCode,...groupAllocationFor({...group,memberAllocationSnapshot},order)}};
        },
        { isolationLevel: "Serializable" },
      );
      return result;
    } catch (e) {
      const code = (e as { code?: string })?.code;
      if (code === "P2002" || code === "P2034") {
        const group = await this.db.groupOrder.findUnique({ where: { id },include:{members:groupHistoryMembers} });
        if (group?.ownerId === customerId && group.orderId) {
          const order = await this.db.order.findUnique({
            where: { id: group.orderId },
            include: customerCheckoutInclude,
          });
          if (order) { return {...sanitizeCustomerOrder(order),groupOrder:{id:group.id,name:group.name,ownerId:group.ownerId,inviteCode:group.inviteCode,...groupAllocationFor(group,order)}}; }
        }
        if (code === "P2034")
          throw new ConflictException("Group changed; retry");
      }
      if(b?.reopenOnStockConflict===true&&await this.reopenGroupForStock(id,customerId,revision,e))
        throw this.groupStockReopened();
      throw e;
    } finally {
      if(locked)await invalidateGroup(this.db,id);
    }
  }
  @Get("orders/rebuy-summary") async rebuySummary(@Headers("authorization") h?: string,@Query("page") page?:unknown,@Query("limit") limit?:unknown) {
    const customerId=await this.customer(h);
    try{customerOrderPage(page,limit??"100");}catch{throw new BadRequestException("Trang lịch sử mua lại không hợp lệ.");}
    return this.db.$transaction(tx=>customerRebuySummary(tx,customerId,page,limit),{isolationLevel:"RepeatableRead"});
  }
  @Get("orders") async orders(@Headers("authorization") h?: string, @Query() query:Record<string,unknown>={}) {
    const customerId=await this.customer(h);
    let options:ReturnType<typeof customerOrderFilter>;
    try{options=customerOrderFilter(query);}catch{throw new BadRequestException("Trang hoặc bộ lọc lịch sử đơn hàng không hợp lệ.");}
    return this.db.$transaction(async tx=>{
      const exact=options.id||options.checkoutKey;
      const selection=exact?null:await customerOrderIds(tx,customerId,options);
      const rows = await tx.order.findMany({
        where: {customerId,...(options.id?{id:options.id}:options.checkoutKey?{checkoutKey:options.checkoutKey}:{id:{in:selection!.ids}})},
        take:exact?1:options.take,
        include: {
          items: true,
          combos: true,
          sellerOrders: customerCheckoutInclude.sellerOrders,
          groupOrder:{select:{id:true,name:true,ownerId:true,inviteCode:true,memberAllocationSnapshot:true,members:groupHistoryMembers}},
        },
        orderBy: [{ createdAt: options.sort==='old'?'asc':'desc' }, { id: options.sort==='old'?'asc':'desc' }],
      });
      const items=rows.map(row=>{
        const group=row.groupOrder;
        return showPersonalOrder({...row,groupOrder:group?{id:group.id,name:group.name,ownerId:group.ownerId,inviteCode:group.inviteCode,...groupAllocationFor(group,row)}:null});
      });
      if(!options.meta)return items;
      const groups=await tx.order.groupBy({by:['status'],where:{customerId},_count:{_all:true}});
      const counts=customerOrderCounts(groups.map(g=>({status:g.status,count:g._count._all})));
      return {items,total:selection?.total??items.length,counts,activeCount:counts.active??0};
    },{isolationLevel:"RepeatableRead"});
  }
  private async guestPlan(tx: Prisma.TransactionClient, input: unknown) {
    const rows=guestLines(input);
    const products=await tx.product.findMany({where:{id:{in:rows.filter(r=>managedComboId(r.productId)===null).map(r=>r.productId)}},
      include:{partnerStore:true,units:true}});
    const map=new Map(products.map(p=>[p.id,p]));
    if(rows.some(r=>managedComboId(r.productId)!==null&&r.unitId))throw productUnavailable();
    const plan=await this.planCartRows(tx,rows.map(r=>({...r,product:map.get(r.productId)??null})));
    // Linked stores operate their own fulfillment; DOP pickup/delivery must never
    // claim to fulfill a partner's items. Sign-in preserves their existing flow.
    const partner=await tx.product.findFirst({where:{id:{in:[...plan.deductions.keys()]},partnerStoreId:{not:null}},select:{id:true}});
    if(partner)throw new BadRequestException({code:'GUEST_PARTNER_LOGIN',message:'Món của gian hàng liên kết cần đăng nhập để đặt hàng.'});
    if(plan.subtotal>2000000000)throw new BadRequestException('Giá trị đơn đặt nhanh vượt giới hạn.');
    const totals=quote(plan.subtotal,null);
    const items=rows.map(row=>{
      const combo=managedComboId(row.productId);
      const snapshot=combo!==null?plan.snapshots.find(c=>c.comboId===combo):undefined;
      const product=map.get(row.productId);
      const unit=product?resolveSaleUnit(product,row.unitId):null;
      return {...row,name:snapshot?.name??product?.name??row.productId,unitName:snapshot?'Combo':unit?.name??'',unitPrice:snapshot?.unitPrice??unit?.price??0};
    });
    return {plan,totals,items};
  }

  @Post("guest/quote") async guestQuote(@Body() b:any) {
    const key=guestKey(b?.key);
    if(b?.code || b?.autoVoucher === true || Object.keys(b?.sellerVoucherCodes ?? {}).length) voucherError("VOUCHER_LOGIN_REQUIRED","Đăng nhập để sử dụng mã ưu đãi.");
    return this.db.$transaction(async tx=>{
      const {plan,totals,items}=await this.guestPlan(tx,b?.lines);
      const recoveryId=guestIdentity(key).id.slice(GUEST_CUSTOMER_PREFIX.length);
      return {...totals,items,recoveryId,recoveryProof:guestRecoveryProof(recoveryId),reviewToken:checkoutReviewToken(key,plan,null,totals)};
    },{isolationLevel:"RepeatableRead"});
  }

  // Read-only status via the existing opaque capability in POST body (never URL,
  // never returned). Guests cannot look up another order by public receipt code.
  @Post("guest/status") async guestStatus(@Body() b:any) {
    const key=guestKey(b?.key),guest=guestIdentity(key);
    const order=await this.db.order.findUnique({
      where:{customerId_checkoutKey:{customerId:guest.id,checkoutKey:key}},
      select:{id:true,status:true,address:true,total:true,createdAt:true},
    });
    if(!order)throw new NotFoundException('Không tìm thấy đơn đặt nhanh.');
    const minutes=guestExpiryMinutes();
    return {...guestReceipt(order),expiresAt:order.status==='pending'&&minutes?new Date(+order.createdAt+minutes*60_000):null};
  }

  // Shared browser recovery uses a digest, not the secret checkout capability.
  // An explicit abandon only fences an unrecorded attempt; it never cancels an order.
  @Post("guest/reconcile") async reconcileGuest(@Body() b:any){
    if(typeof b?.recoveryId!=='string'||! /^[0-9a-f]{64}$/.test(b.recoveryId)||!validGuestRecoveryProof(b.recoveryId,b.recoveryProof))
      throw new BadRequestException('Mã đối soát không hợp lệ.');
    const id=GUEST_CUSTOMER_PREFIX+b.recoveryId;
    const fence={customerId_requestId:{customerId:id,requestId:'guest-attempt-abandoned-v1'}};
    for(let i=0;i<4;i++){
      try{return await this.db.$transaction(async tx=>{
        if(b.abandon===true)await tx.customer.upsert({where:{id},create:{id,email:id+'@dopmart.invalid',name:'Khách đặt nhanh'},update:{}});
        const order=await tx.order.findFirst({where:{customerId:id},select:{status:true}});
        if(order)return {outcome:order.status==='cancelled'?'retained':'consumed'};
        if(await tx.cartRebuy.findUnique({where:fence}))return {outcome:'retained'};
        if(b.abandon!==true)return {outcome:'pending'};
        await tx.cartRebuy.create({data:{customerId:id,requestId:'guest-attempt-abandoned-v1',requestHash:'guest-reconcile-abandoned-v1'}});
        return {outcome:'retained'};
      },{isolationLevel:'Serializable'});}
      catch(error){
        const code=(error as {code?:string})?.code;
        if((code!=='P2034'&&code!=='P2002')||i===3)throw error;
      }
    }
  }
  @Post("guest/checkout") async guestCheckout(@Body() b:any) {
    const key=guestKey(b?.key);
    // The 256-bit capability is never returned or stored in plaintext. The same key
    // replays a completed order without exposing address, phone, or another user's order.
    const guest=guestIdentity(key);
    const where={customerId_checkoutKey:{customerId:guest.id,checkoutKey:key}};
    const existing=()=>this.db.order.findUnique({where,select:{id:true,total:true,status:true,address:true}});
    const prior=await existing();
    if(prior)return guestReceipt(prior);
    if(b?.code || b?.autoVoucher === true || Object.keys(b?.sellerVoucherCodes ?? {}).length) voucherError("VOUCHER_LOGIN_REQUIRED","Đăng nhập để sử dụng mã ưu đãi.");
    const delivery=guestDelivery(b?.delivery);
    try{
      return await this.db.$transaction(async tx=>{
        const prior=await tx.order.findUnique({where,select:{id:true,total:true,status:true,address:true}});
        if(prior)return guestReceipt(prior);
        const identity=await tx.customer.upsert({where:{id:guest.id},create:guest,update:{}});
        if(identity.email!==guest.email||identity.passwordHash)throw new ConflictException('Không thể tiếp nhận đơn đặt nhanh.');
        if(await tx.cartRebuy.findUnique({where:{customerId_requestId:{customerId:guest.id,requestId:'guest-attempt-abandoned-v1'}}}))
          throw new ConflictException({code:'GUEST_RECONCILED',message:'Lần đặt trước đã được đối soát và giữ lại giỏ. Vui lòng kiểm tra giỏ.'});
        const {plan,totals}=await this.guestPlan(tx,b?.lines);
        if(typeof b?.reviewToken!=='string')throw new ConflictException({code:'CHECKOUT_REVIEW_REQUIRED',message:'Vui lòng kiểm tra lại đơn hàng.'});
        assertCheckoutReview(b,totals.total,checkoutReviewToken(key,plan,null,totals));
        // Cap new *pending* guest holds across all replicas. These predicate reads
        // and the new order/items write are in the same Serializable transaction;
        // conflicting concurrent attempts fail with P2034 and cannot overbook.
        // The prior-order return above deliberately precedes this policy.
        const pendingWhere={status:'pending',customerId:{startsWith:'dop-guest-order-'}};
        const pendingOrders=await tx.order.count({where:pendingWhere});
        const [{units:pendingUnits}]=await tx.$queryRaw<{units:bigint}[]>`
          SELECT COALESCE(SUM(i.quantity::bigint * COALESCE(i."unitMultiplier",1)),0)::bigint AS units
          FROM "OrderItem" i JOIN "Order" o ON i."orderId"=o.id
          WHERE o.status='pending' AND o."customerId" LIKE 'dop-guest-order-%'
        `;
        const nextUnits=[...plan.deductions.values()].reduce((sum,qty)=>sum+qty,0);
        if(!guestPendingAllowed(guestPendingPolicy(),pendingOrders,pendingUnits,nextUnits))
          throw new HttpException({code:'GUEST_PENDING_LIMIT',message:'Đặt nhanh đang đạt giới hạn tiếp nhận. Bạn có thể đăng nhập hoặc thử lại sau khi DOP xử lý các đơn đang chờ.'},HttpStatus.TOO_MANY_REQUESTS);
        const order=await tx.order.create({data:{
          customerId:guest.id,checkoutKey:key,sourceChannel:DOP_APP_ORDER_SOURCE,
          recipient:delivery.recipient,phone:delivery.phone,address:delivery.address,payment:'cod',
          ...totals,items:{create:plan.lines},combos:{create:plan.snapshots},
        }});
        for(const [id,qty] of plan.managed)await tx.combo.update({where:{id},data:{quantitySold:{increment:qty}}});
        await reserveInventory(tx,plan.deductions);
        await notifyOrderPlaced(tx,order);
        return guestReceipt(order);
      },{isolationLevel:"Serializable"});
    }catch(e){
      const code=(e as {code?:string})?.code;
      if(code==='P2002'||code==='P2034'){
        const prior=await existing();if(prior)return guestReceipt(prior);
        throw new ConflictException({code:'CHECKOUT_REVIEW_REQUIRED',message:'Đơn hàng đã thay đổi. Vui lòng thử lại.'});
      }
      throw e;
    }
  }

  @Post("checkout") async checkout(
    @Headers("authorization") h: string,
    @Body() b: any,
  ) {
    const customerId = await this.customer(h),
      key = str(b?.key, 100),
      address = str(b?.address, 500),
      phone = str(b?.phone, 30),
      recipient = str(b?.recipient, 200);
    if (b?.payment !== "cod") throw new BadRequestException("COD only");
    const preference=prepaidPreference(b);
    try {
      return await this.db.$transaction(
        async (tx) => {
          const existing = await tx.order.findUnique({
            where: { customerId_checkoutKey: { customerId, checkoutKey: key } },
            include: customerCheckoutInclude,
          });
          if (existing) return showPersonalOrder(existing);
          assertDeliveryPhone(phone);
          const plan = await this.planOrder(tx, customerId, b);
          const seller=await checkoutBySeller(tx,plan,b,customerId);
          const {totals,promotion}=seller;
          const credit=preference===undefined?undefined:await preparePrepaid(tx,customerId,seller.prepaidEligible,preference,seller.prepaidFullPriceEligible);
          const applied=credit?.applied??0, amountDue=totals.total-applied;
          if(preference===true&&applied===0)throw new BadRequestException({code:"PREPAID_NO_ELIGIBLE",message:"Không có số dư Gift phù hợp với món trong đơn. Chọn COD và kiểm tra lại ưu đãi."});
          if(credit&&(typeof b?.reviewToken!=='string'||b.expectedPrepaidAmount!==applied||b.expectedAmountDue!==amountDue))
            throw prepaidReviewRequired();
          if(seller.specs.some(p=>p.managedBySeller)&&typeof b?.reviewToken!=='string')
            throw new ConflictException({code:"CHECKOUT_REVIEW_REQUIRED",message:"Vui lòng kiểm tra phần đơn của từng gian hàng."});
          assertCheckoutReview(b,totals.total,personalReviewToken(customerId,plan,seller,credit));
          const order=await createCustomerOrder(tx,{
            customerId,
            checkoutKey: key,
            sourceChannel: DOP_APP_ORDER_SOURCE,
            address,phone,recipient,payment:applied>0&&amountDue===0?"prepaid":"cod",
            prepaidAmount:applied,
            ...totals,
            promotionCode: promotion?.code ?? null,
            promotionKind: promotion?.kind ?? null,
            promotionValue: promotion?.value ?? null,
            promotionDailyAccountGroup: promotion?.dailyAccountGroup ?? null,
            ...(promotion?.dailyAccountGroup?{createdAt:seller.voucherAt}:{}),
            combos: {create:plan.snapshots},
          },plan,seller);
          if(credit?.applied)await debitPrepaid(tx,customerId,order.id,credit.debits);
          for (const [id, qty] of plan.managed)
            await tx.combo.update({
              where: { id },
              data: { quantitySold: { increment: qty } },
            });
          await reserveInventory(tx, plan.deductions);
          for (const i of plan.cart) {
            await tx.cartItem.deleteMany({
              where: {
                customerId,
                productId: i.productId,
                unitId: i.unitId ?? "",
              },
            });
          }
          await notifyOrderPlaced(tx, order, null, {managed:seller.specs.some(p=>p.managedBySeller),staff:seller.specs.length===0||seller.specs.some(p=>!p.managedBySeller)});
          return showPersonalOrder(order);
        },
        { isolationLevel: "Serializable" },
      );
    } catch (e) {
      const code = (e as { code?: string })?.code;
      if (code === "P2002" || code === "P2034") {
        const existing = await this.db.order.findUnique({
          where: { customerId_checkoutKey: { customerId, checkoutKey: key } },
          include: customerCheckoutInclude,
        });
        if (existing) return showPersonalOrder(existing);
        if (code === "P2034")
          throw new ConflictException("Cart changed; retry");
      }
      throw e;
    }
  }
}
async function assertDailyVoucherActivation(tx:Prisma.TransactionClient,p:DailyVoucherPolicy & {active:boolean},code:string){
  if(!p.dailyAccountGroup||!p.active)return;
  if(!dailyVoucherConfigurationValid(p)) throw new BadRequestException({code:"VOUCHER_CAMPAIGN_CONFIGURATION",
    message:"Mã khai trương cần giới hạn lượt > 0 và lịch đủ 3 ngày, bắt đầu/kết thúc lúc 00:00 giờ Việt Nam."});
  const conflict=await tx.promotion.findFirst({where:{code:{not:code},dailyAccountGroup:p.dailyAccountGroup,active:true,
    OR:[{startsAt:null},{endsAt:null},{startsAt:{not:p.startsAt}},{endsAt:{not:p.endsAt}}]},select:{code:true}});
  if(conflict)throw new ConflictException({code:"VOUCHER_CAMPAIGN_WINDOW",
    message:"Các mã cùng chương trình khai trương phải dùng chung lịch 3 ngày. Kiểm tra mã "+conflict.code+"."});
}
const promotionChanged=()=>new ConflictException({code:"PROMOTION_CHANGED",message:"Mã đã thay đổi ở phiên khác. Tải lại mã trước khi sửa tiếp."});
function rethrowPromotionConflict(error:unknown):never{
  if((error as {code?:string})?.code==="P2034")throw promotionChanged();
  throw error;
}

@Controller("admin")
@UseGuards(StaffGuard)
export class CommerceAdminController {
  constructor(private db: PrismaService, private notificationEvents: NotificationEvents, private auth: AuthService) {}
  @Get("notifications") @RequireRoles(...sales) async notifications(@Req() req: { staff: { id: string; role: string } }) {
    return staffInbox(this.db, req.staff.id, req.staff.role);
  }
  @Sse("notifications/events")
  @Header("X-Accel-Buffering", "no")
  @RequireRoles(...sales, "WAREHOUSE_STAFF")
  notificationStream(@Req() req: { staff: { id: string; role: string } }, @Headers("authorization") h?: string) {
    const { id, role } = req.staff;
    return this.notificationEvents.stream({
      type: "staff", id, inbox: sales.includes(role), dashboard: adminDashboardScopes(role),
    }, async () => {
      const staff = await this.auth.session(h);
      return staff.id === id && staff.role === role;
    });
  }
  @Patch("notifications/:id/read") @RequireRoles(...sales) async readNotification(
    @Req() req: { staff: { id: string; role: string } }, @Param("id") id: string,
  ) {
    return readStaffNotifications(this.db, req.staff.id, req.staff.role, str(id, 200));
  }
  @Post("notifications/read-all") @RequireRoles(...sales) async readAllNotifications(@Req() req: { staff: { id: string; role: string } }) {
    return readStaffNotifications(this.db, req.staff.id, req.staff.role);
  }
  @Get("orders") @RequireRoles(...sales) async orders() {
    // Keep the existing latest-orders contract for Dashboard and prior consumers.
    return this.withOrderHistory(this.db, await this.db.order.findMany({
      where: dopOrderScope, include: adminOrderIncludes,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 100,
    }));
  }
  @Get("orders/worklist") @RequireRoles(...sales) async orderWorklist(@Query() query: Record<string, unknown>) {
    return this.db.$transaction(async tx => {
      const result = await loadAdminOrderWorklist(tx, query);
      return { ...result, rows: await this.withOrderHistory(tx, result.rows) };
    }, { isolationLevel: "RepeatableRead" });
  }
  @Get("orders/:id") @RequireRoles(...sales) async orderDetails(@Param("id") id: string) {
    return this.db.$transaction(async tx => {
      const order = await tx.order.findFirst({ where: { id, ...dopOrderScope }, include: adminOrderIncludes });
      if (!order) throw new NotFoundException();
      return (await this.withOrderHistory(tx, [order]))[0];
    }, { isolationLevel: "RepeatableRead" });
  }
  private async withOrderHistory(tx: Prisma.TransactionClient, orders: AdminOrderRecord[]) {
    const statuses = ["confirmed", "shipping", "completed", "cancelled"];
    const actions = orders.flatMap((o) =>
      [...statuses.map((status) => "ORDER:" + o.id + ":" + status), "GUEST_ORDER_EXPIRED:" + o.id],
    );
    const logs = actions.length
      ? await tx.auditLog.findMany({
          where: { action: { in: actions } },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          select: { id: true, action: true, staffId: true, createdAt: true },
        })
      : [];
    const staffIds = [
      ...new Set(logs.flatMap((log) => (log.staffId ? [log.staffId] : []))),
    ];
    const staff = staffIds.length
      ? await tx.staff.findMany({
          where: { id: { in: staffIds } },
          select: { id: true, name: true },
        })
      : [];
    const names = new Map(staff.map((s) => [s.id, s.name]));
    const histories = new Map<
      string,
      {
        id: string;
        status: string;
        staffId: string | null;
        staffName: string | null;
        createdAt: Date;
      }[]
    >();
    const expiredGuests=new Set(logs.filter(log=>log.action.startsWith("GUEST_ORDER_EXPIRED:")).map(log=>log.action.slice("GUEST_ORDER_EXPIRED:".length)));
    for (const log of logs) {
      if(!log.action.startsWith("ORDER:"))continue;
      const last = log.action.lastIndexOf(":");
      const orderId = log.action.slice(6, last);
      const history = histories.get(orderId) ?? [];
      history.push({
        id: log.id,
        status: log.action.slice(last + 1),
        staffId: log.staffId,
        staffName: log.staffId ? (names.get(log.staffId) ?? null)
          : log.action.endsWith(":cancelled")&&expiredGuests.has(orderId)?"Hệ thống · hết thời gian chờ":null,
        createdAt: log.createdAt,
      });
      histories.set(orderId, history);
    }
    return orders.map(({ groupOrder, sourceChannel, items, sellerOrders, ...order }) => {
      const parts=sellerOrders.filter(p=>!p.managedBySeller);
      const ids=new Set(parts.map(p=>p.id));
      const ops=sellerOrders.length ? {
        status:combinedSellerStatus(parts.map(p=>p.status)),
        completedAt:parts.map(p=>p.completedAt).filter((d):d is Date=>!!d).sort((a,b)=>+b-+a)[0]??null,
        subtotal:parts.reduce((n,p)=>n+p.subtotal,0),
        shippingFee:parts.reduce((n,p)=>n+p.shippingFee,0),
        discount:parts.reduce((n,p)=>n+p.discount,0),
        merchandiseDiscount:parts.reduce((n,p)=>n+p.discount,0),
        shippingDiscount:0,
        total:parts.reduce((n,p)=>n+p.total,0),
      }: {};
      return {
      ...order,...ops,
      amountDue: (('status' in ops?ops.status:order.status)==='cancelled')
        ?0:Math.max(0,(ops.total??order.total)-order.prepaidAmount),
      partialFulfillment:sellerOrders.some(p=>p.managedBySeller),
      guestFulfillment:isGuestCustomer(order.customerId)?(order.address===GUEST_PICKUP_ADDRESS?"pickup":"delivery"):null,
      items: items.filter(item=>!sellerOrders.length||ids.has(item.sellerOrderId??'')).map(({ product, ...item }) => ({
        ...item,
        imagePath: orderItemImage({ ...item, product }),
        partnerStore: product?.partnerStore ?? null,
      })),
      // A persisted checkout source or a legacy linked room proves an app sale.
      channel: sourceChannel === DOP_APP_ORDER_SOURCE || (sourceChannel === null && groupOrder) ? "DOP App" : null,
      groupOrder: adminGroupPacking(groupOrder, sellerOrders),
      statusHistory: histories.get(order.id) ?? [],
    };});
  }
  @Patch("orders/:id") @RequireRoles(...sales) async status(
    @Param("id") id: string,
    @Body() b: any,
    @Req() req: any,
  ) {
    const expectedStatus = b?.expectedStatus;
    if (expectedStatus !== undefined && !["pending", "confirmed", "shipping", "completed", "cancelled"].includes(expectedStatus)) {
      throw new BadRequestException("Trạng thái được đối chiếu không hợp lệ");
    }
    const orderChanged = () => new ConflictException({
      code: "ORDER_STATE_CHANGED",
      message: "Trạng thái đơn vừa thay đổi. Hãy kiểm tra lại trước khi thao tác.",
    });
    const result = await this.db.$transaction(
      async (tx) => {
        const o = await tx.order.findUnique({
          where: { id },
          include: { items: true, combos: true, sellerOrders:{include:{items:true}} },
        });
        if (!o) throw new NotFoundException();
        const status = str(b?.status);
        if(o.sellerOrders.length) {
          const parts=o.sellerOrders.filter(p=>!p.managedBySeller);
          if(!parts.length)throw new NotFoundException('Đơn do gian hàng tự giao.');
          const staffStatus=combinedSellerStatus(parts.map(p=>p.status));
          if(expectedStatus!==undefined&&expectedStatus!==staffStatus)throw orderChanged();
          for(const part of parts) await advanceSellerOrder(tx,part,status,{staffId:req.staff.id},false);
          const staffLines=parts.flatMap(part=>part.items);
          if(status==='cancelled'){
            await releaseReservedInventory(tx,staffLines);
            if(parts.some(part=>part.partnerStoreId===null))await refundPrepaid(tx,o.id,o.prepaidAmount);
          }
          if(status==='completed')await deliverReservedInventory(tx,staffLines,id,req.staff.id);
          if(status==='cancelled') await restoreOrderComboQuota(tx,o.combos);
          await tx.auditLog.create({data:{staffId:req.staff.id,action:"ORDER:"+id+":"+status}});
          const event=status==='shipping'||status==='cancelled' ? {kind:status,sellerName:'DOP Mart'} as const : undefined;
          return {ok:true,groupId:await refreshParentOrder(tx,id,event)};
        }
        const pickup=isGuestCustomer(o.customerId)&&o.address===GUEST_PICKUP_ADDRESS;
        const allowed=pickup&&o.status==='confirmed'?(status==='completed'||status==='cancelled'):transition(o.status,status);
        if ((expectedStatus !== undefined && o.status !== expectedStatus) || !allowed)
          throw orderChanged();
        const r = await tx.order.updateMany({
          where: { id, status: o.status },
          data: status === "completed" ? { status, completedAt: new Date() } : { status },
        });
        if (r.count !== 1) throw orderChanged();
        if (status === "cancelled") await restoreOrderComboQuota(tx,o.combos);
        if (status === "cancelled"){
          await releaseReservedInventory(tx, o.items);
          await refundPrepaid(tx,o.id,o.prepaidAmount);
        }
        if (status === "completed")
          await deliverReservedInventory(tx, o.items, id, req.staff.id);
        await tx.auditLog.create({
          data: { staffId: req.staff.id, action: "ORDER:" + id + ":" + status },
        });
        const group = await tx.groupOrder.findUnique({
          where: { orderId: id },
          select: { id: true, inviteCode: true, members: { select: { customerId: true } } },
        });
        if (group) await tx.groupOrder.update({ where: { id: group.id }, data: { revision: { increment: 1 } } });
        await notifyOrderStatus(tx, o, status, group);
        if (status === "completed") await publishDashboardChanges(tx, "orders", "stock", "finance");
        else if (status === "cancelled") await publishDashboardChanges(tx, "orders", "stock");
        else await publishDashboardChanges(tx, "orders");
        return { ok: true, groupId:group?.id };
      },
      { isolationLevel: "Serializable" },
    ).catch(error => {
      if ((error as { code?: string })?.code === "P2034") throw orderChanged();
      throw error;
    });
    if(result.groupId)await invalidateGroup(this.db,result.groupId);
    return {ok:true};
  }
  @Get("promotions") @RequireRoles(...managers) async promotions() {
    return this.db.$transaction(async tx => {
      const rows = await tx.promotion.findMany();
      const usage = await tx.order.groupBy({
        by:["promotionCode"], orderBy:{promotionCode:"asc"},
        where:{...effectivePromotionUsage,promotionCode:{not:null}}, _count:{_all:true},
      });
      const usedCount = new Map(usage.map(row=>[row.promotionCode,row._count._all]));
      return rows.map(row=>({...row,usedCount:usedCount.get(row.code)??0}));
    }, {isolationLevel:"RepeatableRead"});
  }
  @Patch("promotions/:code") @RequireRoles(...managers) async patchPromotion(
    @Param("code") raw: string,
    @Body() body: any,
    @Req() req: any,
  ) {
    const code = str(raw, 50).toUpperCase();
    const changes = body?.changes;
    const fields = ["kind", "value", "minimum", "quantityLimit", "accountLimit", "active", "startsAt", "endsAt"] as const;
    if (!changes || typeof changes !== "object" || Array.isArray(changes) ||
        !Object.keys(changes).length || Object.keys(changes).some(key => !fields.some(field => field === key)))
      throw new BadRequestException("Thay đổi voucher không hợp lệ.");
    const stale = promotionChanged;
    return this.db.$transaction(async tx => {
      const current = await tx.promotion.findUnique({ where: { code } });
      if (!current) throw new NotFoundException("Không tìm thấy mã giảm giá.");
      const {id, kind, value, minimum, quantityLimit, accountLimit, active, startsAt, endsAt} = current;
      const terms = {kind, value, minimum, quantityLimit, accountLimit, active, startsAt, endsAt};
      const changed = (key: typeof fields[number]) => Object.prototype.hasOwnProperty.call(changes, key);
      if (body.id !== id || fields.some(key => (key!=="accountLimit"||changed(key)||body.expected?.[key]!==undefined)&&body.expected?.[key] !==
          (terms[key] instanceof Date ? (terms[key] as Date).toISOString() : terms[key]))) throw stale();
      const merged = { ...terms, ...changes };
      if (!["fixed", "percent", "shipping"].includes(merged.kind) || typeof merged.active !== "boolean")
        throw new BadRequestException("Loại mã hoặc trạng thái không hợp lệ.");
      int(merged.value, 1, merged.kind === "percent" ? 100 : 100000000);
      int(merged.minimum);
      int(merged.quantityLimit);
      int(merged.accountLimit,0,100000000);
      if (merged.kind === "shipping" && merged.active)
        throw new BadRequestException({code:"VOUCHER_NO_BENEFIT",message:"Giao nội bộ đã miễn phí. Không thể bật mã giảm phí vận chuyển."});
      function dateField(key: "startsAt" | "endsAt") {
        if (!changed(key)) return terms[key];
        if (changes[key] === null) return null;
        const iso = str(changes[key]);
        const date = new Date(iso);
        if (!Number.isFinite(+date) || date.toISOString() !== iso)
          throw new BadRequestException("Thời gian khuyến mãi không hợp lệ.");
        return date;
      }
      const start = dateField("startsAt"), end = dateField("endsAt");
      if (start && end && start >= end) throw new BadRequestException("Thời gian kết thúc phải sau thời gian bắt đầu.");
      const normalized = { ...merged, startsAt: start, endsAt: end };
      await assertDailyVoucherActivation(tx,{...normalized,dailyAccountGroup:current.dailyAccountGroup},code);
      const updated = await tx.promotion.updateMany({
        where: { id, code, ...terms },
        data: Object.fromEntries(fields.filter(changed).map(key => [key, normalized[key]])),
      });
      if (updated.count !== 1) throw stale();
      await tx.auditLog.create({ data: { staffId: req.staff.id, action: "PROMOTION:" + code } });
      // Checkout and cancellation can change usage while the admin form is open.
      const usedCount = await tx.order.count({ where: { promotionCode: code, ...effectivePromotionUsage } });
      return { id, code, ...normalized, dailyAccountGroup:current.dailyAccountGroup, usedCount };
    },{isolationLevel:"Serializable"}).catch(rethrowPromotionConflict);
  }
  @Post("promotions") @RequireRoles(...managers) async createPromotion(@Body() body: any, @Req() req: any) {
    const raw = str(body?.code, 50);
    if (!/^[A-Za-z0-9_-]{1,50}$/.test(raw))
      throw new BadRequestException("Mã chỉ gồm chữ cái A-Z, số, gạch ngang và gạch dưới.");
    if (!["fixed", "percent"].includes(body?.kind))
      throw new BadRequestException("Chọn giảm theo phần trăm hoặc số tiền.");
    return this.writePromotion(raw, body, req, true);
  }
  @Put("promotions/:code") @RequireRoles(...managers) async promotion(
    @Param("code") raw: string,
    @Body() b: any,
    @Req() req: any,
  ) {
    return this.writePromotion(raw, b, req, false);
  }
  private async writePromotion(raw: string, b: any, req: any, createOnly: boolean) {
    if(b?.dailyAccountGroup!==undefined)throw new BadRequestException("Không thể sửa quy tắc nhóm voucher.");
    const code = str(raw, 50).toUpperCase(),
      kind = str(b?.kind),
      value = int(b?.value, 1, kind === "percent" ? 100 : 100000000),
      minimum = int(b?.minimum),
      quantityLimit = b?.quantityLimit === undefined ? undefined : int(b.quantityLimit, 0, 100000000);
    if (
      !["fixed", "percent", "shipping"].includes(kind) ||
      typeof b.active !== "boolean"
    )
      throw new BadRequestException();
    if (kind === "shipping" && b.active)
      throw new BadRequestException({code:"VOUCHER_NO_BENEFIT",message:"Giao nội bộ đã miễn phí. Không thể bật mã giảm phí vận chuyển."});
    const startsAt = b.startsAt ? new Date(str(b.startsAt)) : null,
      endsAt = b.endsAt ? new Date(str(b.endsAt)) : null;
    if (
      (startsAt && !Number.isFinite(+startsAt)) ||
      (endsAt && !Number.isFinite(+endsAt)) ||
      (startsAt && endsAt && startsAt >= endsAt)
    )
      throw new BadRequestException("Invalid dates");
    const data = {
      kind,
      value,
      minimum,
      ...(quantityLimit === undefined ? {} : { quantityLimit }),
      ...(b.accountLimit===undefined?{}:{accountLimit:int(b.accountLimit,0,100000000)}),
      active: b.active as boolean,
      startsAt,
      endsAt,
    };
    return this.db.$transaction(async (tx) => {
      const create = { code, ...data, quantityLimit: quantityLimit ?? 0 };
      const current=await tx.promotion.findUnique({where:{code}});
      if(current&&!createOnly)await assertDailyVoucherActivation(tx,{...current,...data},code);
      const p = createOnly
        ? await tx.promotion.create({ data: create }).catch(error => {
          if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
            throw new ConflictException({code:"PROMOTION_EXISTS", message:"Mã đã tồn tại. Hãy chọn mã khác."});
          throw error;
        })
        : await tx.promotion.upsert({ where: { code }, create, update: data });
      await tx.auditLog.create({
        data: { staffId: req.staff.id, action: "PROMOTION:" + code },
      });
      return p;
    },{isolationLevel:"Serializable"}).catch(rethrowPromotionConflict);
  }
}
