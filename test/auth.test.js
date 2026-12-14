import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import argon2 from "argon2";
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

const EMAIL = "admin@dysas.test";
const PASSWORD = "contraseña-de-prueba-123";

const login = (app, datos) => request(app).post("/api/auth/login").send(datos);

describe("POST /api/auth/login", () => {
  let passwordHash;

  before(async () => {
    passwordHash = await argon2.hash(PASSWORD);
  });

  beforeEach(async () => {
    await pool.query("TRUNCATE refresh_tokens, usuarios RESTART IDENTITY");
    await pool.query(
      "INSERT INTO usuarios (email, password_hash) VALUES ($1, $2)",
      [EMAIL, passwordHash],
    );
  });

  after(async () => {
    await pool.end();
  });

  it("con credenciales correctas responde 200 con token y usuario", async () => {
    const res = await login(createApp(), { email: EMAIL, password: PASSWORD });

    assert.equal(res.status, 200);
    assert.deepEqual(res.body.user, { email: EMAIL, role: "admin" });

    const { header, payload } = jwt.verify(res.body.accessToken, env.jwtSecret, {
      algorithms: ["HS256"],
      complete: true,
    });
    assert.equal(header.alg, "HS256");
    assert.equal(payload.sub, "1");
    assert.equal(payload.email, EMAIL);
    assert.equal(payload.role, "admin");
    assert.ok(payload.exp > payload.iat, "el token debe caducar");
    assert.equal(res.body.user.password_hash, undefined);
  });

  it("acepta el correo con mayúsculas y espacios", async () => {
    const res = await login(createApp(), {
      email: `  ${EMAIL.toUpperCase()} `,
      password: PASSWORD,
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.user.email, EMAIL);
  });

  it("responde 401 con contraseña incorrecta", async () => {
    const res = await login(createApp(), {
      email: EMAIL,
      password: "otra-contraseña-123",
    });

    assert.equal(res.status, 401);
    assert.deepEqual(res.body, { message: "Credenciales inválidas." });
  });

  it("responde el mismo 401 si el correo no existe", async () => {
    const res = await login(createApp(), {
      email: "nadie@dysas.test",
      password: PASSWORD,
    });

    assert.equal(res.status, 401);
    assert.deepEqual(res.body, { message: "Credenciales inválidas." });
  });

  const casosInvalidos = [
    ["falta el correo", { password: PASSWORD }, "Escribe tu correo."],
    [
      "correo mal escrito",
      { email: "admin@", password: PASSWORD },
      "El correo no es válido.",
    ],
    ["falta la contraseña", { email: EMAIL }, "Escribe tu contraseña."],
    [
      "contraseña vacía",
      { email: EMAIL, password: "" },
      "Escribe tu contraseña.",
    ],
    [
      "contraseña de más de 128 caracteres",
      { email: EMAIL, password: "a".repeat(129) },
      "La contraseña no puede superar los 128 caracteres.",
    ],
    ["cuerpo que no es un objeto", [], "Los datos enviados no son válidos."],
  ];

  for (const [nombre, datos, mensaje] of casosInvalidos) {
    it(`responde 400: ${nombre}`, async () => {
      const res = await login(createApp(), datos);

      assert.equal(res.status, 400);
      assert.deepEqual(res.body, { message: mensaje });
    });
  }

  it("bloquea con 429 tras 10 intentos fallidos, aunque la contraseña sea correcta", async () => {
    const app = createApp();

    for (let i = 1; i <= 10; i++) {
      const res = await login(app, {
        email: EMAIL,
        password: "incorrecta-123456",
      });
      assert.equal(res.status, 401, `el intento ${i} debía ser 401`);
    }

    const res = await login(app, { email: EMAIL, password: PASSWORD });
    assert.equal(res.status, 429);
    assert.deepEqual(res.body, {
      message: "Demasiados intentos. Inténtalo de nuevo en 15 minutos.",
    });
  });

  it("no cuenta los inicios de sesión correctos para el límite", async () => {
    const app = createApp();

    for (let i = 1; i <= 11; i++) {
      const res = await login(app, { email: EMAIL, password: PASSWORD });
      assert.equal(res.status, 200, `el inicio ${i} debía ser 200`);
    }

    const res = await login(app, {
      email: EMAIL,
      password: "incorrecta-123456",
    });
    assert.equal(res.status, 401);
  });
});
