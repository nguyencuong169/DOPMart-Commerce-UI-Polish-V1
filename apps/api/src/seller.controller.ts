import { sellerVoucherUsage } from './seller-voucher-usage';
import {
  BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Header,
  Headers, NotFoundException, Param, Patch, Post, Query, UnauthorizedException, UploadedFile, UseInterceptors, UseGuards, Injectable, CanActivate, ExecutionContext,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { imageUploadOptions, UploadConcurrencyInterceptor } from './upload-protection';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { createHash, randomUUID } from 'node:crypto';
import { sanitizePublicProduct } from './commerce-domain';
import { normalizePartnerStorePayload, validatePartnerStoreId } from './partner-store';
import { partnerDeliveredProducts, partnerDeliveredVolumes, partnerRevenueNet, partnerRevenueRange, requirePartnerPeriod, requirePartnerReportPage } from './partner-store-revenue';
import { PrismaService } from './prisma.service';
import { ProductImageStorage, assertCoverNotShared, isManagedProductImage } from './product-image-storage';
import { digest } from './security';
import { requireSellerReviewFields, reviewedSellerEdit } from './reviewed-seller-edit';

const productInclude = {
  inventory: true,
  units: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] },
} satisfies Prisma.ProductInclude;
const operationalStatuses = ['ACTIVE', 'PAUSED'];
const unitsLimit = 12;

const profileKeys = ['name', 'tagline', 'description', 'contactInfo', 'operationsContact', 'dailyHours'] as const;
const profileReviewKeys = [...profileKeys, 'ownerPaused'] as const;
const productReviewKeys = ['name','category','unit','price','oldPrice','description','brand','active','units'] as const;
const fileOptions = imageUploadOptions(5 * 1024 * 1024);

function record(raw: unknown, keys: readonly string[]) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new BadRequestException('Dữ liệu không hợp lệ.');
  const input = raw as Record<string, unknown>;
  if (Object.keys(input).some(key => !keys.includes(key))) throw new BadRequestException('Dữ liệu chứa trường không được hỗ trợ.');
  return input;
}
function str(value: unknown, label: string, max: number, required = true): string {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim())) throw new BadRequestException(label + ' không hợp lệ.');
  return value.trim();
}
function num(value: unknown, label: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) throw new BadRequestException(label + ' không hợp lệ.');
  return value;
}
function bool(value: unknown, label: string): boolean {
  if (typeof value !== 'boolean') throw new BadRequestException(label + ' không hợp lệ.');
  return value;
}
function date(value: unknown, label: string): Date | null {
  if (value === null || value === '') return null;
  const raw = str(value, label, 40);
  const parsed = new Date(raw);
  const iso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?(?:Z|[+-]\d{2}:\d{2})$/;
  const calendar = new Date(raw.slice(0, 10) + 'T00:00:00Z');
  if (!iso.test(raw) || !Number.isFinite(+parsed) || !Number.isFinite(+calendar) ||
      calendar.toISOString().slice(0, 10) !== raw.slice(0, 10))
    throw new BadRequestException(label + ' cần có ngày và múi giờ hợp lệ.');
  return parsed;
}

export async function requireSellerCustomer(db: Pick<Prisma.TransactionClient, 'customerSession'>, header?: string) {
  if (!header?.startsWith('Bearer ') || header.length <= 7 || header.length > 1024) throw new UnauthorizedException();
  const session = await db.customerSession.findUnique({
    where: { hash: digest(header.slice(7)) },
    select: { customerId: true, expiresAt: true },
  });
  if (!session || session.expiresAt <= new Date()) throw new UnauthorizedException();
  return session.customerId;
}

export async function ownedSellerStore(db: Pick<Prisma.TransactionClient, 'partnerStore'>, customerId: string, allowPending = false) {
  const store = await db.partnerStore.findUnique({ where: { ownerCustomerId: customerId } });
  if (!store) throw new NotFoundException('Bạn chưa đăng ký gian hàng.');
  if (!operationalStatuses.includes(store.status) && !(allowPending && store.status === 'PENDING')) {
    throw new ForbiddenException('Gian hàng chưa được duyệt hoặc không còn hoạt động.');
  }
  return store;
}

function profilePayload(input: Record<string, unknown>, create: boolean) {
  const data = normalizePartnerStorePayload({
    name: input.name,
    tagline: input.tagline,
    description: input.description,
    contactInfo: input.contactInfo,
    dailyHours: input.dailyHours,
  }, create ? 'create' : 'update');
  // The public display name/contact are opt-in, independent of private operations contact.
  return {
    ...(data.name !== undefined ? { name: data.name as string } : {}),
    ...(data.tagline !== undefined ? { tagline: data.tagline as string } : {}),
    ...(data.description !== undefined ? { description: data.description as string } : {}),
    ...(data.contactInfo !== undefined ? { contactInfo: data.contactInfo as string } : {}),
    ...(data.dailyHours !== undefined ? { dailyHours: data.dailyHours as string | null } : {}),
    ...(input.operationsContact !== undefined
      ? { operationsContact: str(input.operationsContact, 'Liên hệ vận hành', 180) }
      : {}),
  };
}

