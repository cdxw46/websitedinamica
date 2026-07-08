const { createApp } = require('./app');
const db = require('./db');

const port = Number(process.env.PORT || 3000);

async function start() {
  await db.migrate();

  const app = createApp();
  const server = app.listen(port, () => {
    console.log(`Foro Coches listening on http://localhost:${port}`);
  });

  function shutdown() {
    server.close(async () => {
      await db.close();
      process.exit(0);
    });
  }

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

start().catch((error) => {
  console.error(error);
  process.exit(1);
});
