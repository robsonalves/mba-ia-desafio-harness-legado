import { z } from 'zod'

// G5: este é o único lugar da API que lê process.env. Todo o resto importa `env`.
const schema = z.object({
  DATABASE_URL: z.string().default(''),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  JWT_SECRET: z.string().default('dev-secret'),
  AI_MODE: z.string().default('fake'),
  OPENAI_API_KEY: z.string().default(''),
  TRIAGE_INTERVAL_MS: z.coerce.number().default(2000),
  UPLOAD_DIR: z.string().default('/tmp/balcao/uploads'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
})

const parsed = schema.parse(process.env)

export const env = {
  databaseUrl: parsed.DATABASE_URL,
  nodeEnv: parsed.NODE_ENV,
  port: parsed.PORT,
  jwtSecret: parsed.JWT_SECRET,
  aiMode: parsed.AI_MODE,
  openaiApiKey: parsed.OPENAI_API_KEY,
  triageIntervalMs: parsed.TRIAGE_INTERVAL_MS,
  uploadDir: parsed.UPLOAD_DIR,
  corsOrigin: parsed.CORS_ORIGIN,
}
