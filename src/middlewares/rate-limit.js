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
