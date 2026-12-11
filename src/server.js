import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db } from './db.js';

const app = express();

const PORT = process.env.PORT || 3000;
const DOMAIN = process.env.MAIL_DOMAIN || 'local.test';
const TTL = Number(process.env.INBOX_TTL_HOURS || 24);
const WEBHOOK_SECRET = process.env.INBOUND_WEBHOOK_SECRET;

const __dirname = path.dirname(fileURLToPath(import.meta.url));

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '256kb' }));

app.use('/api/', rateLimit({
  windowMs: 60000,
  limit: 60
}));

async function cleanup() {
  await db.query('DELETE FROM inboxes WHERE expires_at <= NOW()');
}

setInterval(() => {
  cleanup().catch(console.error);
}, 60000).unref();

app.get('/api/config', (req, res) => {
  res.json({
    domain: DOMAIN,
    ttlHours: TTL
  });
});

app.post('/api/inboxes', async (req, res) => {
  try {
    await cleanup();

    const name = String(req.body.name || '').trim().toLowerCase();

    if (!/^[a-z0-9][a-z0-9._-]{1,28}[a-z0-9]$/.test(name) || name.includes('..')) {
      return res.status(400).json({ error: 'Invalid email name.' });
    }

    const result = await db.query(
      `INSERT INTO inboxes (local_part, created_at, expires_at)
       VALUES ($1, NOW(), NOW() + ($2 * INTERVAL '1 hour'))
       RETURNING local_part, expires_at`,
      [name, TTL]
    );

    res.status(201).json({
      email: `${result.rows[0].local_part}@${DOMAIN}`,
      expiresAt: result.rows[0].expires_at
    });

  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({ error: 'This email name is already taken.' });
    }

    console.error(error);
    res.status(500).json({ error: 'Server error.' });
  }
});

app.get('/api/inboxes/:name/messages', async (req, res) => {
  try {
    await cleanup();

    const name = req.params.name.toLowerCase();

    const inbox = await db.query(
      'SELECT local_part, expires_at FROM inboxes WHERE local_part = $1 AND expires_at > NOW()',
      [name]
    );

    if (!inbox.rows.length) {
      return res.status(404).json({ error: 'Inbox not found.' });
    }

    const messages = await db.query(
      `SELECT id, sender, subject, text_body AS text,
              html_body AS html, received_at
       FROM messages
       WHERE inbox_id = (
         SELECT id FROM inboxes WHERE local_part = $1
       )
       ORDER BY received_at DESC
       LIMIT 50`,
      [name]
    );

    res.json({
      email: `${name}@${DOMAIN}`,
      expiresAt: inbox.rows[0].expires_at,
      messages: messages.rows
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error.' });
  }
});

app.post('/api/inbound', async (req, res) => {
  try {
    const expected = WEBHOOK_SECRET;
    const supplied = req.get('x-niosmail-secret');

    if (!expected || supplied !== expected) {
      return res.status(401).json({ error: 'Unauthorized.' });
    }

    const to = String(req.body.to || '').toLowerCase().trim();
    const at = to.lastIndexOf('@');

    if (at < 1 || to.slice(at + 1) !== DOMAIN) {
      return res.status(400).json({ error: 'Invalid recipient.' });
    }

    const name = to.slice(0, at);

    await cleanup();

    const inbox = await db.query(
      'SELECT id FROM inboxes WHERE local_part = $1 AND expires_at > NOW()',
      [name]
    );

    if (!inbox.rows.length) {
      return res.status(404).json({ error: 'Inbox not found.' });
    }

    const sender = String(req.body.from || '').slice(0, 254);
    const subject = String(req.body.subject || '(no subject)').slice(0, 998);
    const text = String(req.body.text || '').slice(0, 100000);
    const html = String(req.body.html || '').slice(0, 100000);

    if (!sender || (!text && !html)) {
      return res.status(400).json({ error: 'Invalid message.' });
    }

    const result = await db.query(
      `INSERT INTO messages
       (inbox_id, sender, subject, text_body, html_body, received_at)
       VALUES ($1, $2, $3, $4, $5, NOW())
       RETURNING id`,
      [inbox.rows[0].id, sender, subject, text, html]
    );

    res.status(201).json({
      success: true,
      messageId: result.rows[0].id
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error.' });
  }
});

app.use(express.static(path.join(__dirname, '../public')));

app.listen(PORT, () => {
  console.log(`NIOSMAIL running on port ${PORT}`);
});
