import assert from "node:assert/strict";
import { after, describe, it, mock } from "node:test";
import request from "supertest";
import { createApp } from "../src/app.js";
import { pool } from "../src/config/db.js";

after(async () => {
  await pool.end();
});

describe("GET /api/health", () => {
  it("responde 200 con { ok: true } si la base responde", async () => {
    const res = await request(createApp()).get("/api/health");

    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { ok: true });
  });

  it("responde 503 si la base no responde", async () => {
    const consulta = mock.method(pool, "query", async () => {
      throw new Error("sin conexión");
    });

    const res = await request(createApp()).get("/api/health");
    consulta.mock.restore();

    assert.equal(res.status, 503);
    assert.deepEqual(res.body, { message: "Base de datos no disponible." });
  });
});

describe("rutas desconocidas", () => {
  it("responden 404 en JSON", async () => {
    const res = await request(createApp()).get("/no-existe");

    assert.equal(res.status, 404);
    assert.deepEqual(res.body, { message: "Ruta no encontrada." });
  });
});
