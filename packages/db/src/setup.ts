import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import type { Db } from './client.ts';
import { loadSampleData } from './seed.ts';

const migrationsFolder = fileURLToPath(new URL('../drizzle', import.meta.url));

/** Creates or updates the tables and, if asked, loads the sample data into an empty database. */
export async function setupDatabase(db: Db, { seed }: { seed: boolean }): Promise<boolean> {
  await migrate(db, { migrationsFolder });
  return seed ? loadSampleData(db, new Date()) : false;
}
