// A tiny structured logger.
// Every log line is ONE JSON object on ONE line, so log tools (Loki, ELK...)
// can read fields like "level" and filter on them.

const SERVICE = 'url-shortener';
const STUDENT = process.env.STUDENT || 'Mohamad Al Saleh 20232022876';

function write(level, message, extra = {}) {
  const line = {
    time: new Date().toISOString(),
    level, // "info", "warn" or "error"
    service: SERVICE,
    student: STUDENT,
    message,
    ...extra, // any extra fields: route, status, durationMs, ...
  };
  // Errors go to stderr, everything else to stdout. Docker collects both.
  const out = level === 'error' ? process.stderr : process.stdout;
  out.write(JSON.stringify(line) + '\n');
}

module.exports = {
  info: (message, extra) => write('info', message, extra),
  warn: (message, extra) => write('warn', message, extra),
  error: (message, extra) => write('error', message, extra),
};
