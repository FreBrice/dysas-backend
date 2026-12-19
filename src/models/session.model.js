import { pool } from "../config/db.js";

export async function crearRefreshToken({ userId, tokenHash, expiresAt }) {
  const { rows } = await pool.query(
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at)
     VALUES ($1, $2, $3)
     RETURNING id`,
    [userId, tokenHash, expiresAt],
  );
  return rows[0];
}

// Devuelve el token junto con los datos del usuario (JOIN): si el usuario
// fue borrado, el refresh deja de servir aunque el token siga vigente.
export async function buscarRefreshToken(tokenHash) {
  const { rows } = await pool.query(
    `SELECT rt.id, rt.user_id, rt.expires_at, rt.revoked_at,
            u.email, u.role
       FROM refresh_tokens rt
       JOIN usuarios u ON u.id = rt.user_id
      WHERE rt.token_hash = $1`,
    [tokenHash],
  );
  return rows[0] ?? null;
}

export async function revocarRefreshToken(id) {
  await pool.query(
    "UPDATE refresh_tokens SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL",
    [id],
  );
}

// Se usa ante el reuso de un token ya rotado (posible robo).
export async function revocarTodosLosRefreshTokens(userId) {
  const { rowCount } = await pool.query(
    "UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL",
    [userId],
  );
  return rowCount;
}

// Limpieza de casa: los caducados ya no sirven para nada.
export async function limpiarRefreshTokensCaducados() {
  await pool.query("DELETE FROM refresh_tokens WHERE expires_at < now()");
}
