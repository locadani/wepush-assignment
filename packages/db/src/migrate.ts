// The one-time step that runs before the API and the worker start (decision 75).
import { createDb } from './client.ts';
import { setupDatabase } from './setup.ts';

const { DATABASE_URL, SEED_DATA = 'true' } = process.env;
if (!DATABASE_URL) throw new Error('DATABASE_URL is not set');
if (SEED_DATA !== 'true' && SEED_DATA !== 'false') {
  throw new Error(`SEED_DATA must be "true" or "false", not "${SEED_DATA}"`);
}

const db = createDb(DATABASE_URL);
try {
  const seeded = await setupDatabase(db, { seed: SEED_DATA === 'true' });
  console.log(`Database ready. Sample data ${seeded ? 'loaded' : 'not loaded'}.`);
} finally {
  await db.$client.end();
}
