import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    super({
      omit: { product: { imageData: true } },
      datasources: {
        db: {
          url: 'postgresql://dopmart:dopmart_local@127.0.0.1:5432/dopmart?schema=public',
        },
      },
    });
  }
  async onModuleInit(){ await this.$connect(); }
  async onModuleDestroy(){ await this.$disconnect(); }
}
