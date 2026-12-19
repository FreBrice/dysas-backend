import { z } from "zod";

const requerida = (min = 1) =>
  z.string({ error: "falta" }).min(min, `longitud mínima: ${min}`);

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: requerida(),
  JWT_SECRET: requerida(32),
  JWT_EXPIRES_IN: requerida(),
  REFRESH_EXPIRES_IN: requerida().regex(
    /^\d+[smhd]$/i,
    "formato: 15m, 8h, 7d...",
  ),
  CORS_ORIGINS: requerida(),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Error en variables de entorno:");
  for (const issue of parsed.error.issues) {
    console.error(`- ${issue.path.join(".")}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = Object.freeze({
  nodeEnv: parsed.data.NODE_ENV,
  port: parsed.data.PORT,
  databaseUrl: parsed.data.DATABASE_URL,
  jwtSecret: parsed.data.JWT_SECRET,
  jwtExpiresIn: parsed.data.JWT_EXPIRES_IN,
  refreshExpiresIn: parsed.data.REFRESH_EXPIRES_IN,
  trustProxy: parsed.data.TRUST_PROXY,
  corsOrigins: parsed.data.CORS_ORIGINS.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
});
