import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import sql from 'mssql';
import { closePool, dbConfig, getPool } from './pool.js';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations');

/** Creates the database if needed, then applies each migrations/*.sql file once, in order. */
export async function migrate(): Promise<string[]> {
  const cfg = dbConfig();
  const master = await new sql.ConnectionPool({ ...cfg, database: 'master' }).connect();
  await master.request().query(`IF DB_ID(N'${cfg.database}') IS NULL CREATE DATABASE [${cfg.database}]`);
  await master.close();

  const pool = await getPool();
  await pool.request().query(`
    IF OBJECT_ID('schema_migrations') IS NULL
      CREATE TABLE schema_migrations (name NVARCHAR(200) PRIMARY KEY, applied_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME())`);
  const done = new Set(
    (await pool.request().query<{ name: string }>('SELECT name FROM schema_migrations')).recordset.map((r) => r.name),
  );

  const applied: string[] = [];
  for (const file of (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort()) {
    if (done.has(file)) continue;
    const tx = new sql.Transaction(pool);
    await tx.begin();
    try {
      await new sql.Request(tx).batch(await readFile(path.join(dir, file), 'utf8'));
      await new sql.Request(tx).input('name', sql.NVarChar, file).query('INSERT INTO schema_migrations (name) VALUES (@name)');
      await tx.commit();
      applied.push(file);
    } catch (err) {
      await tx.rollback();
      throw new Error(`Migration ${file} failed: ${(err as Error).message}`);
    }
  }
  return applied;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  migrate()
    .then((applied) => console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'Database is up to date'))
    .catch((err) => { console.error(err); process.exitCode = 1; })
    .finally(() => closePool());
}
