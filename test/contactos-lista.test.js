import assert from "node:assert/strict";
import { after, beforeEach, describe, it } from "node:test";
import jwt from "jsonwebtoken";
import request from "supertest";
import { createApp } from "../src/app.js";
import { pool } from "../src/config/db.js";
import { env } from "../src/config/env.js";

if (!new URL(env.databaseUrl).pathname.endsWith("_test")) {
  throw new Error(
    "Los tests solo pueden usar una base de datos que termine en _test.",
  );
}

const firmar = (opciones = {}) =>
  jwt.sign({ email: "admin@dysas.test", role: "admin" }, env.jwtSecret, {
    algorithm: "HS256",
    expiresIn: "1h",
    ...opciones,
  });

const listar = (token) =>
  request(createApp())
    .get("/api/contacts")
    .set(token ? { Authorization: `Bearer ${token}` } : {});

async function insertar(nombres, creadoEn, privacidad = true) {
  await pool.query(
    `INSERT INTO contactos (nombres, telefono, correo, mensaje, privacidad, privacidad_aceptada_at, created_at)
     VALUES ($1, '600 000 000', 'ana@example.com', 'Quiero una cocina', $2, $3, $4)`,
    [nombres, privacidad, privacidad ? creadoEn : null, creadoEn],
  );
}

beforeEach(async () => {
  await pool.query("TRUNCATE contactos RESTART IDENTITY");
});

after(async () => {
  await pool.end();
});

describe("GET /api/contacts", () => {
  it("responde 401 sin token", async () => {
    const res = await listar();

    assert.equal(res.status, 401);
    assert.deepEqual(res.body, { message: "Inicia sesión para continuar." });
  });

  it("responde 401 con un token caducado", async () => {
    const res = await listar(firmar({ expiresIn: -10 }));

    assert.equal(res.status, 401);
    assert.deepEqual(res.body, {
      message: "Tu sesión ha caducado. Inicia sesión de nuevo.",
    });
  });

  it("responde 200 con un array vacío si no hay contactos", async () => {
    const res = await listar(firmar());

    assert.equal(res.status, 200);
    assert.deepEqual(res.body, []);
  });

  it("devuelve cada contacto con los campos del contrato y createdAt en ISO 8601", async () => {
    await insertar("Ana Pérez", "2026-03-01T10:00:00Z");

    const res = await listar(firmar());

    assert.equal(res.status, 200);
    assert.deepEqual(res.body, [
      {
        id: 1,
        nombres: "Ana Pérez",
        telefono: "600 000 000",
        correo: "ana@example.com",
        mensaje: "Quiero una cocina",
        privacidad: true,
        privacidadAceptadaAt: "2026-03-01T10:00:00.000Z",
        createdAt: "2026-03-01T10:00:00.000Z",
      },
    ]);
  });

  it("devuelve la privacidad rechazada como false y sin fecha de aceptación", async () => {
    await insertar("Sin Privacidad", "2026-03-01T10:00:00Z", false);

    const res = await listar(firmar());

    assert.equal(res.status, 200);
    assert.deepEqual(res.body, [
      {
        id: 1,
        nombres: "Sin Privacidad",
        telefono: "600 000 000",
        correo: "ana@example.com",
        mensaje: "Quiero una cocina",
        privacidad: false,
        privacidadAceptadaAt: null,
        createdAt: "2026-03-01T10:00:00.000Z",
      },
    ]);
  });

  it("ordena del más nuevo al más antiguo y desempata por id", async () => {
    await insertar("Antiguo", "2026-01-01T00:00:00Z");
    await insertar("Nuevo", "2026-03-01T00:00:00Z");
    await insertar("Medio A", "2026-02-01T00:00:00Z");
    await insertar("Medio B", "2026-02-01T00:00:00Z");

    const res = await listar(firmar());

    assert.deepEqual(
      res.body.map((c) => c.nombres),
      ["Nuevo", "Medio B", "Medio A", "Antiguo"],
    );
  });

  it("devuelve como máximo 200 contactos", async () => {
    await pool.query(
      `INSERT INTO contactos (nombres, telefono, correo, mensaje)
       SELECT 'Persona ' || n, '600 000 000', 'ana@example.com', 'Quiero una cocina'
       FROM generate_series(1, 205) AS n`,
    );

    const res = await listar(firmar());

    assert.equal(res.body.length, 200);
  });

  it("no deja que el navegador guarde la respuesta", async () => {
    const res = await listar(firmar());

    assert.equal(res.headers["cache-control"], "no-store");
  });

  it("permite la petición previa (preflight) del frontend con la cabecera Authorization", async () => {
    const res = await request(createApp())
      .options("/api/contacts")
      .set("Origin", "http://localhost:5173")
      .set("Access-Control-Request-Method", "GET")
      .set("Access-Control-Request-Headers", "authorization");

    assert.equal(res.status, 204);
    assert.equal(
      res.headers["access-control-allow-origin"],
      "http://localhost:5173",
    );
    assert.match(res.headers["access-control-allow-headers"], /authorization/i);
  });

  it("no da permiso CORS a un origen desconocido", async () => {
    const res = await request(createApp())
      .options("/api/contacts")
      .set("Origin", "https://otro-sitio.com")
      .set("Access-Control-Request-Method", "GET");

    assert.equal(res.headers["access-control-allow-origin"], undefined);
  });
});
