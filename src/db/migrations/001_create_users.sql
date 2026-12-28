-- Usuários do simulador. A senha nunca é guardada: só o hash (bcrypt).
CREATE TABLE users (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text        NOT NULL UNIQUE,
  password_hash text        NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),

  -- O e-mail é sempre guardado em minúsculas, para "Ana@x.com" e "ana@x.com"
  -- não virarem duas contas.
  CONSTRAINT users_email_lowercase CHECK (email = lower(email))
);