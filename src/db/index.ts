import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
  var _drizzleDb: NodePgDatabase<typeof schema> | undefined;
}

export function getMissingPostgresEnvVars(): string[] {
  const required = ['SQL_HOST', 'SQL_USER', 'SQL_PASSWORD', 'SQL_DB_NAME'] as const;
  return required.filter((key) => !(process.env[key] || '').trim());
}

export function isPostgresConfigured(): boolean {
  return getMissingPostgresEnvVars().length === 0;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const host = (process.env['SQL_HOST'] || '').trim();
    const isUnixSocket = host.startsWith('/');
    const isLocalHost =
      isUnixSocket || host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '';
    const rawPort = Number(process.env['SQL_PORT']);
    const port =
      !isUnixSocket && Number.isInteger(rawPort) && rawPort > 0 && rawPort <= 65535
        ? rawPort
        : undefined;

    const sslSetting = (process.env['SQL_SSL'] || '').trim().toLowerCase();
    const sslCa = (process.env['SQL_SSL_CA'] || '').trim().replace(/\\n/g, '\n');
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
      max: isUnixSocket ? 10 : 5,
      connectionTimeoutMillis: 15000,
    });

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

export function getDb(): NodePgDatabase<typeof schema> {
  if (!global._drizzleDb) {
    global._drizzleDb = drizzle(createPool(), { schema });
  }
  return global._drizzleDb;
}

export const db: NodePgDatabase<typeof schema> = new Proxy(
  {} as NodePgDatabase<typeof schema>,
  {
    get(_target, prop, receiver) {
      const realDb = getDb();
      const value = Reflect.get(realDb, prop, receiver);
      return typeof value === 'function' ? value.bind(realDb) : value;
    },
  }
);
