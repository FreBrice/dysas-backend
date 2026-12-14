import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env.js";
import { pool } from "./config/db.js";
import { createContactRouter } from "./routes/contact.routes.js";
import { createAuthRouter } from "./routes/auth.routes.js";

const MENSAJES = {
  400: "La petición no es válida.",
  413: "La petición es demasiado grande.",
};

export function createApp({ trustProxy = env.trustProxy } = {}) {
  const app = express();

  app.use(helmet());
  // credentials: true permite enviar/recibir la cookie HttpOnly del refresh
  app.use(cors({ origin: env.corsOrigins, credentials: true }));
  app.use(express.json({ limit: "10kb" }));

  app.set("trust proxy", trustProxy);

  app.get("/api/health", async (_req, res) => {
    try {
      await pool.query("SELECT 1");
      res.json({ ok: true });
    } catch {
      res.status(503).json({ message: "Base de datos no disponible." });
    }
  });

  app.use("/api/contacts", createContactRouter());
  app.use("/api/auth", createAuthRouter());

  app.use((_req, res) => {
    res.status(404).json({ message: "Ruta no encontrada." });
  });

  app.use((err, _req, res, next) => {
    if (res.headersSent) {
      return next(err);
    }

    const status = err.status || 500;

    if (status >= 500) {
      console.error(err);
    }

    res.status(status).json({
      message: MENSAJES[status] ?? "Error interno del servidor.",
    });
  });

  return app;
}
