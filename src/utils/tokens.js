import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

const UNIDADES_SEGUNDOS = { s: 1, m: 60, h: 3600, d: 86400 };

// Convierte "15m", "8h", "7d"... en segundos (el formato lo valida env.js).
export function duracionSegundos(texto) {
  const match = /^(\d+)([smhd])$/i.exec(texto);
  if (!match) throw new Error(`Duración no válida: ${texto}`);
  return Number(match[1]) * UNIDADES_SEGUNDOS[match[2].toLowerCase()];
}

export function crearAccessToken(user) {
  return jwt.sign({ email: user.email, role: user.role }, env.jwtSecret, {
    algorithm: "HS256",
    expiresIn: env.jwtExpiresIn,
    subject: String(user.id),
  });
}

// El refresh es un token opaco de 256 bits: en la BD solo se guarda su hash sha256.
export function generarRefreshToken() {
  const token = crypto.randomBytes(32).toString("hex");
  return { token, hash: hashearRefreshToken(token) };
}

export function hashearRefreshToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function opcionesCookieRefresh(maxAgeSegundos) {
  const enProduccion = env.nodeEnv === "production";

  return {
    httpOnly: true,
    // En producción el frontend (Cloudflare Pages) está en otro dominio:
    // SameSite=None exige Secure, y en local "localhost" no es HTTPS, así que ahí basta Lax
    // (ambos correos del mismo "sitio" localhost:5173 -> localhost:3000).
    secure: enProduccion,
    sameSite: enProduccion ? "none" : "lax",
    path: "/api/auth",
    maxAge: maxAgeSegundos * 1000,
  };
}
