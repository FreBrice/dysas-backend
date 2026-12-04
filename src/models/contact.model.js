import { pool } from "../config/db.js";

export async function createContact({ nombres, telefono, correo, mensaje }) {
  const { rows } = await pool.query(
    `INSERT INTO contactos (nombres, telefono, correo, mensaje)
     VALUES ($1, $2, $3, $4)
     RETURNING id`,
    [nombres, telefono, correo, mensaje],
  );
  return rows[0];
}
