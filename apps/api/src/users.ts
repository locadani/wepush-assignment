// Creation of advertisers and creators (decision 133). There is no editing or deleting.
import { sampleProfileLink } from '@wepush/core';
import { advertisers, creators, socialMedia, type Db } from '@wepush/db';
import type { FastifyInstance } from 'fastify';
import type { NewUserResponse } from './contract.ts';
import { invalid, readNewAdvertiser, readNewCreator } from './validation.ts';

export function newUserRoutes(app: FastifyInstance, db: Db) {
  app.post('/api/advertisers', async (request, reply) => {
    const advertiser = readNewAdvertiser(request.body);
    const [row] = await db.insert(advertisers).values(advertiser).returning({ id: advertisers.id });
    const response: NewUserResponse = { id: row!.id };
    return reply.status(201).send(response);
  });

  // The creator and all profiles are saved together or not at all.
  app.post('/api/creators', async (request, reply) => {
    const { name, profiles } = readNewCreator(request.body);
    const response: NewUserResponse = await db.transaction(async (tx) => {
      const [creator] = await tx.insert(creators).values({ name }).returning({ id: creators.id });
      for (const [index, profile] of profiles.entries()) {
        // The only rule a valid new profile can break is the unique handle per platform.
        const saved = await tx
          .insert(socialMedia)
          .values({
            ...profile,
            creatorId: creator!.id,
            profileLink: sampleProfileLink(profile.platform, profile.handle),
          })
          .onConflictDoNothing({ target: [socialMedia.platform, socialMedia.handle] })
          .returning({ id: socialMedia.id });
        if (saved.length === 0) invalid({ [`profiles.${index}.handle`]: 'This handle is already used on this platform' });
      }
      return { id: creator!.id };
    });
    return reply.status(201).send(response);
  });
}