const privateStoreSelect = {
  id:true, name:true, tagline:true, description:true, contactInfo:true, operationsContact:true,
  dailyHours:true, status:true, logoPath:true, ownerPaused:true,
} satisfies Prisma.PartnerStoreSelect;
function privateStore(store: Prisma.PartnerStoreGetPayload<{select: typeof privateStoreSelect}>) {
  const { id, name, tagline, description, contactInfo, operationsContact, dailyHours, status, logoPath, ownerPaused } = store;
  return { id, name, tagline, description, contactInfo, operationsContact, dailyHours, status, logoPath, ownerPaused };
}

function productPayload(input: Record<string, unknown>) {
  const data: {
    name?: string; category?: string; unit?: string; price?: number; desc?: string; brand?: string;
    active?: boolean; oldPrice?: number | null;
  } = {};
  if (input.name !== undefined) data.name = str(input.name, 'Tên sản phẩm', 200);
  if (input.category !== undefined) {
    data.category = str(input.category, 'Danh mục', 100);
    if (data.category === 'combo') throw new BadRequestException('Gian hàng chỉ tự đăng món lẻ.');
  }
  if (input.unit !== undefined) data.unit = str(input.unit, 'Đơn vị cơ sở', 80);
  if (input.price !== undefined) data.price = num(input.price, 'Giá bán', 1, 100000000);
  if (input.oldPrice !== undefined) data.oldPrice = input.oldPrice === null ? null : num(input.oldPrice, 'Giá gốc', 1, 100000000);
  if (input.description !== undefined) data.desc = str(input.description, 'Mô tả', 2000, false);
  if (input.brand !== undefined) data.brand = str(input.brand, 'Thương hiệu', 120, false);
  if (input.active !== undefined) data.active = bool(input.active, 'Trạng thái bán');
  return data;
}

function validateOldPrice(price: number, oldPrice: number | null | undefined) {
  if (oldPrice != null && oldPrice <= price) throw new BadRequestException('Giá gốc phải lớn hơn giá bán.');
}

function normalizeUnits(raw: unknown) {
  if (!Array.isArray(raw) || !raw.length || raw.length > unitsLimit) throw new BadRequestException('Danh sách quy cách không hợp lệ.');
  const rows = raw.map(value => {
    const row = record(value, ['id', 'name', 'multiplier', 'price', 'oldPrice', 'isDefault']);
    const productUnit = {
      id: row.id === undefined ? null : str(row.id, 'Mã quy cách', 200),
      name: str(row.name, 'Tên quy cách', 80),
      multiplier: num(row.multiplier, 'Số đơn vị trong quy cách', 1, 10000),
      price: num(row.price, 'Giá bán quy cách', 1, 100000000),
      oldPrice: row.oldPrice == null ? null : num(row.oldPrice, 'Giá gốc quy cách', 1, 100000000),
      isDefault: row.isDefault === undefined ? false : bool(row.isDefault, 'Quy cách mặc định'),
    };
    validateOldPrice(productUnit.price, productUnit.oldPrice);
    return productUnit;
  });
  if (new Set(rows.map(row => row.name.toLocaleLowerCase('vi'))).size !== rows.length ||
    new Set(rows.flatMap(row => row.id ? [row.id] : [])).size !== rows.filter(row => row.id).length) throw new BadRequestException('Quy cách bị trùng.');
  const bases = rows.filter(row => row.multiplier === 1);
  if (bases.length !== 1 || rows.some(row => row.multiplier !== 1 && row.isDefault)) throw new BadRequestException('Chỉ đơn vị cơ sở được làm quy cách mặc định.');
  return rows;
}

async function writeUnits(
  tx: Prisma.TransactionClient, productId: string, baseImage: string | null,
  current: {id:string; name:string; multiplier:number}[], units: ReturnType<typeof normalizeUnits>,
) {
  const previousById = new Map(current.map(row => [row.id, row]));
  const retained = new Set(units.flatMap(row => row.id ? [row.id] : []));
  if (current.some(row => !retained.has(row.id))) throw new ConflictException('Không xóa quy cách cũ vì có thể còn đơn hoặc giỏ đang sử dụng.');
  for (const [sortOrder, unit] of units.entries()) {
    const { id, ...data } = unit;
    if (id) {
      const previous = previousById.get(id);
      if (!previous) throw new BadRequestException('Quy cách không thuộc sản phẩm.');
      if (previous.multiplier !== unit.multiplier) throw new ConflictException('Không đổi hệ số của quy cách đã lưu; hãy thêm quy cách mới.');
      if (current.some(row => row.id !== id && row.name.toLocaleLowerCase('vi') === unit.name.toLocaleLowerCase('vi'))) {
        throw new ConflictException('Tên quy cách trùng với quy cách đã lưu.');
      }
      await tx.productUnit.update({ where: { id, productId }, data: {...data, sortOrder, isDefault: unit.multiplier === 1} });
    } else {
      await tx.productUnit.create({ data: {
        ...data, productId, sortOrder, isDefault:unit.multiplier === 1,
        imagePath:unit.multiplier === 1 ? baseImage : null,
      } });
    }
  }
}

