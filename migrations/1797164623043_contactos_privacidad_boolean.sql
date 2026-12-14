-- Up Migration
ALTER TABLE contactos ADD COLUMN privacidad boolean NOT NULL DEFAULT false;
-- Las filas existentes se crearon con la privacidad aceptada (el esquema anterior solo admitía true)
UPDATE contactos SET privacidad = privacidad_aceptada_at IS NOT NULL;

-- Down Migration
ALTER TABLE contactos DROP COLUMN privacidad;
