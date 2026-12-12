import { createApp } from "./app.js";
import { pool } from "./config/db.js";
import { env } from "./config/env.js";

const app = createApp();

const server = app.listen(env.port, () => {
  console.log(`Servidor escuchando en http://localhost:${env.port}`);
});

server.on("error", (error) => {
  console.error("Error en el servidor:", error);

  process.exitCode = 1;
});

let isShuttingDown = false;

const gracefulShutdown = (signal) => {
  if (isShuttingDown) return;

  isShuttingDown = true;

  console.log(`\nSeñal ${signal} recibida. Cerrando servidor...`);

  server.close(async (error) => {
    if (error) {
      console.error("Error al cerrar el servidor:", error);
      process.exitCode = 1;
    }

    try {
      await pool.end();
      console.log("Conexiones de PostgreSQL cerradas.");
    } catch (dbError) {
      console.error("Error al cerrar PostgreSQL:", dbError);
      process.exitCode = 1;
    }

    if (!error && !process.exitCode) {
      console.log("Servidor cerrado correctamente.");
    }
  });
};

process.once("SIGINT", () => gracefulShutdown("SIGINT"));
process.once("SIGTERM", () => gracefulShutdown("SIGTERM"));