const voucherKeys = ['code','kind','value','minimum','quantityLimit','accountLimit','active','startsAt','endsAt'] as const;
export function sellerVoucherPayload(raw: unknown, current?: {
  code: string; kind: string; value: number; minimum: number; quantityLimit: number;
  accountLimit?:number; active: boolean; startsAt: Date | null; endsAt: Date | null;
}) {
  const input = record(raw, voucherKeys);
  const code = input.code === undefined && current ? current.code : str(input.code, 'Mã voucher', 32).toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9_-]{1,31}$/.test(code)) throw new BadRequestException('Mã voucher chỉ gồm chữ không dấu, số, gạch ngang hoặc gạch dưới.');
  const kind = input.kind === undefined && current ? current.kind : input.kind;
  if (kind !== 'fixed' && kind !== 'percent') throw new BadRequestException('Voucher chỉ hỗ trợ giảm tiền hoặc phần trăm.');
  const value = num(input.value === undefined && current ? current.value : input.value, 'Mức giảm', 1, kind === 'percent' ? 100 : 100000000);
  const startsAt = input.startsAt === undefined ? current?.startsAt ?? null : date(input.startsAt, 'Thời điểm bắt đầu');
  const endsAt = input.endsAt === undefined ? current?.endsAt ?? null : date(input.endsAt, 'Thời điểm kết thúc');
  if (startsAt && endsAt && endsAt <= startsAt) throw new BadRequestException('Hạn dùng phải sau thời điểm bắt đầu.');
  return {
    code, kind, value, startsAt, endsAt,
    minimum: input.minimum === undefined ? current?.minimum ?? 0 : num(input.minimum, 'Đơn tối thiểu', 0, 100000000),
    ...(input.accountLimit===undefined?{}:{accountLimit:num(input.accountLimit,'Lượt mỗi tài khoản',0,1000000)}),
    quantityLimit: input.quantityLimit === undefined ? current?.quantityLimit ?? 0 : num(input.quantityLimit, 'Giới hạn lượt sử dụng', 0, 1000000),
    active: input.active === undefined ? current?.active ?? false : bool(input.active, 'Trạng thái voucher'),
  };
}

function translate(error: unknown): never {
  const code = (error as { code?: string } | null)?.code;
  if (code === 'P2002') throw new ConflictException('Thông tin đã tồn tại, hãy kiểm tra lại.');
  if (code === 'P2034' || code === 'P2025') throw new ConflictException('Thông tin vừa thay đổi, hãy tải lại rồi thử lại.');
  throw error;
}

@Injectable()
class SellerUploadGuard implements CanActivate {
  constructor(private readonly db: PrismaService) {}
  async canActivate(context: ExecutionContext) {
    const req=context.switchToHttp().getRequest();
    const actor=await requireSellerCustomer(this.db,req.headers.authorization);
    const id=req.params.id;
    const store=await ownedSellerStore(this.db,actor,id===undefined);
    if(id!==undefined&&!await this.db.product.findFirst({where:{id,partnerStoreId:store.id,category:{not:'combo'}},select:{id:true}}))
      throw new NotFoundException('Không tìm thấy sản phẩm của gian hàng.');
    req.uploadActor=actor;
    return true;
  }
}
@ApiTags('Seller · Gian hàng của tôi')
@ApiBearerAuth()
@Controller('seller')
export class SellerController {
  private readonly imageStorage = new ProductImageStorage();
  constructor(private readonly db: PrismaService) {}

  private async removeOldUpload(path: string | null, keep: string) {
    if (!path || path === keep || !isManagedProductImage(path)) return;
    try {
      const [logos,products,units] = await this.db.$transaction([
        this.db.partnerStore.count({where:{logoPath:{in:[path,'/'+ path]}}}),
        this.db.product.count({where:{imagePath:{in:[path,'/'+ path]}}}),
        this.db.productUnit.count({where:{imagePath:{in:[path,'/'+ path]}}}),
      ]);
      if (!logos && !products && !units) await this.imageStorage.remove(path);
    } catch (error) {
      console.warn('[seller-image] previous upload cleanup deferred', error);
    }
  }

  @Get()
  async overview(@Headers('authorization') header?: string) {
    const actor = await requireSellerCustomer(this.db, header);
    return this.db.$transaction(async tx => {
      const store = await tx.partnerStore.findUnique({where: {ownerCustomerId: actor}, select: privateStoreSelect});
      if (!store) return {store:null, products:[], vouchers:[]};
      const [products,vouchers] = await Promise.all([
        tx.product.findMany({
          where: {partnerStoreId:store.id, category:{not:'combo'}},
          include: productInclude,
          orderBy: [{active:'desc'},{name:'asc'},{id:'asc'}],
        }),
        tx.partnerVoucher.findMany({where:{partnerStoreId:store.id},orderBy:{code:'asc'}}),
      ]);
      const usage = await sellerVoucherUsage(tx, store.id, vouchers);
      const byId = new Map(usage.map(row => [row.id, row.usedCount]));
      return {
        store,
        products: products.map(sanitizePublicProduct),
        vouchers: vouchers.map(voucher => voucher.quantityLimit > 0
          ? { ...voucher, usedCount: byId.get(voucher.id) ?? 0 }
          : voucher),
      };
    }, { isolationLevel:'RepeatableRead' });
  }

