// Entry point for `prisma db seed` (see prisma.config.ts / package.json).
// Wipes and reseeds inside one transaction so re-running is always safe.
import { existsSync } from 'node:fs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { seedReferenceData } from './seed/reference-data';
import { seedNamedOrders } from './seed/named-orders';
import { seedGeneratedOrders } from './seed/generated-orders';
import { seedHistory } from './seed/history';
import { seedAttachmentsAndComments } from './seed/attachments-and-comments';
import { assertSeedInvariants } from './seed/assertions';

// Prisma 7 requires an explicit driver adapter — no built-in query engine
// connection anymore. Runnable standalone (`tsx prisma/seed.ts`), so load
// .env here too rather than relying on prisma.config.ts having run first.
// See prisma.config.ts for why the file must be probed rather than `?.`-guarded.
if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

async function main() {
  await prisma.$transaction(
    async (tx) => {
      // Order rows cascade-delete their sub-orders, operations (+ attachments),
      // supplies, comments, events and payments — see schema.prisma.
      await tx.order.deleteMany();
      await tx.refreshToken.deleteMany();
      await tx.user.deleteMany();
      await tx.carrier.deleteMany();
      await tx.hub.deleteMany();
      await tx.company.deleteMany();

      const ref = await seedReferenceData(tx);
      const named = await seedNamedOrders(tx, ref);
      const generated = await seedGeneratedOrders(tx, ref);

      const allOrders = [
        named.fr001676,
        named.fr001681,
        named.fr001674,
        named.fr001672,
        named.fr001668,
        named.draft003,
        named.fr001383,
        ...generated.crossDockActive,
        ...generated.crossDockClosed,
        ...generated.consolidationClosed,
        generated.alertsClosed,
      ];

      // Orders that plausibly have completed loading (excludes FR001681 and
      // the generated AWAITING_ACTION order, both still "waiting for truck").
      // The history generator dates its LOADING rows by chart bucket, not by
      // the order's own schedule, so orders with a hand-written operation
      // timeline — FR001383 and FR001672 — are kept out of the pool: a second,
      // unrelated LOADING row would contradict their fixture.
      const awaitingActionGenerated = generated.crossDockActive.find((o) =>
        o.flags.includes('AWAITING_ACTION'),
      );
      const loadingEligible = [
        ...generated.crossDockActive.filter((o) => o.id !== awaitingActionGenerated?.id),
        ...generated.crossDockClosed,
        generated.alertsClosed,
      ];

      await seedHistory(tx, ref, allOrders, loadingEligible);
      await seedAttachmentsAndComments(tx, ref, named);

      await assertSeedInvariants(tx);
    },
    { timeout: 60_000, maxWait: 10_000 },
  );
}

main()
  .then(async () => {
    // eslint-disable-next-line no-console
    console.log('[seed] done: 27 orders, reference data and ~10 weeks of history seeded.');
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    // eslint-disable-next-line no-console
    console.error('[seed] failed:', error);
    await prisma.$disconnect();
    process.exit(1);
  });
