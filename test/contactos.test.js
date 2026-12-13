import assert from "node:assert/strict";
import { after, beforeEach, describe, it } from "node:test";
import request from "supertest";
import { createApp } from "../src/app.js";
import { pool } from "../src/config/db.js";
import { env } from "../src/config/env.js";

if (!new URL(env.databaseUrl).pathname.endsWith("_test")) {
  throw new Error(
    "Los tests solo pueden usar una base de datos que termine en _test.",
  );
}

const valido = {
  nombres: "Ana Pérez",
  telefono: "600 000 000",
  correo: "ana@example.com",
  mensaje: "Quiero una cocina a medida.",
  privacidad: true,
};

const enviar = (app, datos) => request(app).post("/api/contacts").send(datos);

async function contarContactos() {
  const { rows } = await pool.query(
    "SELECT count(*)::int AS total FROM contactos",
  );
  return rows[0].total;
}

beforeEach(async () => {
  await pool.query("TRUNCATE contactos RESTART IDENTITY");
});

after(async () => {
  await pool.end();
});

describe("POST /api/contacts", () => {
  it("guarda el contacto y responde 201 con el id", async () => {
    const res = await enviar(createApp(), valido);

    assert.equal(res.status, 201);
    assert.deepEqual(res.body, { id: 1 });

    const { rows } = await pool.query("SELECT * FROM contactos WHERE id = $1", [
      res.body.id,
    ]);
    assert.equal(rows[0].nombres, "Ana Pérez");
    assert.equal(rows[0].telefono, "600 000 000");
    assert.equal(rows[0].correo, "ana@example.com");
    assert.equal(rows[0].mensaje, "Quiero una cocina a medida.");
    assert.equal(rows[0].privacidad, true, "debe guardar la privacidad aceptada");
    assert.ok(
      rows[0].privacidad_aceptada_at instanceof Date,
      "debe guardar cuándo aceptó la privacidad",
    );
  });

  it("guarda el contacto aunque se rechace la privacidad", async () => {
    const res = await enviar(createApp(), { ...valido, privacidad: false });

    assert.equal(res.status, 201);
    assert.deepEqual(res.body, { id: 1 });

    const { rows } = await pool.query("SELECT * FROM contactos WHERE id = $1", [
      res.body.id,
    ]);
    assert.equal(rows[0].nombres, "Ana Pérez");
    assert.equal(rows[0].privacidad, false, "debe guardar la privacidad rechazada");
    assert.equal(
      rows[0].privacidad_aceptada_at,
      null,
      "no debe marcar fecha de aceptación si se rechazó",
    );
  });

  it("quita espacios y pasa el correo a minúsculas", async () => {
    const res = await enviar(createApp(), {
      nombres: "  Ana Pérez  ",
      telefono: " 600 000 000 ",
      correo: "  ANA@Example.COM ",
      mensaje: "  Quiero una cocina  ",
      privacidad: true,
    });

    assert.equal(res.status, 201);
    const { rows } = await pool.query("SELECT * FROM contactos WHERE id = $1", [
      res.body.id,
    ]);
    assert.equal(rows[0].nombres, "Ana Pérez");
    assert.equal(rows[0].correo, "ana@example.com");
    assert.equal(rows[0].mensaje, "Quiero una cocina");
  });

  const casosInvalidos = [
    [
      "falta nombres",
      { ...valido, nombres: undefined },
      "Escribe tus nombres.",
    ],
    [
      "nombres demasiado corto",
      { ...valido, nombres: "A" },
      "Los nombres deben tener al menos 2 caracteres.",
    ],
    [
      "nombres demasiado largo",
      { ...valido, nombres: "A".repeat(101) },
      "Los nombres no pueden superar los 100 caracteres.",
    ],
    [
      "falta teléfono",
      { ...valido, telefono: undefined },
      "Escribe tu teléfono.",
    ],
    [
      "teléfono con letras",
      { ...valido, telefono: "abc123" },
      "El teléfono no es válido.",
    ],
    ["falta correo", { ...valido, correo: undefined }, "Escribe tu correo."],
    [
      "correo sin dominio",
      { ...valido, correo: "ana@" },
      "El correo no es válido.",
    ],
    ["falta mensaje", { ...valido, mensaje: undefined }, "Escribe tu mensaje."],
    [
      "mensaje demasiado corto",
      { ...valido, mensaje: "Hola" },
      "El mensaje debe tener al menos 5 caracteres.",
    ],
    [
      "mensaje demasiado largo",
      { ...valido, mensaje: "a".repeat(2001) },
      "El mensaje no puede superar los 2000 caracteres.",
    ],
    [
      "falta la privacidad",
      { ...valido, privacidad: undefined },
      "Indica si aceptas o rechazas el aviso de privacidad.",
    ],
    [
      "privacidad como texto",
      { ...valido, privacidad: "true" },
      "Indica si aceptas o rechazas el aviso de privacidad.",
    ],
    ["cuerpo que no es un objeto", [], "Los datos enviados no son válidos."],
  ];

  for (const [nombre, datos, mensaje] of casosInvalidos) {
    it(`responde 400 y no guarda nada: ${nombre}`, async () => {
      const res = await enviar(createApp(), datos);

      assert.equal(res.status, 400);
      assert.deepEqual(res.body, { message: mensaje });
      assert.equal(await contarContactos(), 0);
    });
  }

  it("responde 400 si el JSON está mal formado", async () => {
    const res = await request(createApp())
      .post("/api/contacts")
      .set("Content-Type", "application/json")
      .send('{"nombres": "Ana"');

    assert.equal(res.status, 400);
    assert.deepEqual(res.body, { message: "La petición no es válida." });
  });

  it("responde 413 si el cuerpo supera 10 KB", async () => {
    const res = await enviar(createApp(), {
      ...valido,
      mensaje: "a".repeat(11_000),
    });

    assert.equal(res.status, 413);
    assert.deepEqual(res.body, { message: "La petición es demasiado grande." });
  });

  it("permite 5 envíos por hora y responde 429 al sexto", async () => {
    const app = createApp();

    for (let i = 1; i <= 5; i++) {
      const res = await enviar(app, valido);
      assert.equal(res.status, 201, `el envío ${i} debía ser 201`);
    }

    const res = await enviar(app, valido);
    assert.equal(res.status, 429);
    assert.deepEqual(res.body, {
      message: "Demasiados envíos. Inténtalo de nuevo en una hora.",
    });
    assert.equal(await contarContactos(), 5);
  });

  it("no cuenta los envíos inválidos para el límite", async () => {
    const app = createApp();

    for (let i = 0; i < 8; i++) {
      const res = await enviar(app, { ...valido, correo: "mal" });
      assert.equal(res.status, 400);
    }

    const res = await enviar(app, valido);
    assert.equal(res.status, 201);
  });
});
