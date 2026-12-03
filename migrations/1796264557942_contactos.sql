-- Up Migration
CREATE TABLE contactos (
  id                     integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombres                varchar(100)  NOT NULL,
  telefono               varchar(20)   NOT NULL,
  correo                 varchar(254)  NOT NULL,
  mensaje                varchar(2000) NOT NULL,
  privacidad_aceptada_at timestamptz,
  created_at             timestamptz   NOT NULL DEFAULT now()
);
CREATE INDEX contactos_created_at_idx ON contactos (created_at DESC);

-- Down Migration
DROP TABLE contactos;