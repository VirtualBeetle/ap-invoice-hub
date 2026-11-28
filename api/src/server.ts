import { createApp } from './app.js';
import { migrate } from './db/migrate.js';
import { getPool } from './db/pool.js';
import { MssqlStore } from './repo/mssqlStore.js';

const port = Number(process.env.PORT ?? 3000);

async function main() {
  if (process.env.RUN_MIGRATIONS !== 'false') {
    const applied = await migrate();
    if (applied.length) console.log(`Applied migrations: ${applied.join(', ')}`);
  }
  const app = createApp(new MssqlStore(await getPool()));
  app.listen(port, () => console.log(`API listening on http://localhost:${port}`));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
