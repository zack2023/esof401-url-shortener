// Prometheus metrics for the app.
// Prometheus will visit GET /metrics every few seconds and read these numbers.

const client = require('@prometheus-io/client');

// A registry is the list of all metrics we expose.
const register = new client.Registry();

// Built-in Node.js metrics: memory, CPU, event-loop lag...
client.collectDefaultMetrics({ register });

// Counter: a number that only goes up. One per (method, route, status).
const httpRequests = new client.Counter({
  name: 'http_requests_total',
  help: 'Number of HTTP requests',
  labelNames: ['method', 'route', 'status'],
  registers: [register],
});

// Histogram: puts each request's duration into "buckets" (0.005s, 0.01s, ...)
// so Grafana can calculate averages and percentiles (e.g. 95% of requests < X).
const httpDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'How long HTTP requests take, in seconds',
  labelNames: ['method', 'route', 'status'],
  buckets: [0.001, 0.0025, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5],
  registers: [register],
});

// Gauge: a number that can go up and down. Here: how many short links exist.
const linksStored = new client.Gauge({
  name: 'shortener_links_stored',
  help: 'Number of short links currently stored',
  registers: [register],
});

module.exports = { register, httpRequests, httpDuration, linksStored };
