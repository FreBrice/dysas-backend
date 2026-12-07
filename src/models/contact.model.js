import { pool } from "../config/db.js";

export async function createContact({ nombres, telefono, correo, mensaje }) {
  const { rows } = await pool.query(
    `INSERT INTO contactos (nombres, telefono, correo, mensaje, privacidad_aceptada_at)
     VALUES ($1, $2, $3, $4, now())
     RETURNING id`,
    [nombres, telefono, correo, mensaje],
  );
  return rows[0];
}

export async function listContacts() {
  const { rows } = await pool.query(
    `SELECT id, nombres, telefono, correo, mensaje, created_at AS "createdAt"
     FROM contactos
     ORDER BY created_at DESC, id DESC
     LIMIT 200`,
  );
  return rows;
}
