// Starts the web server. Kept separate from app.js so tests can use the app
// without opening a real port.

const { createApp } = require('./app');
const log = require('./logger');

const PORT = Number(process.env.PORT) || 3000;

const server = createApp().listen(PORT, () => {
  log.info('server started', { port: PORT });
});

// `docker stop` sends SIGTERM: finish open requests, then exit cleanly.
process.on('SIGTERM', () => {
  log.info('shutting down');
  server.close(() => process.exit(0));
});
