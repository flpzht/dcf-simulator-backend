-- Áreas de trabalho salvas: a empresa e os 3 cenários, como o front as guarda
-- (versão, empresa, cenários e cenário ativo), dentro de um JSON.
CREATE TABLE workspaces (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  name       text        NOT NULL,
  data       jsonb       NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT workspaces_name_length CHECK (char_length(btrim(name)) BETWEEN 1 AND 100)
);

-- A lista do usuário é sempre pedida da mais recente para a mais antiga.
CREATE INDEX workspaces_user_updated_idx ON workspaces (user_id, updated_at DESC);