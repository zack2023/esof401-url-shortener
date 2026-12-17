# URL Shortener: Package, Deploy and Observe

[![CI/CD](https://github.com/zack2023/esof401-url-shortener/actions/workflows/ci.yml/badge.svg)](https://github.com/zack2023/esof401-url-shortener/actions/workflows/ci.yml)

**ESOF401 Software Deployment and Maintenance, Final Assignment (2026-27)**
Mohamad Al Saleh · 20232022876 · İstanbul Nişantaşı University

A small URL shortener written in Node.js + Express. The app is deliberately small; the point of the
project is packaging it, deploying it automatically and making it observable.

![Architecture](docs/architecture.png)

The diagram source is `docs/architecture.html`; the screenshots used in the report are in `docs/screenshots/`.

## Endpoints

| Method | Path | What it does |
|---|---|---|
| `POST` | `/api/shorten` | Body `{"url": "https://..."}`. Returns a 6-character code and the short link (`201`), or `400` for an invalid URL |
| `GET` | `/r/:code` | Redirects (`302`) to the original URL, or `404` if the code is unknown |
| `GET` | `/api/links` | Lists every short link and how many times it was used |
| `GET` | `/api/simulate?delayMs=800&fail=true` | Demo endpoint: a slow and/or failing request, to show errors and latency in the monitoring tools |
| `GET` | `/health` | Health check: `{"status": "ok", ...}` |
| `GET` | `/metrics` | Metrics in Prometheus format |

Every request is logged as one JSON line with `level` (`info`, `warn`, `error`), `route`, `status`
and `durationMs`.

## Run it with Docker (recommended)

Needs Docker Engine with the Compose plugin (Docker Desktop, or on macOS `colima start`).

```bash
git clone https://github.com/zack2023/esof401-url-shortener.git
cd esof401-url-shortener
cp .env.example .env           # then edit .env and choose a Grafana admin password
docker compose up -d --build   # build the image and start everything in the background
docker compose ps              # the app should say "(healthy)"
./scripts/traffic.sh           # optional: 1 minute of demo traffic (normal, slow and failing requests)
```

| What | Where |
|---|---|
| The app | <http://localhost:3000/health> |
| Grafana dashboard (view without login; admin password from `.env`) | <http://localhost:3001> |
| Prometheus (targets, alerts) | <http://localhost:9090/targets>, <http://localhost:9090/alerts> |
| Loki (log storage, used through Grafana) | <http://localhost:3100/ready> |
| Alloy (log collector pipeline) | <http://localhost:12345> |

Stop everything with `docker compose down` (add `-v` to also delete the stored metrics and logs).

## Monitoring (Prometheus + Grafana)

- The app exposes `/metrics`: a request counter, a response-time histogram and a gauge of stored links.
- `monitoring/prometheus/prometheus.yml` scrapes `app:3000/metrics` every 5 seconds.
- `monitoring/prometheus/alerts.yml` has two alert rules: **AppDown** (app not reachable for 30 s) and
  **HighErrorRate** (more than 5% of requests return 5xx for 1 minute).
- Grafana is provisioned from files, so nothing has to be clicked: the Prometheus data source
  (`monitoring/grafana/provisioning/`) and the dashboard (`monitoring/grafana/dashboards/url-shortener.json`)
  with 7 panels: app up, links stored, error rate, total requests, requests per second, response time
  (p99, p95 and average) and errors by status code.

## Logging (Grafana Loki + Alloy), bonus tool

- The app writes one JSON line per event to stdout/stderr; Docker keeps these as container logs.
- **Alloy** (`monitoring/alloy/config.alloy`) finds the `url-shortener` container through the Docker socket,
  reads its logs, turns the JSON `level` field into a label and pushes the lines to Loki.
- **Loki** (`monitoring/loki/loki-config.yml`) stores them for 7 days on a local volume.
- In the Grafana dashboard, the **Logs** section has a **Log level** filter (info / warn / error) and a
  **Search logs** box, plus a chart of log lines per minute by level.
  The same query in Grafana → Explore: `{service="url-shortener", level="error"} |= "simulate"`.

## CI/CD pipeline (GitHub Actions)

`.github/workflows/ci.yml` runs on every push to `main`, in three stages that each wait for the one before:

1. **build**: `npm ci` and a syntax check of every source file
2. **test**: the automated tests (`npm test`)
3. **package**: builds the Docker image, starts it and checks `/health` (smoke test), then pushes it
   to GitHub Container Registry as `ghcr.io/zack2023/esof401-url-shortener:latest`

The registry login uses the temporary `GITHUB_TOKEN` of each run; no password is stored in the repository.
Runs: <https://github.com/zack2023/esof401-url-shortener/actions>

## Run it locally (without Docker)

Needs Node.js 22 or newer.

```bash
npm ci          # install the exact library versions from package-lock.json
npm test        # run the automated tests
npm start       # start on http://localhost:3000
```

Try it:

```bash
curl -X POST localhost:3000/api/shorten -H 'Content-Type: application/json' -d '{"url":"https://example.com"}'
curl -i localhost:3000/r/<code>
curl localhost:3000/health
```

## Project layout

```
src/app.js       routes, request logging and metrics
src/server.js    starts the server, handles shutdown
src/logger.js    structured JSON logger
src/metrics.js   Prometheus metrics (counter, histogram, gauge)
test/            automated tests (node --test)
```
