// Fills the order table up to exactly 27 rows so the order-list tab counters
// are real. Bucket sizes are chosen so the 5 tabs partition the 27 rows
// exactly (see docs note in seed.ts):
//   drafts(1) + alerts(2) + crossDock(18) + consolidation(6) = 27
// The 7 named orders already contribute: crossDock 3, consolidation 2,
// alerts 1, drafts 1 — so this module adds 15 crossDock, 4 consolidation,
// 1 alert = 20 more orders, split by status so Active Orders totals 7
// (4 active among the named orders + 3 here) and Closed totals 19.
import type { Order, Prisma } from '@prisma/client';
import type { ReferenceData } from './reference-data';
import { at } from './at';
import { dateInWeek } from './constants';

interface GeneratedOrders {
  /** 3 active cross-dock orders (1 carries the 2nd AWAITING_ACTION flag). */
  crossDockActive: Order[];
  /** 12 closed cross-dock orders — used for the "completed shipments" history. */
  crossDockClosed: Order[];
  /** 4 closed consolidation orders, with sub-order counts [2, 2, 1, 1]. */
  consolidationClosed: Order[];
  /** 1 closed cross-dock order carrying the 2nd MISSING_PHOTO alert. */
  alertsClosed: Order;
}

const DESTINATIONS = [
  'Windsor, ON',
  'Ottawa, ON',
  'Hamilton, ON',
  'London, ON',
  'Kitchener, ON',
  'Niagara Falls, ON',
  'Barrie, ON',
  'Kingston, ON',
  'Sudbury, ON',
  'Vaughan, ON',
  'Mississauga, ON',
  'Oshawa, ON',
];

