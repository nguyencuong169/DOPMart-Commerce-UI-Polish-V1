import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { DatabaseReadiness, missingSchemaColumns } from './database-readiness';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly readiness = new DatabaseReadiness(async()=>{
    await this.$queryRaw`SELECT 1`;
    if (!this.schemaReady) throw new Error('Schema not validated');
  });
  private schemaReady = false;

  async onModuleInit(): Promise<void> {
    try {
      await this.$connect();
      const [state] = await this.$queryRaw<{database:string;schema:string}[]>`SELECT current_database() AS database, current_schema() AS schema`;
      const actual = await this.$queryRaw<{table_name:string;column_name:string}[]>`
        SELECT table_name,column_name FROM information_schema.columns WHERE table_schema=current_schema()
      `;
      // Prisma relation fields are not physical columns. Include every scalar
      // and enum (even nullable), respecting explicit @map / @@map names.
      const expected = Prisma.dmmf.datamodel.models.map(model=>({
        table: model.dbName ?? model.name,
        columns: model.fields.filter(field=>field.kind !== 'object').map(field=>field.dbName ?? field.name),
      }));
      const missing = missingSchemaColumns(expected,actual);
      if (state) console.log(`[DOP Mart] PostgreSQL: ${state.database} / ${state.schema}`);
      if (missing.length) {
        console.warn('[DOP Mart] Schema chưa đồng bộ: '+missing.length+' cột cần kiểm tra. Chạy db:status, không reset DB.');
        throw new Error('Database schema is not ready');
      }
      this.schemaReady = true;
    } catch {
      this.schemaReady = false;
      // No raw Prisma/URL errors in startup logs. Production must fail closed.
      if (process.env.NODE_ENV === 'production') {
        await this.$disconnect().catch(()=>undefined);
        throw new Error('[DOP Mart] Production database unavailable or schema mismatch. Verify db:status.');
      }
      console.warn('[DOP Mart] Database unavailable or schema mismatch; readiness disabled.');
    }
  }

  isReady():Promise<boolean> {return this.readiness.get();}

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect().catch(() => undefined);
  }
}
