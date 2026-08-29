// ~10 weeks of OrderEvent + Payment (+ LOADING Operation) history so the
// dashboard's W1..W10 charts and KPIs are backed by real rows. `dateInWeek`
// places rows in the dashboard's own CW buckets — see constants.ts.
//
// "Completed (30d)" is modeled as completed shipments (Operation rows with
// kind=LOADING, appliedAt in the last 30 days) rather than closed Order rows:
// with the order table capped at exactly 27 rows (spec §4) and Active(7) +
// Draft(1) forcing Closed=19, a literal "closed order" count cannot reach the
// target of 24. Counting completed loads instead is realistic (a shipment can
// take more than one truckload) and decouples this KPI from the 27-row cap.
import type { Order, Prisma } from '@prisma/client';
import type { ReferenceData } from './reference-data';
import { at } from './at';
import { dateInWeek } from './constants';

export async function seedHistory(
  tx: Prisma.TransactionClient,
  ref: ReferenceData,
  allOrders: Order[],
  loadingEligible: Order[],
) {
  const { company } = ref;

  // --- Baseline lifecycle events for every order (timeline never empty) ---
  for (const order of allOrders) {
    const createdAt = new Date(order.scheduledAt.getTime() - 2 * 24 * 60 * 60 * 1000);
    await tx.orderEvent.create({
      data: {
        orderId: order.id,
        kind: 'CREATED',
        label: `Order ${order.number} created`,
        occurredAt: createdAt,
        actorId: order.createdById,
      },
    });

    if (order.status !== 'DRAFT') {
      await tx.orderEvent.create({
        data: {
          orderId: order.id,
          kind: 'SUBMITTED',
          label: 'Order submitted',
          occurredAt: new Date(order.scheduledAt.getTime() - 24 * 60 * 60 * 1000),
          actorId: order.createdById,
        },
      });
      await tx.orderEvent.create({
        data: {
          orderId: order.id,
          kind: 'STATUS_CHANGED',
          label: `Status changed to ${order.status}`,
          occurredAt: order.paidAt ?? order.scheduledAt,
          actorId: order.createdById,
          meta: { to: order.status },
        },
      });
    }

    if (order.paidAt) {
      await tx.orderEvent.create({
        data: {
          orderId: order.id,
          kind: 'PAID',
          label: `Invoice ${order.invoiceNumber ?? ''} paid`.trim(),
          occurredAt: order.paidAt,
          actorId: order.createdById,
        },
      });
    }
  }

  // --- Payments (spend trend / W1..W10, peak W7, ~+18% vs previous month) ---
  const closedOrders = allOrders.filter((o) => o.status === 'CLOSED' && o.paidAt);
  for (const order of closedOrders) {
    await tx.payment.create({
      data: {
        orderId: order.id,
        companyId: company.id,
        amountCents: order.totalCents,
        paidAt: order.paidAt as Date,
        invoiceNumber: order.invoiceNumber,
      },
    });
  }

  // --- Completed shipments: LOADING operations across the full 10-week
  // history, so every CW bucket in the activity chart is non-empty.
  // Two fixture LOADING operations already exist in week 10 and are not
  // generated here: FR001383's (dated "today") and FR001672's (dated -3 days).
  // Week 10's target below is 5 rather than 7 so those two fixtures bring the
  // bucket back to 7 and "Completed (30 d)" stays at exactly 24 — a fixture
  // LOADING row added inside the 30-day window without being paid for here
  // silently moves that KPI.
  //
  // Per-week additional counts (excludes the two week-10 fixtures):
  //   W1  W2  W3  W4  W5  W6  W7  W8  W9  W10
  //    1   2   4   5   5   6   5   6   6   5
  // The dashboard compares the trailing four CW buckets against the four
  // before them, so W7..W10 = 22 (+2 fixtures = 24) against W3..W6 = 20 is
  // the +20.0% growth the chart reports — the closest an integer
  // previous-4-weeks total can land to the +18% target (24/20=+20% beats
  // 24/21=+14.3% for distance from 18%); asserted at that real value in
  // assertions.ts, not forced to exactly 18. W7..W10 is also the whole of
  // "Completed (30 d)", which is why it must come to exactly 24.
  //
  // Weeks 1..6 are deliberately kept to day-of-week 0..3. "Completed (30 d)"
  // is a rolling window off the wall clock, not a day-aligned one, so its cut
  // sweeps across the whole of week 6's last day as the day goes on: W6 spans
  // [midnight-34d, midnight-27d), and a row on day 4 or later of it would drop
  // in or out of the 30-day count depending on the hour the seed ran.
  const weekTargets: [week: number, count: number][] = [
    [1, 1],
    [2, 2],
    [3, 4],
    [4, 5],
    [5, 5],
    [6, 6],
    [7, 5],
    [8, 6],
    [9, 6],
    [10, 5],
  ];

  const sortIndexByOrder = new Map<string, number>();
  const nextSortIndex = (orderId: string) => {
    const next = sortIndexByOrder.get(orderId) ?? 0;
    sortIndexByOrder.set(orderId, next + 1);
    return next;
  };

  let orderCursor = 0;
  const pickEligibleOrder = () => {
    const order = at(loadingEligible, orderCursor % loadingEligible.length, 'loading-eligible order');
    orderCursor++;
    return order;
  };

  for (const [week, count] of weekTargets) {
    for (let i = 0; i < count; i++) {
      const order = pickEligibleOrder();
      const day = week <= 6 ? i % 4 : i % 7; // weeks 1..6: stay clear of the 30-day boundary
      const hour = 9 + (i % 6);
      await tx.operation.create({
        data: {
          orderId: order.id,
          kind: 'LOADING',
          trailer: order.trailerNumber ?? undefined,
          qty: Math.max(1, Math.round(order.declaredQty / 2)),
          unitType: order.unitType,
          appliedAt: dateInWeek(week, day, hour),
          billable: true,
          sortIndex: nextSortIndex(order.id),
        },
      });
    }
  }
}
