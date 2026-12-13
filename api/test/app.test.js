const test = require('node:test');
const assert = require('node:assert');
const { createApp } = require('../app');

// fetch с таймаутом: если обработчик "завис" и не отвечает, тест падает за 3 секунды,
// а не висит бесконечно и не блокирует весь конвейер.
const http = (url, opts = {}) => fetch(url, { ...opts, signal: AbortSignal.timeout(3000) });

// Заглушка вместо настоящей БД: handler решает, что вернуть на запрос.
function fakePool(handler = async () => ({ rows: [] })) {
  const calls = [];
  return {
    calls,
    query: async (sql, params) => {
      calls.push({ sql, params });
      return handler(sql, params);
    },
  };
}

// Поднимает приложение на случайном свободном порту и даёт удобный fetch.
async function start(pool) {
  const server = createApp(pool).listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  return { base, close: () => new Promise((r) => server.close(r)) };
}

test('GET /healthz всегда отвечает ok, даже если БД лежит', async () => {
  const app = await start(fakePool(async () => { throw new Error('db down'); }));
  const res = await http(`${app.base}/healthz`);
  assert.strictEqual(res.status, 200);
  assert.strictEqual(await res.text(), 'ok');
  await app.close();
});

test('GET /readyz: 200 когда БД отвечает, 503 когда нет', async () => {
  let app = await start(fakePool());
  assert.strictEqual((await http(`${app.base}/readyz`)).status, 200);
  await app.close();

  app = await start(fakePool(async () => { throw new Error('db down'); }));
  assert.strictEqual((await http(`${app.base}/readyz`)).status, 503);
  await app.close();
});

test('GET /api/info возвращает имя пода и версию', async () => {
  process.env.APP_VERSION = '7';
  const app = await start(fakePool());
  const body = await (await http(`${app.base}/api/info`)).json();
  assert.strictEqual(body.version, '7');
  assert.ok(body.pod.length > 0);
  await app.close();
  delete process.env.APP_VERSION;
});

test('GET /api/notes отдаёт строки из БД', async () => {
  const rows = [{ id: 2, text: 'вторая' }, { id: 1, text: 'первая' }];
  const app = await start(fakePool(async () => ({ rows })));
  const res = await http(`${app.base}/api/notes`);
  assert.strictEqual(res.status, 200);
  assert.deepStrictEqual(await res.json(), rows);
  await app.close();
});

test('POST /api/notes сохраняет обрезанный текст и отвечает 201', async () => {
  const pool = fakePool(async (sql, params) => ({ rows: [{ id: 5, text: params[0] }] }));
  const app = await start(pool);
  const res = await http(`${app.base}/api/notes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: '  привет  ' }),
  });
  assert.strictEqual(res.status, 201);
  assert.deepStrictEqual(await res.json(), { id: 5, text: 'привет' });
  assert.deepStrictEqual(pool.calls[0].params, ['привет']);
  await app.close();
});

test('POST /api/notes: пустой, пробельный или не строковый текст даёт 400 и не трогает БД', async () => {
  const pool = fakePool();
  const app = await start(pool);
  for (const body of [{}, { text: '' }, { text: '   ' }, { text: 123 }]) {
    const res = await http(`${app.base}/api/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    assert.strictEqual(res.status, 400, JSON.stringify(body));
  }
  assert.strictEqual(pool.calls.length, 0);
  await app.close();
});

test('DELETE /api/notes/:id удаляет и отвечает 204', async () => {
  const pool = fakePool();
  const app = await start(pool);
  const res = await http(`${app.base}/api/notes/3`, { method: 'DELETE' });
  assert.strictEqual(res.status, 204);
  assert.deepStrictEqual(pool.calls[0].params, ['3']);
  await app.close();
});

test('DELETE /api/notes/abc: нечисловой id даёт 400 и не доходит до БД', async () => {
  const pool = fakePool();
  const app = await start(pool);
  const res = await http(`${app.base}/api/notes/abc`, { method: 'DELETE' });
  assert.strictEqual(res.status, 400);
  assert.strictEqual(pool.calls.length, 0);
  await app.close();
});

test('сбой БД в обработчике даёт 500, а процесс остаётся жив', async () => {
  const app = await start(fakePool(async () => { throw new Error('boom'); }));
  const res = await http(`${app.base}/api/notes`);
  assert.strictEqual(res.status, 500);
  // сервер всё ещё отвечает после ошибки
  assert.strictEqual((await http(`${app.base}/healthz`)).status, 200);
  await app.close();
});
