import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export function isPostgresConfigured(): boolean {
  return Boolean(
    process.env['SQL_HOST'] &&
      process.env['SQL_USER'] &&
      process.env['SQL_PASSWORD'] &&
      process.env['SQL_DB_NAME']
  );
}

export const createPool = () => {
  if (!global._postgresPool) {
    const host = (process.env['SQL_HOST'] || '').trim();
    const isUnixSocket = host.startsWith('/');
    const isLocalHost =
      isUnixSocket || host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '';
    const rawPort = Number(process.env['SQL_PORT']);
    const port = !isUnixSocket && Number.isInteger(rawPort) && rawPort > 0 && rawPort <= 65535 ? rawPort : undefined;

    const sslSetting = (process.env['SQL_SSL'] || '').trim().toLowerCase();
    const sslCa = (process.env['SQL_SSL_CA'] || '').trim();
    const ssl =
      sslSetting === 'false' || isUnixSocket
        ? false
        : sslCa
        ? { ca: sslCa, rejectUnauthorized: true }
        : sslSetting === 'true' || !isLocalHost
        ? { rejectUnauthorized: true }
        : false;

    global._postgresPool = new Pool({
      host: host || undefined,
      ...(port ? { port } : {}),
      user: process.env['SQL_USER'],
      password: process.env['SQL_PASSWORD'],
      database: process.env['SQL_DB_NAME'],
      ssl,
      max: 10,
      connectionTimeoutMillis: 15000,
    });

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
