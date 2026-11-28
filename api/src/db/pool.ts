import sql from 'mssql';

let pool: sql.ConnectionPool | null = null;

/** Builds the SQL Server config from environment variables. */
export function dbConfig(): sql.config {
  return {
    server: process.env.DB_HOST ?? 'localhost',
    port: Number(process.env.DB_PORT ?? 1433),
    database: process.env.DB_NAME ?? 'apinvoices',
    user: process.env.DB_USER ?? 'sa',
    password: process.env.DB_PASSWORD ?? 'ApInvoices!2026',
    options: { encrypt: true, trustServerCertificate: process.env.DB_TRUST_CERT !== 'false' },
    pool: { max: 10 },
  };
}

export async function getPool(): Promise<sql.ConnectionPool> {
  if (!pool) {
    pool = await new sql.ConnectionPool(dbConfig()).connect();
  }
  return pool;
}

export async function closePool(): Promise<void> {
  await pool?.close();
  pool = null;
}
