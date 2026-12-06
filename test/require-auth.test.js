import assert from "node:assert/strict";
import { describe, it } from "node:test";
import express from "express";
import jwt from "jsonwebtoken";
import request from "supertest";
import { env } from "../src/config/env.js";
import { requireAuth } from "../src/middlewares/require-auth.js";

// Ruta de prueba protegida: así se prueba el middleware sin depender de otras fases
function crearApp() {
  const app = express();
  app.get("/privado", requireAuth, (req, res) =>
    res.json({ email: req.user.email }),
  );
  return app;
}

const payload = { email: "admin@dysas.test", role: "admin" };
const firmar = (opciones = {}, secreto = env.jwtSecret) =>
  jwt.sign(payload, secreto, {
    algorithm: "HS256",
    expiresIn: "1h",
    ...opciones,
  });

const pedir = (token) =>
  request(crearApp())
    .get("/privado")
    .set(token ? { Authorization: `Bearer ${token}` } : {});

describe("requireAuth", () => {
  it("deja pasar un token válido y rellena req.user", async () => {
    const res = await pedir(firmar());

    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { email: payload.email });
  });

  it("responde 401 sin token", async () => {
    const res = await pedir();

    assert.equal(res.status, 401);
    assert.deepEqual(res.body, { message: "Inicia sesión para continuar." });
  });

  const casosRechazados = [
    ["token caducado", () => firmar({ expiresIn: -10 })],
    ["token firmado con otro secreto", () => firmar({}, "x".repeat(40))],
    ["token firmado con otro algoritmo", () => firmar({ algorithm: "HS512" })],
    ["texto que no es un token", () => "esto-no-es-un-jwt"],
  ];

  for (const [nombre, crearToken] of casosRechazados) {
    it(`responde 401 con ${nombre}`, async () => {
      const res = await pedir(crearToken());

      assert.equal(res.status, 401);
      assert.deepEqual(res.body, {
        message: "Tu sesión ha caducado. Inicia sesión de nuevo.",
      });
    });
  }

  it("responde 401 si la cabecera no empieza por Bearer", async () => {
    const res = await request(crearApp())
      .get("/privado")
      .set("Authorization", firmar());

    assert.equal(res.status, 401);
  });
});
