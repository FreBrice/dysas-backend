import assert from "node:assert/strict";
import { after, beforeEach, describe, it, mock } from "node:test";
import request from "supertest";
import { createApp } from "../src/app.js";
import { pool } from "../src/config/db.js";
import { env } from "../src/config/env.js";

if (!new URL(env.databaseUrl).pathname.endsWith("_test")) {
  throw new Error(
    "Los tests solo pueden usar una base de datos que termine en _test.",
  );
}

const contacto = {
  nombres: "Ana Pérez",
  telefono: "600 000 000",
  correo: "ana@example.com",
  mensaje: "Quiero una cocina a medida.",
  privacidad: true,
};

const enviarDesde = (app, ip) =>
  request(app).post("/api/contacts").set("X-Forwarded-For", ip).send(contacto);

beforeEach(async () => {
  await pool.query("TRUNCATE contactos RESTART IDENTITY");
});

after(async () => {
  await pool.end();
});

describe("límite de envíos detrás de un proxy", () => {
  it("con un proxy de confianza cuenta cada visitante por separado", async () => {
    const app = createApp({ trustProxy: 1 });

    for (let i = 1; i <= 5; i++) {
      const res = await enviarDesde(app, "203.0.113.10");
      assert.equal(res.status, 201, `el envío ${i} debía ser 201`);
    }

    const bloqueado = await enviarDesde(app, "203.0.113.10");
    assert.equal(bloqueado.status, 429);

    const otroVisitante = await enviarDesde(app, "203.0.113.20");
    assert.equal(otroVisitante.status, 201);
  });

  it("sin proxy de confianza, X-Forwarded-For no sirve para saltarse el límite", async () => {
    // express-rate-limit avisa por consola de que llega la cabecera sin proxy configurado
    mock.method(console, "error", () => {});
    const app = createApp({ trustProxy: 0 });

    for (let i = 1; i <= 5; i++) {
      const res = await enviarDesde(app, `203.0.113.${i}`);
      assert.equal(res.status, 201, `el envío ${i} debía ser 201`);
    }

    const res = await enviarDesde(app, "203.0.113.99");
    assert.equal(res.status, 429);
  });
});
