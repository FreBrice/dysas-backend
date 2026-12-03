-- Up Migration
CREATE TABLE usuarios (
  id            integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email         text        NOT NULL UNIQUE CHECK (email = lower(email)),
  password_hash text        NOT NULL,
  role          text        NOT NULL DEFAULT 'admin' CHECK (role = 'admin'),
  created_at    timestamptz NOT NULL DEFAULT now()
);

-- Down Migration
DROP TABLE usuarios;