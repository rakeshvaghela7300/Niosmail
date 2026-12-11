import pg from 'pg';

const { Pool } = pg;

export const db = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false
  }
});

await db.query(`
  CREATE TABLE IF NOT EXISTS inboxes (
    id BIGSERIAL PRIMARY KEY,
    local_part TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL
  );

  CREATE TABLE IF NOT EXISTS messages (
    id BIGSERIAL PRIMARY KEY,
    inbox_id BIGINT NOT NULL REFERENCES inboxes(id) ON DELETE CASCADE,
    sender TEXT NOT NULL,
    subject TEXT NOT NULL DEFAULT '(no subject)',
    text_body TEXT NOT NULL DEFAULT '',
    html_body TEXT NOT NULL DEFAULT '',
    received_at TIMESTAMPTZ NOT NULL
  );
`);
