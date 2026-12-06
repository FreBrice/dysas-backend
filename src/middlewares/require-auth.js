import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export function requireAuth(req, res, next) {
  const [tipo, token] = (req.headers.authorization ?? "").split(" ");

  if (tipo !== "Bearer" || !token) {
    return res.status(401).json({ message: "Inicia sesión para continuar." });
  }

  try {
    req.user = jwt.verify(token, env.jwtSecret, { algorithms: ["HS256"] });
    next();
  } catch {
    res
      .status(401)
      .json({ message: "Tu sesión ha caducado. Inicia sesión de nuevo." });
  }
}
