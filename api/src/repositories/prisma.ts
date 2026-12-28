import { PrismaClient } from '@prisma/client'
import { env } from '../config/env'

// G12: este é o único lugar que instancia o PrismaClient. Todo o resto importa `prisma`.
export const prisma = new PrismaClient({
  datasources: { db: { url: env.databaseUrl } },
  log: env.nodeEnv === 'development' ? ['warn', 'error'] : ['error'],
})