  @Get('vouchers/usage')
  @Header('Cache-Control', 'private, no-store')
  async voucherUsage(@Headers('authorization') header?: string) {
    const actor = await requireSellerCustomer(this.db, header);
    return this.db.$transaction(async tx => {
      const store = await tx.partnerStore.findUnique({ where: { ownerCustomerId: actor }, select: { id: true } });
      if (!store) return { usage: [] };
      const vouchers = await tx.partnerVoucher.findMany({
        where: { partnerStoreId: store.id, quantityLimit: { gt: 0 } },
        select: { id: true, code: true, quantityLimit: true },
      });
      return { usage: await sellerVoucherUsage(tx, store.id, vouchers) };
    }, { isolationLevel: 'RepeatableRead' });
  }

  @Get('statistics')
  @Header('Cache-Control', 'private, no-store')
  async statistics(
    @Headers('authorization') header: string, @Query('period') rawPeriod: unknown, @Query('page') rawPage: unknown,
  ) {
    const customerId = await requireSellerCustomer(this.db, header);
    const period = requirePartnerPeriod(rawPeriod);
    const page = requirePartnerReportPage(rawPage);
    const now = new Date();
    const { from, to } = partnerRevenueRange(period, now);
    return this.db.$transaction(async tx => {
      const store = await tx.partnerStore.findUnique({ where: { ownerCustomerId: customerId }, select: { id: true, status: true } });
      if (!store) throw new NotFoundException('Bạn chưa đăng ký gian hàng.');
      if (store.status === 'PENDING') throw new ForbiddenException('Gian hàng chưa được duyệt.');
      const sales = await tx.sellerOrder.aggregate({
        where: { partnerStoreId: store.id, managedBySeller: true, status: 'completed', completedAt: { gte: from, lt: to, lte: now } },
        _count: { _all: true },
        _sum: { subtotal: true, discount: true },
      });
      const volume = await partnerDeliveredVolumes(tx, from, to, now, store.id);
      const products = await partnerDeliveredProducts(tx, store.id, from, to, now, page);
      return {
        from: from.toISOString(), to: to.toISOString(), period,
        totals: {
          completedOrders: sales._count._all,
          baseUnits: volume.get(store.id) ?? 0,
          netMerchandiseRevenue: partnerRevenueNet(sales._sum.subtotal, sales._sum.discount),
        },
        ...products,
      };
    }, { isolationLevel: 'RepeatableRead' });
  }

  @Post('register')
  async register(@Headers('authorization') header: string, @Body() raw: unknown) {
    const actor = await requireSellerCustomer(this.db, header);
    const input = record(raw, ['id', ...profileKeys]);
    const id = validatePartnerStoreId(input.id);
    const name = str(input.name, 'Tên gian hàng', 120);
    const operationsContact = str(input.operationsContact, 'Liên hệ vận hành', 180);
    return this.db.partnerStore.create({
      data: {...profilePayload(input, true), id, name, operationsContact, ownerCustomerId:actor, status:'PENDING'},
      select: privateStoreSelect,
    }).catch(translate);
  }

  @Patch('profile')
  async profile(@Headers('authorization') header: string, @Body() raw: unknown) {
    const actor = await requireSellerCustomer(this.db, header);
    const body = record(raw, [...profileReviewKeys, 'expected']);
    const data = {
      ...profilePayload(body, false),
      ...(body.ownerPaused === undefined ? {} : {ownerPaused:bool(body.ownerPaused,'Tạm nghỉ')}),
    };
    if (!Object.keys(data).length) throw new BadRequestException('Không có thông tin thay đổi.');
    return this.db.$transaction(async tx => {
      const store = await ownedSellerStore(tx, actor, true);
      let patch = data;
      if (body.expected !== undefined) {
        const expected = record(body.expected, profileReviewKeys);
        requireSellerReviewFields(expected, body, profileReviewKeys);
        const normalize = (row: Record<string,unknown>, baseline = false) => ({
          ...profilePayload({...row,operationsContact: baseline && !row.operationsContact ? undefined : row.operationsContact}, false),
          operationsContact: str(row.operationsContact ?? '', 'Liên hệ vận hành', 180, !baseline),
          ownerPaused: bool(row.ownerPaused, 'Tạm nghỉ'),
        });
        const current = {
          name:store.name,tagline:store.tagline,description:store.description,contactInfo:store.contactInfo,
          operationsContact:store.operationsContact ?? '',dailyHours:store.dailyHours,ownerPaused:store.ownerPaused,
        };
        patch = reviewedSellerEdit(normalize(expected,true),normalize(body),normalize(current,true));
      }
      if (!Object.keys(patch).length) return privateStore(store);
      return tx.partnerStore.update({where: {id:store.id,ownerCustomerId:actor,status:store.status}, data:patch, select:privateStoreSelect});
    }, {isolationLevel:'Serializable'}).catch(translate);
  }

