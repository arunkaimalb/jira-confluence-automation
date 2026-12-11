import pg from 'pg';
import type { Logger } from '../logger.js';

export type Pool = pg.Pool;

export function createPool(connectionString: string, logger: Logger): Pool {
  const pool = new pg.Pool({ connectionString, max: 10, connectionTimeoutMillis: 2000 });
  // Without a listener, an error on an idle client (for example the database restarting) crashes the process.
  pool.on('error', (error) => logger.error({ err: error.message }, 'idle database client error'));
  return pool;
}
