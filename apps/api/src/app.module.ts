import { StorefrontSettingsAdminController, StorefrontSettingsController } from './storefront-settings.controller';
import { CustomerAuthMethodsController } from "./customer-auth-methods.controller";
import { VoucherExpiry } from "./voucher-expiry";
import { GuestOrderExpiry } from './guest-order-expiry';
import { PrepaidCardController, PrepaidCardAdminController } from './prepaid-card.controller';
import { SellerController } from './seller.controller';
import { SellerFulfillmentController } from './seller-fulfillment';
import { ClassifiedsController, ClassifiedsAdminController } from './classifieds.controller';
import {StaffController} from './staff.controller';
import {ContentController,ContentAdminController} from './content.controller';
import {CustomerController,CommerceController,CommerceAdminController} from './commerce.controller';
import { InventoryController } from './inventory.controller';
import { StockReceiptsController } from './stock-receipts.controller';
import { ComboController } from './combo.controller';
import { ComboAdminController } from './combo-admin.controller';
import { PartnerStoreController, PartnerStoreAdminController } from './partner-store.controller';
import { AuthService, AuthController, StaffGuard, AdminSecurityController } from './auth';
import { Module, Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaService } from './prisma.service';
import { NotificationEvents } from './notification-events';
import { CatalogController } from './catalog.controller';
@Controller('health')
class HealthController {
  constructor(private readonly db:PrismaService){}
  @Get('live') live(){return {status:'ok'};}
  @Get() async check(){if(!await this.db.isReady())throw new ServiceUnavailableException('Service unavailable');return {status:'ok',database:'connected'};}
}
@Module({imports:[ConfigModule.forRoot({isGlobal:true})],controllers:[StorefrontSettingsController,StorefrontSettingsAdminController,PrepaidCardController,PrepaidCardAdminController,SellerController,SellerFulfillmentController,ClassifiedsController,ClassifiedsAdminController,StaffController,ContentController,ContentAdminController,CustomerController,CustomerAuthMethodsController,CommerceController,CommerceAdminController,InventoryController,StockReceiptsController,HealthController,CatalogController,AuthController,AdminSecurityController,ComboController,ComboAdminController,PartnerStoreController,PartnerStoreAdminController],providers:[PrismaService,AuthService,StaffGuard,NotificationEvents,GuestOrderExpiry,VoucherExpiry]})
export class AppModule {}
