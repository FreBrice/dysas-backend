import { pool } from "../config/db.js";

export async function createContact({
  nombres,
  telefono,
  correo,
  mensaje,
  privacidad,
}) {
  const { rows } = await pool.query(
    `INSERT INTO contactos (nombres, telefono, correo, mensaje, privacidad, privacidad_aceptada_at)
     VALUES ($1, $2, $3, $4, $5, CASE WHEN $5 THEN now() ELSE NULL END)
     RETURNING id`,
    [nombres, telefono, correo, mensaje, privacidad],
  );
  return rows[0];
}

export async function listContacts() {
  const { rows } = await pool.query(
    `SELECT id, nombres, telefono, correo, mensaje, privacidad,
            privacidad_aceptada_at AS "privacidadAceptadaAt",
            created_at AS "createdAt"
     FROM contactos
     ORDER BY created_at DESC, id DESC
     LIMIT 200`,
  );
  return rows;
}
