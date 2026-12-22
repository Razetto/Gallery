CREATE TABLE users (
  id            TEXT PRIMARY KEY,
  username      TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
  created_at    INTEGER NOT NULL
);

-- Only a SHA-256 of the session token is stored, so a DB leak exposes no logins.
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions (user_id);

CREATE TABLE folders (
  id         TEXT PRIMARY KEY,
  owner_id   TEXT NOT NULL REFERENCES users (id),
  parent_id  TEXT REFERENCES folders (id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('public', 'private')),
  created_at INTEGER NOT NULL
);
CREATE INDEX folders_parent ON folders (parent_id);
CREATE UNIQUE INDEX folders_sibling_name
  ON folders (owner_id, ifnull(parent_id, ''), name COLLATE NOCASE);

CREATE TABLE images (
  id         TEXT PRIMARY KEY,           -- public id used in URLs
  storage_id TEXT NOT NULL UNIQUE,       -- R2 object key
  owner_id   TEXT NOT NULL REFERENCES users (id),
  folder_id  TEXT REFERENCES folders (id) ON DELETE CASCADE,
  name       TEXT NOT NULL,
  mime       TEXT NOT NULL,
  size       INTEGER NOT NULL,
  width      INTEGER,
  height     INTEGER,
  has_thumb  INTEGER NOT NULL DEFAULT 0,
  visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('public', 'private')),
  created_at INTEGER NOT NULL
);
CREATE INDEX images_folder ON images (folder_id);
CREATE INDEX images_created ON images (created_at DESC, id DESC);
