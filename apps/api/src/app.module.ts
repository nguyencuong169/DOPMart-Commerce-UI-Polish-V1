import {StaffController} from './staff.controller';
import {ContentController,ContentAdminController} from './content.controller';
import {CustomerController,CommerceController,CommerceAdminController} from './commerce.controller';
import { InventoryController } from './inventory.controller';
import { ProductImageStorage } from './product-image-storage';
import { StockReceiptsController } from './stock-receipts.controller';
import { ComboController } from './combo.controller';
import { ComboAdminController } from './combo-admin.controller';
import { AuthService, AuthController, StaffGuard, AdminSecurityController } from './auth';
import { Module, Controller, Get } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaService } from './prisma.service';
import { CatalogController } from './catalog.controller';
@Controller('health')
class HealthController {
  constructor(private readonly db:PrismaService){}
  @Get() async check(){await this.db.$queryRaw`SELECT 1`;return {status:'ok',database:'connected'};}
}
@Module({imports:[ConfigModule.forRoot({isGlobal:true})],controllers:[StaffController,ContentController,ContentAdminController,CustomerController,CommerceController,CommerceAdminController,InventoryController,StockReceiptsController,HealthController,CatalogController,AuthController,AdminSecurityController,ComboController,ComboAdminController],providers:[PrismaService,AuthService,StaffGuard,{provide:ProductImageStorage,useFactory:()=>new ProductImageStorage()}]})
export class AppModule {}
