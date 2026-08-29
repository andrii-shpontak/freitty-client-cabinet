// Company, hubs, carriers and users — spec §4 "Seed data".
import type { Prisma, UserRole } from '@prisma/client';

export async function seedReferenceData(tx: Prisma.TransactionClient) {
  const company = await tx.company.create({
    data: { name: 'R-way Transport' },
  });

  const markham = await tx.hub.create({
    data: {
      code: 'MARKHAM',
      name: 'Markham',
      province: 'ON',
      city: 'Markham',
      address: '150 East Beaver Creek Rd, Markham, ON L4B 1J9',
    },
  });
  const toronto = await tx.hub.create({
    data: {
      code: 'TORONTO',
      name: 'Toronto',
      province: 'ON',
      city: 'Toronto',
      address: '65 Villiers St, Toronto, ON M5A 1A1',
    },
  });

  const schneider = await tx.carrier.create({ data: { name: 'Schneider' } });
  const tforce = await tx.carrier.create({ data: { name: 'TForce' } });
  const rway = await tx.carrier.create({
    data: { name: 'R-way Transport Inc.', phone: '+1 647 555 0199' },
  });

  // Spelled out one at a time, like the hubs and carriers above, rather than looped into a
  // Record: callers reach for `users.U3` by name, and a keyed record would hand them a
  // `User | undefined` for a short code the seed always creates.
  const createUser = (index: number, shortCode: string, role: UserRole) =>
    tx.user.create({
      data: {
        email: `user${index}@freitty.demo`,
        name: `User ${index}`,
        shortCode,
        role,
        companyId: company.id,
      },
    });

  const users = {
    U1: await createUser(1, 'U1', 'ADMIN'),
    U2: await createUser(2, 'U2', 'DISPATCHER'),
    U3: await createUser(3, 'U3', 'DISPATCHER'),
    U4: await createUser(4, 'U4', 'DISPATCHER'),
    U5: await createUser(5, 'U5', 'DISPATCHER'),
    U6: await createUser(6, 'U6', 'DISPATCHER'),
  };

  return {
    company,
    hubs: { MARKHAM: markham, TORONTO: toronto },
    carriers: { schneider, tforce, rway },
    users,
  };
}

export type ReferenceData = Awaited<ReturnType<typeof seedReferenceData>>;
