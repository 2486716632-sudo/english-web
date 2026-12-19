import 'dotenv/config'
import { defineConfig } from 'prisma/config'
import prismaConfig from './prisma.config'
import { requireMaintenanceDatabaseUrl } from './scripts/maintenance-database.cjs'

export default defineConfig({
  ...prismaConfig,
  datasource: { url: requireMaintenanceDatabaseUrl() },
})
