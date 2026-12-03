// The API process.
import { createDb } from '@wepush/db';
import { buildApp } from './app.ts';

const { DATABASE_URL } = process.env;
if (!DATABASE_URL) throw new Error('DATABASE_URL is not set');

const db = createDb(DATABASE_URL);
const app = buildApp(db);

// Docker stops containers with SIGTERM, which Node ignores when it is the first process.
process.on('SIGTERM', async () => {
  await app.close();
  await db.$client.end();
});

await app.listen({ host: '0.0.0.0', port: 3000 });
