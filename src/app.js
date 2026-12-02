import cors from "cors";
import express from "express";
import helmet from "helmet";
import { env } from "./config/env.js";

const MENSAJES = {
  400: "La petición no es válida.",
  413: "La petición es demasiado grande.",
};

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: env.corsOrigins }));
  app.use(express.json({ limit: "10kb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.use((_req, res) => {
    res.status(404).json({ message: "Ruta no encontrada." });
  });

  app.use((err, _req, res, _next) => {
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({
      message: MENSAJES[status] ?? "Error interno del servidor.",
    });
  });

  return app;
}
