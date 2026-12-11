import type { Pool } from '../db/index.js';

export async function pingDatabase(pool: Pool): Promise<void> {
  await pool.query('select 1');
}
