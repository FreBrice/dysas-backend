import argon2 from "argon2";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { findUserByEmail } from "../models/user.model.js";
import { loginSchema } from "../schemas/auth.schema.js";

const HASH_RELLENO = await argon2.hash("relleno-que-no-es-una-contraseña");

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

  const token = jwt.sign(
    { email: user.email, role: user.role },
    env.jwtSecret,
    {
      algorithm: "HS256",
      expiresIn: env.jwtExpiresIn,
      subject: String(user.id),
    },
  );

  res.json({ token, user: { email: user.email, role: user.role } });
}
