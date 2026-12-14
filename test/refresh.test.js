import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import argon2 from "argon2";
import jwt from "jsonwebtoken";
import request from "supertest";
import { createApp } from "../src/app.js";
import { pool } from "../src/config/db.js";
import { env } from "../src/config/env.js";
import { hashearRefreshToken } from "../src/utils/tokens.js";

if (!new URL(env.databaseUrl).pathname.endsWith("_test")) {
  throw new Error(
    "Los tests solo pueden usar una base de datos que termine en _test.",
  );
}

const EMAIL = "admin@dysas.test";
const PASSWORD = "contraseña-de-prueba-123";
const NOMBRE_COOKIE = "dysas_refresh";

const cabeceraCookie = (res) => {
  const cruda = res.headers["set-cookie"];
  if (!cruda) return "";
  return Array.isArray(cruda) ? cruda.join("; ") : cruda;
};

const cookieDe = (res) => {
  const [par] = cabeceraCookie(res).split(";");
  return par.slice(par.indexOf("=") + 1);
};

const refrescar = (app, cookie) => {
  const peticion = request(app).post("/api/auth/refresh");
  if (cookie) peticion.set("Cookie", `${NOMBRE_COOKIE}=${cookie}`);
  return peticion;
};

describe("POST /api/auth/refresh y /logout", () => {
  let passwordHash;

  before(async () => {
    passwordHash = await argon2.hash(PASSWORD);
  });

  beforeEach(async () => {
    // La cadena de contactos no tiene FK con usuarios, pero sí refresh_tokens:
    // se trunca primero por orden de dependencia.
    await pool.query("TRUNCATE refresh_tokens, usuarios RESTART IDENTITY");
    await pool.query(
      "INSERT INTO usuarios (email, password_hash) VALUES ($1, $2)",
      [EMAIL, passwordHash],
    );
  });

  after(async () => {
    await pool.end();
  });

  const login = (app) =>
    request(app).post("/api/auth/login").send({ email: EMAIL, password: PASSWORD });

  it("el login entrega un access de 15 minutos y la cookie de refresh", async () => {
    const res = await login(createApp());

    assert.equal(res.status, 200);
    assert.ok(res.body.accessToken, "falta accessToken en el body");
    assert.equal(res.body.token, undefined, "el refresh nunca va en el body");

    const { payload } = jwtVerify(res.body.accessToken);
    assert.equal(payload.exp - payload.iat, 15 * 60, "el access debe durar 15m");

    const cookie = cabeceraCookie(res);
    assert.match(cookie, /^dysas_refresh=[0-9a-f]{64};/);
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /Path=\/api\/auth/);
    assert.match(cookie, /Max-Age=604800/, "el refresh debe durar 7 días");
    assert.match(cookie, /SameSite=Lax/i, "en test (no producción) es Lax");

    const guardado = await pool.query(
      "SELECT token_hash FROM refresh_tokens WHERE user_id = $1",
      [payload.sub],
    );
    assert.equal(guardado.rows.length, 1, "debe quedar registrado en la BD");
    assert.equal(
      guardado.rows[0].token_hash,
      hashearRefreshToken(cookieDe(res)),
      "en la BD debe estar el hash, no el token en claro",
    );
  });

  it("refresca la sesión y rota la cookie", async () => {
    const app = createApp();
    const primera = await login(app);
    const cookieVieja = cookieDe(primera);

    const res = await refrescar(app, cookieVieja);

    assert.equal(res.status, 200);
    assert.ok(res.body.accessToken);
    assert.deepEqual(res.body.user, { email: EMAIL, role: "admin" });

    const cookieNueva = cookieDe(res);
    assert.notEqual(cookieNueva, cookieVieja, "la cookie debe rotar");

    const { payload } = jwtVerify(res.body.accessToken);
    assert.equal(payload.sub, "1");

    const estados = await pool.query(
      "SELECT revoked_at FROM refresh_tokens ORDER BY id",
    );
    assert.equal(estados.rows.length, 2);
    assert.notEqual(estados.rows[0].revoked_at, null, "la anterior queda revocada");
    assert.equal(estados.rows[1].revoked_at, null, "la nueva queda activa");
  });

  it("el token rotado ya no sirve y su reuso revoca toda la familia", async () => {
    const app = createApp();
    const primera = await login(app);
    const cookieVieja = cookieDe(primera);

    const renovada = await refrescar(app, cookieVieja);
    assert.equal(renovada.status, 200);
    const cookieNueva = cookieDe(renovada);

    // Reuso de la antigua: alguien la tenía guardada
    const reuso = await refrescar(app, cookieVieja);
    assert.equal(reuso.status, 401);

    // ...lo cual deja sin sesión también a la cookie nueva (familia revocada)
    const posterior = await refrescar(app, cookieNueva);
    assert.equal(posterior.status, 401);

    const activos = await pool.query(
      "SELECT count(*)::int AS total FROM refresh_tokens WHERE revoked_at IS NULL",
    );
    assert.equal(activos.rows[0].total, 0, "ningún refresh debe quedar activo");
  });

  it("responde 401 sin cookie", async () => {
    const res = await refrescar(createApp(), null);

    assert.equal(res.status, 401);
    assert.deepEqual(res.body, { message: "Tu sesión ha caducado. Inicia sesión de nuevo." });
  });

  it("responde 401 con una cookie que no existe", async () => {
    const res = await refrescar(createApp(), "f".repeat(64));

    assert.equal(res.status, 401);
  });

  it("responde 401 si el refresh está caducado", async () => {
    const app = createApp();
    const res = await login(app);
    const cookie = cookieDe(res);

    await pool.query(
      `UPDATE refresh_tokens
          SET expires_at = now() - interval '1 minute'
        WHERE token_hash = $1`,
      [hashearRefreshToken(cookie)],
    );

    const respuesta = await refrescar(app, cookie);
    assert.equal(respuesta.status, 401);
  });

  it("logout revoca el refresh y responde 204", async () => {
    const app = createApp();
    const res = await login(app);
    const cookie = cookieDe(res);

    const salida = await request(app)
      .post("/api/auth/logout")
      .set("Cookie", `${NOMBRE_COOKIE}=${cookie}`);

    assert.equal(salida.status, 204);
    assert.match(
      cabeceraCookie(salida),
      /Expires=Thu, 01 Jan 1970/i,
      "la cookie debe limpiarse",
    );

    const posterior = await refrescar(app, cookie);
    assert.equal(posterior.status, 401, "el refresh revocado ya no sirve");
  });

  it("logout sin cookie responde 204 (idempotente)", async () => {
    const res = await request(createApp()).post("/api/auth/logout");

    assert.equal(res.status, 204);
  });

  it("el preflight de CORS permite credentials", async () => {
    const res = await request(createApp())
      .options("/api/auth/refresh")
      .set("Origin", "http://localhost:5173")
      .set("Access-Control-Request-Method", "POST");

    assert.equal(res.status, 204);
    assert.equal(res.get("access-control-allow-origin"), "http://localhost:5173");
    assert.equal(res.get("access-control-allow-credentials"), "true");
  });
});

function jwtVerify(token) {
  return jwt.verify(token, env.jwtSecret, { algorithms: ["HS256"], complete: true });
}
