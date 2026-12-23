import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit(): Promise<void> {
    try {
      await this.$connect();
      // Report the database Prisma actually opened, not the saved profile.
      // Schema checks are read-only and do not auto-migrate a live database.
      try {
        const [state] = await this.$queryRaw<{ database: string; schema: string; created_at: boolean }[]>`
          SELECT current_database() AS database, current_schema() AS schema,
            EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_schema=current_schema() AND table_name='Product' AND column_name='createdAt') AS created_at
        `;
        if (state) {
          console.log(`[DOP Mart] PostgreSQL: ${state.database} / ${state.schema}`);
          if (!state.created_at) console.warn('[DOP Mart] Product.createdAt thiếu trong DB đang kết nối. Chạy npm run db:status để kiểm tra DATABASE_URL; không reset DB khi chưa xác nhận.');
        }
      } catch {
        console.warn('[DOP Mart] Không kiểm chứng được schema catalog lúc khởi động.');
      }
    } catch (error) {
      console.warn('[AI Studio] PostgreSQL is not connected — Prisma running in degraded mode:', error instanceof Error ? error.message : String(error));
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect().catch(() => undefined);
  }
}
