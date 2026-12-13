const { Pool } = require('pg');
const { createApp } = require('./app');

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
      console.log('db ready');
      return;
    } catch (e) {
      console.log('DB not ready, retry...', e.message);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
  process.exit(1);
}

const app = createApp(pool);

// Порт открывается сразу, а БД готовится в фоне: /healthz отвечает всегда,
// /readyz станет "ready" только когда БД доступна.
const server = app.listen(3000, () => console.log('api on :3000'));
initDb();

process.on('SIGTERM', () => server.close(() => pool.end(() => process.exit(0))));
