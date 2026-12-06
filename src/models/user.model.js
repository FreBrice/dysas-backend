import { pool } from "../config/db.js";

export async function findUserByEmail(email) {
  const { rows } = await pool.query(
    "SELECT id, email, password_hash, role FROM usuarios WHERE email = $1",
    [email],
  );
  return rows[0] ?? null;
}
