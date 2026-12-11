import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db } from './db.js';

const app = express();
const PORT = process.env.PORT || 3000;
const DOMAIN = process.env.EMAIL_DOMAIN || 'local.test';
const TTL = Number(process.env.INBOX_TTL_HOURS || 24);

const __dirname = path.dirname(fileURLToPath(import.meta.url));

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '256kb' }));

app.use('/api/', rateLimit({
  windowMs: 60000,
  limit: 60
}));

function cleanup() {
  db.prepare('DELETE FROM inboxes WHERE expires_at <= ?')
    .run(new Date().toISOString());
}

setInterval(cleanup, 60000).unref();

app.get('/api/config', (req, res) => {
  res.json({ domain: DOMAIN, ttlHours: TTL });
});

app.post('/api/inboxes', (req, res) => {
  cleanup();

  const name = String(req.body.name || '').trim().toLowerCase();

  if (!/^[a-z0-9][a-z0-9._]{1,28}[a-z0-9]$/.test(name) || name.includes('..')) {
    return res.status(400).json({ error: 'Invalid email name.' });
  }

  const now = new Date();
  const expiry = new Date(now.getTime() + TTL * 3600000);

  try {
    db.prepare(`
      INSERT INTO inboxes
      (local_part, created_at, expires_at)
      VALUES (?, ?, ?)
    `).run(name, now.toISOString(), expiry.toISOString());

    res.status(201).json({
      email: `${name}@${DOMAIN}`,
      expiresAt: expiry.toISOString()
    });

  } catch (error) {
    if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return res.status(409).json({
        error: 'This email name is already taken.'
      });
    }

    res.status(500).json({ error: 'Server error.' });
  }
});

app.get('/api/inboxes/:name/messages', (req, res) => {
  cleanup();

  const name = req.params.name.toLowerCase();

  const inbox = db.prepare(
    'SELECT * FROM inboxes WHERE local_part = ?'
  ).get(name);

  if (!inbox) {
    return res.status(404).json({ error: 'Inbox not found.' });
  }

  const messages = db.prepare(`
    SELECT id, sender, subject,
    text_body AS text,
    received_at AS receivedAt
    FROM messages
    WHERE inbox_id = ?
    ORDER BY received_at DESC
    LIMIT 50
  `).all(inbox.id);

  res.json({
    email: `${name}@${DOMAIN}`,
    expiresAt: inbox.expires_at,
    messages
  });
});

app.use(express.static(
  path.join(__dirname, '..', 'public')
));

app.listen(PORT, () => {
  console.log(`NIOSMAIL running on port ${PORT}`);
});
