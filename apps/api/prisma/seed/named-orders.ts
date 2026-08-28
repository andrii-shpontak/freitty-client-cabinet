// The 7 named orders from spec §4, with their exact numbers, statuses, sub-orders,
// and the full FR001383 detail fixture (operations + supplies).
import type { Prisma } from '@prisma/client';
import { anchorOffset } from './constants';
import type { ReferenceData } from './reference-data';

export async function seedNamedOrders(tx: Prisma.TransactionClient, ref: ReferenceData) {
  const { hubs, carriers, users, company } = ref;

  const fr001676 = await tx.order.create({
    data: {
      number: 'FR001676',
      type: 'CONSOLIDATION',
      status: 'IN_PROGRESS',
      hubId: hubs.MARKHAM.id,
      destination: 'Toronto, ON',
      scheduledAt: anchorOffset(-14, 9),
      declaredQty: 18,
      unitType: 'STANDARD',
      declaredUnitBreakdown: { STANDARD: 15, XL: 3 },
      driverName: 'User 5',
      nextAction: 'Loading',
      nextActionDueAt: anchorOffset(-14, 13),
      createdById: users.U1.id,
      companyId: company.id,
      subOrders: {
        create: [
          { code: 'FR001676-1', refN: 'REF-1001', palletQty: 9, sortIndex: 0 },
          { code: 'FR001676-2', refN: 'REF-1003', palletQty: 6, sortIndex: 1 },
          { code: 'FR001676-3', refN: 'REF-1002', palletQty: 12, sortIndex: 2 },
        ],
      },
    },
  });

  const fr001681 = await tx.order.create({
    data: {
      number: 'FR001681',
      type: 'CROSS_DOCK',
      status: 'READY',
      refN: 'REF-1004',
      hubId: hubs.TORONTO.id,
      destination: 'Detroit, MI',
      scheduledAt: anchorOffset(-2, 14),
      declaredQty: 23,
      unitType: 'STANDARD',
      carrierId: carriers.schneider.id,
      services: ['STORAGE'],
      nextAction: 'Waiting for truck',
      nextActionDueAt: anchorOffset(-2, 18),
      flags: ['AWAITING_ACTION'],
      createdById: users.U2.id,
      companyId: company.id,
    },
  });

  const fr001674 = await tx.order.create({
    data: {
      number: 'FR001674',
      type: 'CONSOLIDATION',
      status: 'IN_PROGRESS',
      hubId: hubs.MARKHAM.id,
      destination: 'Calgary, AB',
      scheduledAt: anchorOffset(-11, 11),
      declaredQty: 20,
      actualQty: 18,
      unitType: 'STANDARD',
      carrierId: carriers.tforce.id,
      nextAction: 'Upload photo',
      nextActionDueAt: anchorOffset(-10, 9),
      flags: ['MISSING_PHOTO'],
      createdById: users.U3.id,
      companyId: company.id,
      subOrders: {
        create: [
          { code: 'FR001674-1', refN: 'REF-1005', palletQty: 11, sortIndex: 0 },
          {
            code: 'FR001674-2',
            refN: 'REF-1006',
            palletQty: 7,
            flags: ['MISSING_PHOTO'],
            sortIndex: 1,
          },
        ],
      },
    },
  });

  const fr001672 = await tx.order.create({
    data: {
      number: 'FR001672',
      type: 'CROSS_DOCK',
      status: 'CLOSED',
      refN: 'REF-1007',
      hubId: hubs.MARKHAM.id,
      destination: 'Brampton, ON',
      scheduledAt: anchorOffset(-3, 17, 30),
      declaredQty: 10,
      unitType: 'XL',
      selfPickup: true,
      services: ['PICKUP'],
      createdById: users.U1.id,
      companyId: company.id,
      totalCents: 124000,
      paidAt: anchorOffset(-2, 10),
      invoiceNumber: '001812',
    },
  });

  const fr001668 = await tx.order.create({
    data: {
      number: 'FR001668',
      type: 'CONSOLIDATION',
      status: 'CLOSED',
      hubId: hubs.MARKHAM.id,
      destination: 'Toronto, ON',
      scheduledAt: anchorOffset(-6, 8),
      declaredQty: 28,
      unitType: 'STANDARD',
      carrierId: carriers.tforce.id,
      createdById: users.U4.id,
      companyId: company.id,
      totalCents: 168000,
      paidAt: anchorOffset(-6, 9),
      invoiceNumber: '001810',
      subOrders: {
        create: [
          { code: 'FR001668-1', refN: 'REF-1008', palletQty: 15, sortIndex: 0 },
          { code: 'FR001668-2', refN: 'REF-1009', palletQty: 8, sortIndex: 1 },
          { code: 'FR001668-3', refN: 'REF-1010', palletQty: 20, sortIndex: 2 },
          { code: 'FR001668-4', refN: 'REF-1011', palletQty: 12, sortIndex: 3 },
        ],
      },
    },
  });

  const draft003 = await tx.order.create({
    data: {
      number: 'DRAFT-003',
      type: 'CONSOLIDATION',
      status: 'DRAFT',
      hubId: hubs.MARKHAM.id,
      scheduledAt: anchorOffset(-1, 9),
      declaredQty: 0,
      unitType: 'STANDARD',
      createdById: users.U1.id,
      companyId: company.id,
    },
  });

  const fr001383 = await tx.order.create({
    data: {
      number: 'FR001383',
      type: 'CROSS_DOCK',
      status: 'IN_PROGRESS',
      refN: 'REF-1012',
      customerName: 'R-way Transport',
      hubId: hubs.MARKHAM.id,
      scheduledAt: anchorOffset(0, 8),
      declaredQty: 10,
      actualQty: 12,
      unitType: 'STANDARD',
      trailerType: 'VAN_53',
      carrierId: carriers.rway.id,
      services: ['TRANSLOAD', 'RESTOCK_AND_REWORK'],
      truckNumber: 'TRK-4521',
      trailerNumber: 'TRL-8830',
      dock: 'Dock 12 · Bay B',
      warehouseNote:
        'Counted 12 pallets on arrival, BOL says 10. 1 pallet damaged -> routed to Disposal.',
      flags: ['QTY_DELTA'],
      assignedToId: users.U6.id,
      createdById: users.U2.id,
      companyId: company.id,
      totalCents: 5560,
      operations: {
        create: [
          {
            kind: 'UNLOADING',
            trailer: 'TRL-8830',
            qty: 12,
            unitType: 'STANDARD',
            appliedAt: anchorOffset(0, 8, 55),
            billable: true,
            commentCount: 0,
            photoCount: 4,
            sortIndex: 0,
          },
          {
            kind: 'DISPOSAL',
            qty: 1,
            unitType: 'STANDARD',
            appliedAt: anchorOffset(0, 9, 10),
            billable: false,
            commentCount: 1,
            photoCount: 2,
            sortIndex: 1,
          },
          {
            kind: 'RESTACK',
            qty: 11,
            unitType: 'STANDARD',
            appliedAt: anchorOffset(0, 9, 25),
            billable: false,
            commentCount: 0,
            photoCount: 1,
            sortIndex: 2,
          },
          {
            kind: 'LOADING',
            trailer: 'TRL-8830',
            qty: 11,
            unitType: 'STANDARD',
            appliedAt: anchorOffset(0, 10, 40),
            billable: true,
            commentCount: 0,
            photoCount: 0,
            sortIndex: 3,
          },
        ],
      },
      supplies: {
        create: [
          {
            sku: 'Straps 12',
            category: 'SECUREMENT',
            qty: 4,
            unitPriceCents: 350,
            lineTotalCents: 1400,
            sortIndex: 0,
          },
          {
            sku: 'Corners 50',
            category: 'EDGE_PROTECT',
            qty: 16,
            unitPriceCents: 85,
            lineTotalCents: 1360,
            sortIndex: 1,
          },
          {
            sku: 'Shrink wrap 120g',
            category: 'WRAP',
            qty: 2,
            unitPriceCents: 1400,
            lineTotalCents: 2800,
            sortIndex: 2,
          },
        ],
      },
    },
  });

  return { fr001676, fr001681, fr001674, fr001672, fr001668, draft003, fr001383 };
}

export type NamedOrders = Awaited<ReturnType<typeof seedNamedOrders>>;
