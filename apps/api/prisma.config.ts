import { defineConfig } from '@prisma/prisma7/config'

export default defineConfig({
  datasource: {
    url: 'postgresql://dopmart:dopmart_local@127.0.0.1:5432/dopmart?schema=public',
  },
  schema: './prisma/schema.prisma',
})