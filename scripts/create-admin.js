import argon2 from "argon2";
import { z } from "zod";
import { pool } from "../src/config/db.js";

const adminSchema = z.object({
  email: z.string().trim().toLowerCase().max(254).email(),
  password: z.string().min(12).max(128),
});

async function main() {
  const parsed = adminSchema.safeParse({
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASSWORD,
  });

  if (!parsed.success) {
    throw new Error(
      "Define ADMIN_EMAIL (un correo válido) y ADMIN_PASSWORD (de 12 a 128 caracteres).",
    );
  }

  const { email, password } = parsed.data;
  const passwordHash = await argon2.hash(password);

  const { rows } = await pool.query(
    `INSERT INTO usuarios (email, password_hash)
     VALUES ($1, $2)
     ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash
     RETURNING email`,
    [email, passwordHash],
  );

  console.log(`Administrador listo: ${rows[0].email}`);
}

main()
  .catch((error) => {
    console.error(`No se pudo crear el administrador: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
