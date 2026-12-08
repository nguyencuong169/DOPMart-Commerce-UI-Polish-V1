import { defineConfig } from 'prisma/config';
import dotenv from 'dotenv';

dotenv.config({ path: require('path').resolve(__dirname, '.env') });

export default defineConfig({
  seed: 'tsx prisma/seed.ts',
} as Parameters<typeof defineConfig>[0] & { seed: string });
