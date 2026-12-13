const express = require('express');
const os = require('os');

// Фабрика приложения: принимает "пул" соединений с БД снаружи.
// В проде сюда приходит настоящий pg.Pool, в тестах подставляется заглушка.
function createApp(pool) {
  const app = express();
  app.use(express.json());

  // Express 4 не ловит ошибки в async-обработчиках сам: без обёртки
  // упавший запрос к БД превращается в необработанный reject и роняет процесс.
  const wrap = (fn) => (req, res) =>
    Promise.resolve(fn(req, res)).catch((e) => {
      console.error('handler error:', e.message);
      res.status(500).json({ error: 'internal error' });
    });

  // liveness: процесс жив
  app.get('/healthz', (_, res) => res.send('ok'));

  // readiness: есть связь с БД
  app.get('/readyz', async (_, res) => {
    try { await pool.query('SELECT 1'); res.send('ready'); }
    catch { res.status(503).send('db unavailable'); }
  });

  app.get('/api/info', (_, res) =>
    res.json({ pod: os.hostname(), version: process.env.APP_VERSION || 'dev' }));

  app.get('/api/notes', wrap(async (_, res) => {
    const r = await pool.query('SELECT * FROM notes ORDER BY id DESC LIMIT 20');
    res.json(r.rows);
  }));

  app.post('/api/notes', wrap(async (req, res) => {
    const text = typeof req.body.text === 'string' ? req.body.text.trim() : '';
    if (!text) return res.status(400).json({ error: 'text required' });
    const r = await pool.query('INSERT INTO notes(text) VALUES($1) RETURNING *', [text]);
    res.status(201).json(r.rows[0]);
  }));

  app.delete('/api/notes/:id', wrap(async (req, res) => {
    if (!/^\d+$/.test(req.params.id)) return res.status(400).json({ error: 'bad id' });
    await pool.query('DELETE FROM notes WHERE id = $1', [req.params.id]);
    res.status(204).end();
  }));

  return app;
}

module.exports = { createApp };
