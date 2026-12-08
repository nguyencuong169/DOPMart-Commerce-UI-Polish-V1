import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
 constructor(){super({omit:{product:{imageData:true}}});}
 async onModuleInit(){
  try { await this.$connect(); }
  catch { console.warn('[AI Studio] Database not connected — using mock'); }
 }
 async onModuleDestroy(){
  try { await this.$disconnect(); }
  catch {}
 }
}