  @Post('logo')
  @UseGuards(SellerUploadGuard)
  @UseInterceptors(UploadConcurrencyInterceptor, FileInterceptor('file', fileOptions))
  async logo(@Headers('authorization') header: string, @UploadedFile() file?: {buffer:Buffer}) {
    const actor = await requireSellerCustomer(this.db, header);
    const store = await ownedSellerStore(this.db, actor, true);
    if (!file?.buffer) throw new BadRequestException('Chọn ảnh của gian hàng.');
    const path = await this.imageStorage.save('seller-logo:' + store.id, file.buffer);
    try {
      const updated = await this.db.partnerStore.update({
        where:{id:store.id,ownerCustomerId:actor,status:store.status,logoPath:store.logoPath},
        data:{logoPath:path},
        select:privateStoreSelect,
      });
      await this.removeOldUpload(store.logoPath, path);
      return privateStore(updated);
    } catch (error) {
      await this.imageStorage.remove(path).catch(() => {});
      return translate(error);
    }
  }

  @Post('products')
  async createProduct(@Headers('authorization') header: string, @Body() raw: unknown) {
    return this.saveProduct(await requireSellerCustomer(this.db, header), null, raw);
  }

  @Patch('products/:id')
  async updateProduct(@Headers('authorization') header: string, @Param('id') id: string, @Body() raw: unknown) {
    return this.saveProduct(await requireSellerCustomer(this.db, header), id, raw);
  }

  private async saveProduct(actor: string, id: string | null, raw: unknown) {
    return this.db.$transaction(async tx => {
      const store=await ownedSellerStore(tx,actor);
      return this.writeProduct(tx,store.id,id,raw);
    }, {isolationLevel:'Serializable'}).catch(translate);
  }

  private async writeProduct(tx: Prisma.TransactionClient, storeId: string, id: string | null, raw: unknown, newId?: string) {
    const input = record(raw, id ? [...productReviewKeys,'expected'] : productReviewKeys);
    if (!Object.keys(input).length) throw new BadRequestException('Không có thông tin thay đổi.');
    const current = id ? await tx.product.findFirst({where:{id,partnerStoreId:storeId, category:{not:'combo'}},include:productInclude}) : null;
    if (id && !current) throw new NotFoundException('Không tìm thấy sản phẩm của gian hàng.');
    let edit = input;
    if (current && input.expected !== undefined) {
      const expected = record(input.expected,productReviewKeys);
      requireSellerReviewFields(expected,input,productReviewKeys,['units']);
      const normalize = (row: Record<string,unknown>) => {
        const d=productPayload(row);
        return {name:d.name,category:d.category,unit:d.unit,price:d.price,oldPrice:d.oldPrice,
          description:d.desc,brand:d.brand,active:d.active,
          units:row.units===undefined?undefined:normalizeUnits(row.units).map(u=>({...u,isDefault:u.multiplier===1}))};
      };
      const now = {
        name:current.name,category:current.category,unit:current.unit,price:current.price,oldPrice:current.oldPrice,
        description:current.desc,brand:current.brand,active:current.active,
        units: current.units.length ? current.units.map(({id,name,multiplier,price,oldPrice})=>({id,name,multiplier,price,oldPrice,isDefault:multiplier===1})) : undefined,
      };
      edit = reviewedSellerEdit(normalize(expected),normalize(input),normalize(now),[['unit','price','oldPrice','units']]);
      if (!Object.keys(edit).length) return sanitizePublicProduct(current);
      // Normalized new units use id:null; writeUnits accepts absent IDs.
      if (Array.isArray(edit.units)) edit.units=edit.units.map(({id,...unit})=>id===null?unit:{...unit,id});
    }
    const unitSpecs = edit.units === undefined ? null : normalizeUnits(edit.units);
    const data = productPayload(edit);
    const category = data.category ?? current?.category;
    if (!category || !(await tx.category.findUnique({where:{id:category},select:{id:true}}))) throw new BadRequestException('Danh mục không tồn tại.');
    const base = unitSpecs?.find(row => row.multiplier === 1);
    const unit = base?.name ?? data.unit ?? current?.unit;
    const price = base?.price ?? data.price ?? current?.price;
    const name = data.name ?? current?.name;
    const oldPrice = base ? base.oldPrice : data.oldPrice === undefined ? current?.oldPrice ?? null : data.oldPrice;
    if (!name || !unit || price === undefined) throw new BadRequestException('Cần tên sản phẩm, đơn vị cơ sở và giá bán.');
    validateOldPrice(price, oldPrice);
    const product = current
      ? await tx.product.update({where:{id:current.id,partnerStoreId:storeId},data:{...data,unit,baseUnit:unit,price,oldPrice}})
      : await tx.product.create({data:{
          id:newId??('SELLER-' + randomUUID()), name, unit, baseUnit:unit, price, category, oldPrice, partnerStoreId:storeId,
          brand:data.brand ?? '', desc:data.desc ?? '', origin:'', shelfLife:'', calories:'',
          sugar:'', sodium:'', protein:'', badge:'', active:data.active ?? false, inventory:{create:{quantity:0}},
        }});
    if (unitSpecs) {
      await writeUnits(tx, product.id, product.imagePath, current?.units ?? [], unitSpecs);
    } else if (!current) {
      // New seller listings always receive an exact base unit ID, even from minimal API clients.
      await writeUnits(tx,product.id,product.imagePath,[],[{id:null,name:unit,multiplier:1,price,oldPrice,isDefault:true}]);
    } else if (current?.units.length && (data.unit !== undefined || data.price !== undefined || data.oldPrice !== undefined)) {
      const existingBase = current.units.filter(row => row.multiplier === 1);
      if (existingBase.length !== 1 || current.units.some(row => row.multiplier !== 1 && row.name.toLocaleLowerCase('vi') === unit.toLocaleLowerCase('vi'))) {
        throw new ConflictException('Sửa quy cách cơ sở trong danh sách quy cách.');
      }
      await tx.productUnit.update({where:{id:existingBase[0].id,productId:product.id},data:{name:unit,price,oldPrice,isDefault:true}});
    }
    const saved=await tx.product.findUniqueOrThrow({where:{id:product.id},include:productInclude});
    return sanitizePublicProduct(saved);
  }

