// The web application: routes, request logging and metrics.
// createApp() builds a fresh app (with its own empty storage) so tests
// can start a clean copy every time.

const crypto = require('node:crypto');
const express = require('express');
const log = require('./logger');
const metrics = require('./metrics');

function createApp() {
  const app = express();
  const links = new Map(); // code -> { url, hits, createdAt }  (in memory)

  app.use(express.json()); // read JSON request bodies into req.body

  // ---- 1. Measure + log every request -------------------------------------
  app.use((req, res, next) => {
    const start = process.hrtime.bigint();

    // 'finish' fires after the response has been sent.
    res.on('finish', () => {
      const seconds = Number(process.hrtime.bigint() - start) / 1e9;
      // Use the route pattern (/r/:code), not the real path (/r/aB3x9Q),
      // so metrics do not get one line per short code.
      const route = req.route ? req.baseUrl + req.route.path : 'unmatched';
      const labels = { method: req.method, route, status: res.statusCode };

      metrics.httpRequests.inc(labels);
      metrics.httpDuration.observe(labels, seconds);

      // Prometheus calls /metrics every few seconds; logging it would be noise.
      if (route === '/metrics' || route === '/health') return;

      const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
      log[level]('request completed', {
        method: req.method,
        route,
        status: res.statusCode,
        durationMs: Math.round(seconds * 1000),
        ...(res.locals.problem && { problem: res.locals.problem }),
      });
    });
    next();
  });

  // ---- 2. Routes ----------------------------------------------------------

  // Health check: Docker and people use this to see if the app is alive.
  app.get('/health', (req, res) => {
    res.json({ status: 'ok', uptimeSeconds: Math.round(process.uptime()), links: links.size });
  });

  // Prometheus reads the numbers from here.
  app.get('/metrics', async (req, res) => {
    res.set('Content-Type', metrics.register.contentType);
    res.send(await metrics.register.metrics());
  });

  // Create a short link.  Body: { "url": "https://example.com" }
  app.post('/api/shorten', (req, res) => {
    const url = req.body?.url;
    if (!isValidUrl(url)) {
      res.locals.problem = 'invalid url';
      return res.status(400).json({ error: 'Send a JSON body like {"url": "https://example.com"}' });
    }
    const code = crypto.randomBytes(4).toString('base64url').slice(0, 6);
    links.set(code, { url, hits: 0, createdAt: new Date().toISOString() });
    metrics.linksStored.set(links.size);

    const shortUrl = `${req.protocol}://${req.get('host')}/r/${code}`;
    res.status(201).json({ code, shortUrl, url });
  });

  // Follow a short link: redirect to the original URL.
  app.get('/r/:code', (req, res) => {
    const link = links.get(req.params.code);
    if (!link) {
      res.locals.problem = 'unknown code';
      return res.status(404).json({ error: 'Short link not found' });
    }
    link.hits += 1;
    res.redirect(302, link.url);
  });

  // List all links with how many times each was used.
  app.get('/api/links', (req, res) => {
    const list = [...links].map(([code, l]) => ({ code, ...l }));
    res.json({ count: list.length, links: list });
  });

  // Demo endpoint for the observability tools: make a slow and/or failing
  // request on purpose, e.g. /api/simulate?delayMs=800&fail=true
  app.get('/api/simulate', async (req, res) => {
    const delayMs = Math.min(Number(req.query.delayMs) || 0, 5000);
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    if (req.query.fail === 'true') {
      throw new Error('Simulated failure for the observability demo');
    }
    res.json({ ok: true, delayMs });
  });

  // ---- 3. Anything else: 404, then the error handler ----------------------
  app.use((req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  // Express calls this when a route throws. Bad JSON from the client gives
  // status 400; any other error is our fault, so 500.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    const status = err.status && err.status < 500 ? err.status : 500;
    res.locals.problem = err.message;
    res.status(status).json({ error: status === 500 ? 'Internal server error' : err.message });
  });

  return app;
}

function isValidUrl(value) {
  if (typeof value !== 'string') return false;
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

module.exports = { createApp };
