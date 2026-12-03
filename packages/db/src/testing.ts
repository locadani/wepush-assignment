// For tests only: a temporary database on a real PostgreSQL, dropped afterwards.
import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { createDb, type Db } from './client.ts';

const serverUrl = process.env.DATABASE_URL ?? 'postgres://postgres:postgres@127.0.0.1:5433/postgres';

/** Creates an empty database (no tables). Call `drop` when done. */
export async function createTestDatabase(): Promise<{ db: Db; drop: () => Promise<void> }> {
  const name = `wepush_test_${randomUUID().replaceAll('-', '')}`;
  const server = createDb(serverUrl);
  await server.execute(sql.raw(`create database ${name}`));
  const url = new URL(serverUrl);
  url.pathname = `/${name}`;
  const db = createDb(url.toString());

  async function drop() {
    await db.$client.end();
    await server.execute(sql.raw(`drop database if exists ${name} with (force)`));
    await server.$client.end();
  }
  return { db, drop };
}