  private async productImportPlan(tx: Prisma.TransactionClient, storeId: string, rawRows: unknown, batch: string) {
    if (!Array.isArray(rawRows) || !rawRows.length || rawRows.length>100)
      throw new BadRequestException('Cần từ 1 đến 100 dòng sản phẩm.');
    const rowKeys=['productId','name','category','unit','price','oldPrice','description','brand'];
    const unique = new Map<string,number>();
    for (const value of rawRows) {
      const rawId=value && typeof value==='object' ? value.productId : undefined;
      if (typeof rawId==='string' && rawId.length<=160 && rawId.trim()) {
        const id=rawId.trim();
        unique.set(id,(unique.get(id)??0)+1);
      }
    }
    const [products,categories]=await Promise.all([
      tx.product.findMany({where:{partnerStoreId:storeId,id:{in:[...unique.keys()]},category:{not:'combo'}},include:productInclude}),
      tx.category.findMany({where:{id:{not:'combo'}},select:{id:true,name:true}}),
    ]);
    const byId=new Map(products.map(product=>[product.id,product]));
    const categoryById=new Map(categories.map(item=>[item.id.toLocaleLowerCase('vi'),item.id]));
    const categoryByName=new Map<string,string|null>();
    for (const item of categories) {
      const label=item.name.trim().toLocaleLowerCase('vi');
      categoryByName.set(label,categoryByName.has(label)?null:item.id);
    }
    const plan=rawRows.map((value,index) => {
      const row=index+1;
      let productId='';
      try {
        const input=record(value,rowKeys);
        productId=input.productId===undefined ? '' : str(input.productId,'Mã hệ thống',160,false);
        const old=productId ? byId.get(productId) : undefined;
        if (productId && !old) throw new BadRequestException('Mã không khớp sản phẩm của quầy. Dùng tệp cập nhật đã tải, hoặc để trống khi tạo món mới.');
        if (productId && (unique.get(productId)??0)>1) throw new BadRequestException('Cùng một sản phẩm có nhiều dòng cập nhật. Giữ lại một dòng.');
        const categoryName=str(input.category,'Danh mục',100).toLocaleLowerCase('vi');
        const category=categoryById.get(categoryName)??categoryByName.get(categoryName);
        if (!category) throw new BadRequestException('Danh mục không hợp lệ.');
        const next=productPayload({...input,category});
        if (!next.name || !next.unit || next.price===undefined)
          throw new BadRequestException('Cần tên, danh mục, đơn vị và giá bán.');
        if (old?.active) throw new BadRequestException('Sản phẩm đang bật bán. Hãy sửa riêng hoặc ẩn trước khi nhập nháp.');
        if (old && (old.units.filter(unit=>unit.multiplier===1).length!==1 ||
            old.units.some(unit=>unit.multiplier!==1 && unit.name.toLocaleLowerCase('vi')===next.unit!.toLocaleLowerCase('vi'))))
          throw new BadRequestException('Quy cách cơ sở không khớp. Hãy sửa riêng sản phẩm.');
        const fields={name:next.name,category,unit:next.unit,price:next.price,oldPrice:next.oldPrice===undefined ? old?.oldPrice??null : next.oldPrice,
          brand:next.brand??old?.brand??'',description:next.desc??old?.desc??''};
        validateOldPrice(fields.price,fields.oldPrice);
        const before=old ? {name:old.name,category:old.category,unit:old.unit,price:old.price,oldPrice:old.oldPrice,brand:old.brand,description:old.desc} : null;
        const action=!old ? 'create' : JSON.stringify(before)===JSON.stringify(fields) ? 'unchanged' : 'update';
        return {row,productId,action,fields,before,id:old?.id??null,createId:old ? null : 'SELLER-'+createHash('sha256').update(JSON.stringify([storeId,batch,row])).digest('hex').slice(0,32),units:old?.units.map(unit=>[unit.id,unit.name,unit.multiplier])??[]};
      } catch (error) {
        if (!(error instanceof BadRequestException)) throw error;
        return {row,productId,action:'error',issue:error.message};
      }
    });
    const canSave=plan.every(row=>row.action!=='error') && plan.some(row=>row.action==='create'||row.action==='update');
    const reviewToken=canSave ? batch+'.'+createHash('sha256').update(JSON.stringify([storeId,batch,plan])).digest('hex') : null;
    return {plan,reviewToken};
  }

