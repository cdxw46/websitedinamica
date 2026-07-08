CREATE TABLE IF NOT EXISTS topics (
  id BIGSERIAL PRIMARY KEY,
  title TEXT NOT NULL CHECK (length(trim(title)) >= 3),
  model TEXT NOT NULL CHECK (length(trim(model)) >= 2),
  category TEXT NOT NULL CHECK (category IN ('mecanica', 'electricos', 'clasicos', 'rutas', 'mercado')),
  content TEXT NOT NULL CHECK (length(trim(content)) >= 10),
  author TEXT NOT NULL CHECK (length(trim(author)) >= 2),
  views INTEGER NOT NULL DEFAULT 0,
  votes INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS replies (
  id BIGSERIAL PRIMARY KEY,
  topic_id BIGINT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
  author TEXT NOT NULL CHECK (length(trim(author)) >= 2),
  content TEXT NOT NULL CHECK (length(trim(content)) >= 3),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS topics_created_at_idx ON topics (created_at DESC);
CREATE INDEX IF NOT EXISTS topics_category_idx ON topics (category);
CREATE INDEX IF NOT EXISTS replies_topic_id_idx ON replies (topic_id, created_at ASC);
