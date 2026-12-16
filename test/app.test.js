// Automated tests, run with `npm test` (Node's built-in test runner).
// Each test starts the real app on a random free port and sends real HTTP
// requests to it, the same way a browser or Prometheus would.

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('../src/app');

let server;
let base;

before(async () => {
  server = createApp().listen(0); // 0 = "pick any free port"
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

test('GET /health says the app is ok', async () => {
  const res = await fetch(`${base}/health`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, 'ok');
});

test('a URL can be shortened and the short link redirects to it', async () => {
  const created = await fetch(`${base}/api/shorten`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: 'https://example.com/page' }),
  });
  assert.equal(created.status, 201);
  const { code } = await created.json();
  assert.match(code, /^[A-Za-z0-9_-]{6}$/);

  const followed = await fetch(`${base}/r/${code}`, { redirect: 'manual' });
  assert.equal(followed.status, 302);
  assert.equal(followed.headers.get('location'), 'https://example.com/page');

  const list = await (await fetch(`${base}/api/links`)).json();
  assert.equal(list.links.find((l) => l.code === code).hits, 1);
});

test('an invalid URL is rejected with 400', async () => {
  const res = await fetch(`${base}/api/shorten`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: 'not a url' }),
  });
  assert.equal(res.status, 400);
});

test('an unknown short code gives 404', async () => {
  const res = await fetch(`${base}/r/nope00`, { redirect: 'manual' });
  assert.equal(res.status, 404);
});

test('a simulated failure gives 500', async () => {
  const res = await fetch(`${base}/api/simulate?fail=true`);
  assert.equal(res.status, 500);
});

test('GET /metrics exposes the request counter for Prometheus', async () => {
  const res = await fetch(`${base}/metrics`);
  assert.equal(res.status, 200);
  const text = await res.text();
  assert.match(text, /http_requests_total\{method="GET",route="\/health",status="200"\}/);
  assert.match(text, /http_request_duration_seconds_bucket/);
});