  @Post('products/import/preview')
  async previewProducts(@Headers('authorization') header: string, @Body() raw: unknown) {
    const actor=await requireSellerCustomer(this.db,header);
    const {rows}=record(raw,['rows']);
    return this.db.$transaction(async tx=>{
      const store=await ownedSellerStore(tx,actor);
      const {plan,reviewToken}=await this.productImportPlan(tx,store.id,rows,randomUUID());
      return {rows:plan.map(({id:_id,createId:_createId,units:_units,...row})=>row),reviewToken};
    },{isolationLevel:'RepeatableRead'});
  }

  @Post('products/import/commit')
  async importProducts(@Headers('authorization') header: string, @Body() raw: unknown) {
    const actor=await requireSellerCustomer(this.db,header);
    const {rows,reviewToken:expected}=record(raw,['rows','reviewToken']);
    const batch=typeof expected==='string' && /^[a-f0-9-]{36}\.[a-f0-9]{64}$/.test(expected) ? expected.slice(0,36) : null;
    if (!batch) throw new ConflictException('Hãy xem trước bảng nhập trước khi lưu.');
    return this.db.$transaction(async tx=>{
      const store=await ownedSellerStore(tx,actor);
      const {plan,reviewToken}=await this.productImportPlan(tx,store.id,rows,batch);
      if (!reviewToken || expected!==reviewToken) throw new ConflictException('Dữ liệu đã đổi hoặc còn lỗi. Hãy xem trước lại.');
      // New IDs are bound to the preview batch and row. The primary key also prevents a retry from creating duplicates.
      const createIds=plan.flatMap(row=>row.createId?[row.createId]:[]);
      if (createIds.length && await tx.product.count({where:{id:{in:createIds}}}))
        throw new ConflictException('Lượt nhập đã được lưu. Hãy tải lại danh sách sản phẩm.');
      let created=0,updated=0;
      for (const row of plan) {
        if ((row.action==='create'||row.action==='update') && row.fields) {
          await this.writeProduct(tx,store.id,row.id,row.fields,row.createId??undefined);
          if (row.action==='create') created++; else updated++;
        }
      }
      return {created,updated};
    },{isolationLevel:'Serializable'}).catch(translate);
  }

  @Post('products/:id/image')
  @UseGuards(SellerUploadGuard)
  @UseInterceptors(UploadConcurrencyInterceptor, FileInterceptor('file', fileOptions))
  async image(@Headers('authorization') header: string, @Param('id') id: string, @UploadedFile() file?: {buffer:Buffer}) {
    const actor = await requireSellerCustomer(this.db, header);
    const store = await ownedSellerStore(this.db, actor);
    if (!(await this.db.product.findFirst({where:{id,partnerStoreId:store.id,category:{not:'combo'}},select:{id:true}}))) {
      throw new NotFoundException('Không tìm thấy sản phẩm của gian hàng.');
    }
    if (!file?.buffer) throw new BadRequestException('Chọn ảnh sản phẩm.');
    try {
      return await this.imageStorage.replaceProduct(id,file.buffer,async (path,publish) => {
        const result = await this.db.$transaction(async tx => {
          const authorized = await ownedSellerStore(tx, actor);
          await tx.$queryRaw`SELECT "id" FROM "Product" WHERE "id"=${id} FOR UPDATE`;
          const product = await tx.product.findFirst({
            where:{id,partnerStoreId:authorized.id,category:{not:'combo'}},
            select:{imagePath:true,units:{where:{isDefault:true},select:{imagePath:true}}},
          });
          if (!product) throw new NotFoundException('Không tìm thấy sản phẩm của gian hàng.');
          await assertCoverNotShared(tx,id,path);
          await publish();
          const updated = await tx.product.update({where:{id,partnerStoreId:authorized.id},data:{imagePath:path},select:{id:true,imagePath:true}});
          await tx.productUnit.updateMany({where:{productId:id,isDefault:true},data:{imagePath:path}});
          return {updated, previous:new Set([product.imagePath,...product.units.map(unit=>unit.imagePath)])};
        },{isolationLevel:'Serializable'});
        await Promise.all([...result.previous].map(previous=>this.removeOldUpload(previous,path)));
        return result.updated;
      });
    } catch (error) {
      return translate(error);
    }
  }

