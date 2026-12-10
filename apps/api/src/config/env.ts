import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().default(""),
  REDIS_URL: z.string().default(""),
  JWT_ACCESS_SECRET: z.string().min(32).default("development-access-secret-change-me-32"),
  JWT_REFRESH_SECRET: z.string().min(32).default("development-refresh-secret-change-me-32"),
  ACCESS_TOKEN_TTL_MINUTES: z.coerce.number().int().positive().default(15),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
  AI_SERVICE_URL: z.string().url().default("http://localhost:8000"),
});

export const env = envSchema.parse(process.env);
