import { rateLimit } from "express-rate-limit";

export function limitarContactos() {
  return rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 5,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skipFailedRequests: true,
    message: { message: "Demasiados envíos. Inténtalo de nuevo en una hora." },
  });
}

export function limitarLogin() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    message: {
      message: "Demasiados intentos. Inténtalo de nuevo en 15 minutos.",
    },
  });
}