  @Post('products/:id/stock')
  async adjustStock(@Headers('authorization') header: string, @Param('id') id: string, @Body() raw: unknown) {
    const actor = await requireSellerCustomer(this.db, header);
    const input = record(raw, ['delta','reason','key','expectedQuantity','expectedReservedQuantity']);
    const delta = num(input.delta, 'Số lượng điều chỉnh', -1000000, 1000000);
    if (!delta) throw new BadRequestException('Số lượng điều chỉnh phải khác 0.');
    const reason = 'Gian hàng · ' + str(input.reason, 'Lý do điều chỉnh', 200);
    const key = str(input.key, 'Mã thao tác', 100);
    const compare = input.expectedQuantity !== undefined || input.expectedReservedQuantity !== undefined;
    const expectedQuantity = compare ? num(input.expectedQuantity, 'Tồn đã xem', 0, 2147483647) : undefined;
    const expectedReservedQuantity = compare ? num(input.expectedReservedQuantity, 'Tồn giữ chỗ đã xem', 0, 2147483647) : undefined;
    const execute = () => this.db.$transaction(async tx => {
      const store = await ownedSellerStore(tx, actor);
      const product = await tx.product.findFirst({where:{id,partnerStoreId:store.id,category:{not:'combo'}},include:{inventory:true}});
      if (!product) throw new NotFoundException('Không tìm thấy sản phẩm của gian hàng.');
      const previous = await tx.stockMovement.findUnique({where:{sellerCustomerId_sellerOperationKey:{sellerCustomerId:actor,sellerOperationKey:key}}});
      const reservedQuantity = product.inventory?.reservedQuantity ?? 0;
      const quantity = product.inventory?.quantity ?? 0;
      if (previous) {
        if (previous.productId !== id || previous.delta !== delta || previous.reason !== reason) {
          throw new ConflictException('Mã thao tác đã dùng cho một thay đổi khác.');
        }
        return {productId:id, quantity, reservedQuantity, availableQuantity:quantity-reservedQuantity, replay:true};
      }
      if (compare && (quantity !== expectedQuantity || reservedQuantity !== expectedReservedQuantity)) {
        throw new ConflictException('Tồn kho vừa thay đổi, hãy kiểm tra lại.');
      }
      const next = quantity + delta;
      if (next < reservedQuantity || next > 2147483647) {
        throw new ConflictException('Không thể giảm vào hàng đã giữ cho đơn hoặc vượt giới hạn tồn.');
      }
      if (product.inventory) {
        const change = await tx.inventory.updateMany({
          where:{productId:id,quantity,reservedQuantity},data:{quantity:next},
        });
        if (change.count !== 1) throw new ConflictException('Tồn kho vừa thay đổi, hãy kiểm tra lại.');
      } else {
        await tx.inventory.create({data:{productId:id,quantity:next}});
      }
      await tx.stockMovement.create({data:{productId:id,delta,reason,sellerCustomerId:actor,sellerOperationKey:key}});
      return {productId:id,quantity:next,reservedQuantity,availableQuantity:next-reservedQuantity,replay:false};
    },{isolationLevel:'Serializable'});
    try { return await execute(); }
    catch (error) {
      const code = (error as {code?:string}|null)?.code;
      if (code === 'P2002' || code === 'P2034') return execute().catch(translate);
      return translate(error);
    }
  }

  @Post('vouchers')
  async createVoucher(@Headers('authorization') header: string, @Body() raw: unknown) {
    const actor = await requireSellerCustomer(this.db, header);
    const data = sellerVoucherPayload(raw);
    return this.db.$transaction(async tx => {
      const store = await ownedSellerStore(tx, actor);
      return tx.partnerVoucher.create({data:{...data,partnerStoreId:store.id}});
    },{isolationLevel:'Serializable'}).catch(translate);
  }

  @Patch('vouchers/:id')
  async updateVoucher(@Headers('authorization') header: string, @Param('id') id: string, @Body() raw: unknown) {
    const actor = await requireSellerCustomer(this.db, header);
    return this.db.$transaction(async tx => {
      const store = await ownedSellerStore(tx, actor);
      const current = await tx.partnerVoucher.findFirst({where:{id,partnerStoreId:store.id}});
      if (!current) throw new NotFoundException('Không tìm thấy voucher của gian hàng.');
      const {expected: reviewed, ...input}=record(raw,[...voucherKeys,'expected']);
      const desired = sellerVoucherPayload(input,current);
      if (desired.code !== current.code) throw new BadRequestException('Không đổi mã đã tạo; hãy tắt mã cũ rồi tạo mã mới.');
      if (reviewed === undefined) return tx.partnerVoucher.update({where:{id,partnerStoreId:store.id},data:desired});
      const expected = record(reviewed,voucherKeys);
      requireSellerReviewFields(expected,input,voucherKeys.filter(key=>key!=='code'));
      const actual = sellerVoucherPayload({
        code:current.code,kind:current.kind,value:current.value,minimum:current.minimum,quantityLimit:current.quantityLimit,
        accountLimit:current.accountLimit,active:current.active,startsAt:current.startsAt?.toISOString()??null,endsAt:current.endsAt?.toISOString()??null,
      },current);
      const before = sellerVoucherPayload(expected,current);
      if (before.code!==current.code) throw new BadRequestException('Mã voucher không khớp dữ liệu đối chiếu.');
      const patch = reviewedSellerEdit(before,desired,actual,[['kind','value'],['startsAt','endsAt']]);
      if (!Object.keys(patch).length) return current;
      // Validate the merged voucher too, not just the stale form. Keep dates canonical.
      sellerVoucherPayload({...actual,...patch,startsAt:(patch.startsAt===undefined?actual.startsAt:patch.startsAt)?.toISOString()??null,
        endsAt:(patch.endsAt===undefined?actual.endsAt:patch.endsAt)?.toISOString()??null},current);
      return tx.partnerVoucher.update({where:{id,partnerStoreId:store.id},data:patch});
    },{isolationLevel:'Serializable'}).catch(translate);
  }
}
