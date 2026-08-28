// Company, hubs, carriers and users — spec §4 "Seed data".
import type { Prisma, PrismaClient, UserRole } from '@prisma/client';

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

  const userSeeds: { shortCode: string; name: string; role: UserRole }[] = [
    { shortCode: 'U1', name: 'User 1', role: 'ADMIN' },
    { shortCode: 'U2', name: 'User 2', role: 'DISPATCHER' },
    { shortCode: 'U3', name: 'User 3', role: 'DISPATCHER' },
    { shortCode: 'U4', name: 'User 4', role: 'DISPATCHER' },
    { shortCode: 'U5', name: 'User 5', role: 'DISPATCHER' },
    { shortCode: 'U6', name: 'User 6', role: 'DISPATCHER' },
  ];

  const users: Record<string, Awaited<ReturnType<typeof tx.user.create>>> = {};
  for (let i = 0; i < userSeeds.length; i++) {
    const u = userSeeds[i];
    users[u.shortCode] = await tx.user.create({
      data: {
        email: `user${i + 1}@freitty.demo`,
        name: u.name,
        shortCode: u.shortCode,
        role: u.role,
        companyId: company.id,
      },
    });
  }

  return {
    company,
    hubs: { MARKHAM: markham, TORONTO: toronto },
    carriers: { schneider, tforce, rway },
    users,
  };
}

export type ReferenceData = Awaited<ReturnType<typeof seedReferenceData>>;
