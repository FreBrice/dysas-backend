import argon2 from "argon2";
import { env } from "../config/env.js";
import { findUserByEmail } from "../models/user.model.js";
import {
  buscarRefreshToken,
  crearRefreshToken,
  limpiarRefreshTokensCaducados,
  revocarRefreshToken,
  revocarTodosLosRefreshTokens,
} from "../models/session.model.js";
import { loginSchema } from "../schemas/auth.schema.js";
import {
  crearAccessToken,
  duracionSegundos,
  generarRefreshToken,
  hashearRefreshToken,
  opcionesCookieRefresh,
} from "../utils/tokens.js";

const HASH_RELLENO = await argon2.hash("relleno-que-no-es-una-contraseña");

const NOMBRE_COOKIE = "dysas_refresh";
const SEGUNDOS_REFRESH = duracionSegundos(env.refreshExpiresIn);
const MENSAJE_SESION = "Tu sesión ha caducado. Inicia sesión de nuevo.";

function leerCookie(req, nombre) {
  const cabecera = req.headers.cookie;
  if (!cabecera) return null;

  for (const parte of cabecera.split(";")) {
    const [clave, ...valor] = parte.trim().split("=");
    if (clave === nombre) return decodeURIComponent(valor.join("="));
  }
  return null;
}

function expirarCookie(res) {
  res.clearCookie(NOMBRE_COOKIE, { path: "/api/auth" });
}

// Access de corta duración en el body + refresh de larga duración en cookie HttpOnly.
async function emitirSesion(res, user) {
  const { token, hash } = generarRefreshToken();

  await limpiarRefreshTokensCaducados();
  await crearRefreshToken({
    userId: user.id,
    tokenHash: hash,
    expiresAt: new Date(Date.now() + SEGUNDOS_REFRESH * 1000),
  });

  res.cookie(NOMBRE_COOKIE, token, opcionesCookieRefresh(SEGUNDOS_REFRESH));

  return {
    accessToken: crearAccessToken(user),
    user: { email: user.email, role: user.role },
  };
}

export async function handleLogin(req, res) {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: parsed.error.issues[0].message });
  }

  const { email, password } = parsed.data;
  const user = await findUserByEmail(email);
  const passwordOk = await argon2.verify(
    user?.password_hash ?? HASH_RELLENO,
    password,
  );

  if (!user || !passwordOk) {
    return res.status(401).json({ message: "Credenciales inválidas." });
  }

  res.json(await emitirSesion(res, user));
}

export async function handleRefresh(req, res) {
  const token = leerCookie(req, NOMBRE_COOKIE);
  if (!token) {
    return res.status(401).json({ message: MENSAJE_SESION });
  }

  const registro = await buscarRefreshToken(hashearRefreshToken(token));
  if (!registro) {
    expirarCookie(res);
    return res.status(401).json({ message: MENSAJE_SESION });
  }

  // Reuso de un token ya rotado: hay que asumir que se filtró y
  // dejamos sin sesión a quien lo tenga.
  if (registro.revoked_at) {
    await revocarTodosLosRefreshTokens(registro.user_id);
    expirarCookie(res);
    return res.status(401).json({ message: MENSAJE_SESION });
  }

  if (new Date(registro.expires_at) < new Date()) {
    await revocarRefreshToken(registro.id);
    expirarCookie(res);
    return res.status(401).json({ message: MENSAJE_SESION });
  }

  await revocarRefreshToken(registro.id);
  res.json(
    await emitirSesion(res, {
      id: registro.user_id,
      email: registro.email,
      role: registro.role,
    }),
  );
}

// Idempotente: responde 204 aunque no haya cookie (la sesión local se limpia igual).
export async function handleLogout(req, res) {
  const token = leerCookie(req, NOMBRE_COOKIE);
  if (token) {
    const registro = await buscarRefreshToken(hashearRefreshToken(token));
    if (registro) await revocarRefreshToken(registro.id);
  }

  expirarCookie(res);
  res.status(204).end();
}
