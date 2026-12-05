const express = require('express');
const os = require('os');
const { Pool } = require('pg');

const app = express();
app.use(express.json());

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: 5432,
  user: process.env.DB_USER || 'demo',
  password: process.env.DB_PASSWORD || 'demo',
  database: process.env.DB_NAME || 'demo',
});

async function initDb(retries = 20) {
  for (let i = 0; i < retries; i++) {
    try {
      await pool.query(`CREATE TABLE IF NOT EXISTS notes (
        id SERIAL PRIMARY KEY,
        text TEXT NOT NULL,
        created_at TIMESTAMPTZ DEFAULT now())`);
      return;
    } catch (e) {
      console.log('DB not ready, retry...', e.message);
      await new Promise(r => setTimeout(r, 3000));
    }
  }
  process.exit(1);
}

// liveness: процесс жив
app.get('/healthz', (_, res) => res.send('ok'));

// readiness: есть связь с БД
app.get('/readyz', async (_, res) => {
  try { await pool.query('SELECT 1'); res.send('ready'); }
  catch { res.status(503).send('db unavailable'); }
});

app.get('/api/info', (_, res) =>
  res.json({ pod: os.hostname(), version: process.env.APP_VERSION || 'dev' }));

app.get('/api/notes', async (_, res) => {
  const r = await pool.query('SELECT * FROM notes ORDER BY id DESC LIMIT 20');
  res.json(r.rows);
});

app.post('/api/notes', async (req, res) => {
  const text = (req.body.text || '').trim();
  if (!text) return res.status(400).json({ error: 'text required' });
  const r = await pool.query('INSERT INTO notes(text) VALUES($1) RETURNING *', [text]);
  res.status(201).json(r.rows[0]);
});

app.delete('/api/notes/:id', async (req, res) => {
  await pool.query('DELETE FROM notes WHERE id = $1', [req.params.id]);
  res.status(204).end();
});

initDb().then(() => {
  const server = app.listen(3000, () => console.log('api on :3000'));
  process.on('SIGTERM', () => server.close(() => pool.end(() => process.exit(0))));
});