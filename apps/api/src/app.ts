// The API of API.md, built on a database connection so that tests can use their own.
import { advertisers, creators, type Db } from '@wepush/db';
import { asc } from 'drizzle-orm';
import Fastify from 'fastify';
import { advertiserRoutes } from './advertisers.ts';
import type { UsersResponse } from './contract.ts';
import { creatorRoutes } from './creators.ts';
import { handleErrors } from './errors.ts';
import { startRoutes } from './start.ts';
import { newUserRoutes } from './users.ts';

export function buildApp(db: Db, { logger = true }: { logger?: boolean } = {}) {
  const app = Fastify({ logger });
  handleErrors(app);

  // The header's name of the acting user.
  app.get('/api/users', async (): Promise<UsersResponse> => ({
    advertisers: await db.select({ id: advertisers.id, name: advertisers.name }).from(advertisers).orderBy(asc(advertisers.id)),
    creators: await db.select({ id: creators.id, name: creators.name }).from(creators).orderBy(asc(creators.id)),
  }));

  startRoutes(app, db);
  newUserRoutes(app, db);
  advertiserRoutes(app, db);
  creatorRoutes(app, db);
  return app;
}
