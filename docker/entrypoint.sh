#!/bin/sh
set -e

# 1) Migraciones siempre al arrancar (idempotente: no hay nada que correr dos veces)
node node_modules/node-pg-migrate/bin/node-pg-migrate.js up

# 2) Admin persistente: solo si el .env del servidor define credenciales.
#    create-admin es idempotente (upsert por email), así que puede correr en cada
#    arranque sin riesgo. Si falla (p.ej. contraseña < 12 caracteres) el contenedor
#    se reinicia y el error queda visible en "docker compose logs api".
if [ -n "$ADMIN_EMAIL" ] && [ -n "$ADMIN_PASSWORD" ]; then
  node scripts/create-admin.js
fi

# 3) Arranque normal (exec: node pasa a ser el proceso del contenedor)
exec node src/server.js
