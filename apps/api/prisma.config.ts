import { defineConfig } from 'prisma/config';

export default defineConfig({
  seed: 'tsx prisma/seed.ts',
} as Parameters<typeof defineConfig>[0] & { seed: string });
