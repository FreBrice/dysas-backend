import pg from "pg";
import { env } from "./env.js";

export const pool = new pg.Pool({
  connectionString: env.databaseUrl,
  connectionTimeoutMillis: 2000,
});

pool.on("error", (error) => {
  console.error("Error en la base de datos:", error.message);
});