export async function seedGeneratedOrders(
  tx: Prisma.TransactionClient,
  ref: ReferenceData,
): Promise<GeneratedOrders> {
  const { hubs, carriers, users, company } = ref;
  const hubList = [hubs.MARKHAM, hubs.TORONTO];
  const carrierList = [carriers.schneider, carriers.tforce, carriers.rway];
  const creatorList = [users.U1, users.U2, users.U3, users.U4];

  let refCounter = 1100;
  let invoiceCounter = 1813;
  const nextRefN = () => `REF-${refCounter++}`;
  const nextInvoiceNumber = () => String(invoiceCounter++).padStart(6, '0');

  const crossDockActive: Order[] = [];
  const activeSpecs: {
    number: string;
    status: 'IN_PROGRESS' | 'READY' | 'IN_TRANSIT';
    week: number;
    day: number;
    awaitingAction: boolean;
  }[] = [
    // Only FR001383 + FR001681 (named orders) stay within the trailing 7
    // days — every other active order, including these generated ones, is
    // deliberately pushed further back so "Active Orders ▲2 this week"
    // counts exactly 2 (see assertions.ts).
    { number: 'FR001700', status: 'IN_PROGRESS', week: 9, day: 2, awaitingAction: false },
    { number: 'FR001701', status: 'READY', week: 8, day: 1, awaitingAction: true },
    { number: 'FR001702', status: 'IN_TRANSIT', week: 7, day: 3, awaitingAction: false },
  ];
  for (let i = 0; i < activeSpecs.length; i++) {
    const spec = at(activeSpecs, i, 'active order spec');
    const hub = at(hubList, i % hubList.length, 'hub');
    const carrier = at(carrierList, i % carrierList.length, 'carrier');
    const creator = at(creatorList, i % creatorList.length, 'creator');
    const order = await tx.order.create({
      data: {
        number: spec.number,
        type: 'CROSS_DOCK',
        status: spec.status,
        refN: nextRefN(),
        hubId: hub.id,
        destination: at(DESTINATIONS, i % DESTINATIONS.length, 'destination'),
        scheduledAt: dateInWeek(spec.week, spec.day, 9),
        declaredQty: 12 + i * 3,
        unitType: 'STANDARD',
        carrierId: carrier.id,
        createdById: creator.id,
        companyId: company.id,
        ...(spec.awaitingAction
          ? {
              flags: ['AWAITING_ACTION' as const],
              nextAction: 'Confirm pickup window',
              nextActionDueAt: dateInWeek(spec.week, spec.day + 1, 9),
            }
          : {}),
      },
    });
    crossDockActive.push(order);
  }

  // Week/amount placement below is deliberate, not random: it makes the
  // dashboard spend trend real — W7 is the single highest-spend week, and
  // (W7..W10 total) is ~+18% over (W3..W6 total), matching spec §4's targets.
  const crossDockClosedSpecs: { week: number; day: number; totalCents: number }[] = [
    { week: 1, day: 0, totalCents: 80000 },
    { week: 2, day: 1, totalCents: 90000 },
    { week: 3, day: 2, totalCents: 95000 },
    { week: 3, day: 5, totalCents: 95000 },
    { week: 4, day: 1, totalCents: 100000 },
    { week: 4, day: 4, totalCents: 100000 },
    { week: 5, day: 2, totalCents: 105000 },
    { week: 5, day: 5, totalCents: 105000 },
    { week: 6, day: 1, totalCents: 108000 },
    { week: 7, day: 1, totalCents: 100000 },
    { week: 7, day: 3, totalCents: 105000 },
    { week: 7, day: 5, totalCents: 110000 },
  ];
  const crossDockClosed: Order[] = [];
  for (let i = 0; i < crossDockClosedSpecs.length; i++) {
    const spec = at(crossDockClosedSpecs, i, 'closed cross-dock spec');
    const hub = at(hubList, i % hubList.length, 'hub');
    const carrier = at(carrierList, i % carrierList.length, 'carrier');
    const creator = at(creatorList, i % creatorList.length, 'creator');
    const order = await tx.order.create({
      data: {
        number: `FR0017${String(3 + i).padStart(2, '0')}`,
        type: 'CROSS_DOCK',
        status: 'CLOSED',
        refN: nextRefN(),
        hubId: hub.id,
        destination: at(DESTINATIONS, (i + 4) % DESTINATIONS.length, 'destination'),
        scheduledAt: dateInWeek(spec.week, spec.day, 8),
        declaredQty: 14 + (i % 6) * 2,
        unitType: i % 2 === 0 ? 'STANDARD' : 'XL',
        carrierId: carrier.id,
        createdById: creator.id,
        companyId: company.id,
        totalCents: spec.totalCents,
        paidAt: dateInWeek(spec.week, spec.day, 15),
        invoiceNumber: nextInvoiceNumber(),
      },
    });
    crossDockClosed.push(order);
  }

  const subOrderCounts = [2, 2, 1, 1];
  const consolidationClosedSpecs: { week: number; day: number; totalCents: number }[] = [
    { week: 7, day: 6, totalCents: 106000 },
    { week: 8, day: 2, totalCents: 95000 },
    { week: 8, day: 5, totalCents: 105000 },
    { week: 9, day: 2, totalCents: 62000 },
  ];
  const consolidationClosed: Order[] = [];
  for (let i = 0; i < 4; i++) {
    const spec = at(consolidationClosedSpecs, i, 'closed consolidation spec');
    const hub = at(hubList, i % hubList.length, 'hub');
    const carrier = at(carrierList, (i + 1) % carrierList.length, 'carrier');
    const creator = at(creatorList, (i + 2) % creatorList.length, 'creator');
    const subOrderCount = at(subOrderCounts, i, 'sub-order count');
    const palletBase = 8 + i * 3;
    const order = await tx.order.create({
      data: {
        number: `FR0017${String(15 + i).padStart(2, '0')}`,
        type: 'CONSOLIDATION',
        status: 'CLOSED',
        hubId: hub.id,
        destination: at(DESTINATIONS, (i + 8) % DESTINATIONS.length, 'destination'),
        scheduledAt: dateInWeek(spec.week, spec.day, 8),
        declaredQty: palletBase * subOrderCount,
        unitType: 'STANDARD',
        carrierId: carrier.id,
        createdById: creator.id,
        companyId: company.id,
        totalCents: spec.totalCents,
        paidAt: dateInWeek(spec.week, spec.day, 15),
        invoiceNumber: nextInvoiceNumber(),
        subOrders: {
          create: Array.from({ length: subOrderCount }, (_, subIndex) => ({
            code: `FR0017${String(15 + i).padStart(2, '0')}-${subIndex + 1}`,
            refN: nextRefN(),
            palletQty: palletBase + subIndex,
            sortIndex: subIndex,
          })),
        },
      },
    });
    consolidationClosed.push(order);
  }

  const alertsClosed = await tx.order.create({
    data: {
      number: 'FR001719',
      type: 'CROSS_DOCK',
      status: 'CLOSED',
      refN: nextRefN(),
      hubId: hubs.TORONTO.id,
      destination: 'Sarnia, ON',
      scheduledAt: dateInWeek(6, 3, 9),
      declaredQty: 16,
      unitType: 'STANDARD',
      carrierId: carriers.schneider.id,
      createdById: users.U3.id,
      companyId: company.id,
      flags: ['MISSING_PHOTO'],
      totalCents: 118000,
      paidAt: dateInWeek(6, 5, 15),
      invoiceNumber: nextInvoiceNumber(),
    },
  });

  return { crossDockActive, crossDockClosed, consolidationClosed, alertsClosed };
}
