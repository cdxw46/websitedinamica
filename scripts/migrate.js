const db = require('../src/db');

db.migrate()
  .then(async () => {
    console.log('Database migrated successfully.');
    await db.close();
  })
  .catch(async (error) => {
    console.error(error);
    await db.close();
    process.exit(1);
  });
