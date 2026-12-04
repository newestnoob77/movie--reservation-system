-- PostgreSQL schema for the movie reservation system

ALTER TABLE users ADD COLUMN IF NOT EXISTS (
  id SERIAL PRIMARY KEY,
  username VARCHAR(100) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'customer'
  CHECK (role IN ('customer', 'admin')),
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login TIMESTAMPTZ,
  failed_login_attempts INT NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ
  );

CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);
