// Photos and order chat for the orders that are meant to look "complete".
//
// Runs after the orders exist because operation photos are linked by
// `operationId`. Per-operation photo rows are generated *from* each row's
// `Operation.photoCount`, so the counter shown in the operations table can
// never drift away from the number of attachments that actually exist —
// assertions.ts re-checks the same equality against the database.
//
// Operation photos carry only `operationId`, never `orderId`: the order-level
// `photos` array feeds the Warehouse-note thumbnails and the `📷 n/5` counter,
// and folding seven unloading shots into it would render as "📷 12/5".
import type { OperationKind, Prisma } from '@prisma/client';
import type { NamedOrders } from './named-orders';
import { at } from './at';
import { photoDataUri, type PhotoVariant } from './photo-placeholder';
import type { ReferenceData } from './reference-data';

interface PhotoSpec {
  caption: string;
  variant: PhotoVariant;
}

interface OrderPhotoSpec extends PhotoSpec {
  minutesAfterSchedule: number;
}

interface CommentSpec {
  author: keyof ReferenceData['users'];
  body: string;
  minutesAfterSchedule: number;
}

const OPERATION_PHOTOS: Record<OperationKind, PhotoSpec[]> = {
  UNLOADING: [
    { caption: 'Trailer doors open at the dock', variant: 'dock' },
    { caption: 'First pallets staged on the dock', variant: 'pallet' },
    { caption: 'Remaining pallets staged and counted', variant: 'pallet' },
    { caption: 'Inbound BOL checked against the count', variant: 'label' },
  ],
  DISPOSAL: [
    { caption: 'Damaged pallet, wrap torn open', variant: 'damage' },
    { caption: 'Damaged pallet, crushed corner', variant: 'damage' },
    { caption: 'Disposal manifest signed', variant: 'label' },
    { caption: 'Scrap bin after disposal', variant: 'label' },
  ],
  RESTACK: [
    { caption: 'Restacked and strapped for outbound', variant: 'pallet' },
    { caption: 'Edge protectors and wrap applied', variant: 'wrap' },
    { caption: 'Restack sheet signed off', variant: 'label' },
    { caption: 'Restacked block on the floor', variant: 'pallet' },
  ],
  LOADING: [
    { caption: 'Load secured inside the trailer', variant: 'dock' },
    { caption: 'Outbound seal applied', variant: 'label' },
    { caption: 'Load plan signed off', variant: 'label' },
    { caption: 'Trailer doors closed and sealed', variant: 'dock' },
  ],
};

// FR001383 gets exactly 5 order-level photos so the mockup's Warehouse-note
// strip renders as "📷 📷 +3" and the icon bar as "📷 5/5".
const ORDER_PHOTOS: Record<string, OrderPhotoSpec[]> = {
  FR001383: [
    { caption: 'Dock 12 Bay B before unload', variant: 'dock', minutesAfterSchedule: 35 },
    { caption: 'Arrival count, 12 pallets on floor', variant: 'pallet', minutesAfterSchedule: 55 },
    { caption: 'BOL REF-1012 as received', variant: 'label', minutesAfterSchedule: 60 },
    { caption: 'Damaged pallet flagged for disposal', variant: 'damage', minutesAfterSchedule: 70 },
    { caption: 'Outbound load strapped and sealed', variant: 'wrap', minutesAfterSchedule: 165 },
  ],
  FR001676: [
    { caption: 'Sub-orders staged in Bay A', variant: 'pallet', minutesAfterSchedule: 45 },
    { caption: 'Merged 18-pallet block, wrapped', variant: 'wrap', minutesAfterSchedule: 150 },
  ],
  FR001681: [
    { caption: 'Storage bay 3 after put-away', variant: 'pallet', minutesAfterSchedule: 80 },
    { caption: 'BOL REF-1004 as received', variant: 'label', minutesAfterSchedule: 30 },
  ],
  FR001672: [
    { caption: 'Flatbed on Dock 9, 9 XL pallets', variant: 'dock', minutesAfterSchedule: 20 },
    {
      caption: 'Empty slot where pallet 10 should be',
      variant: 'damage',
      minutesAfterSchedule: 25,
    },
    { caption: 'POD with the shortage noted', variant: 'label', minutesAfterSchedule: 60 },
  ],
};

const ORDER_COMMENTS: Record<string, CommentSpec[]> = {
  FR001383: [
    {
      author: 'U6',
      body: 'Trailer TRL-8830 is on Dock 12, doors open. Starting the count now.',
      minutesAfterSchedule: 50,
    },
    {
      author: 'U6',
      body: 'Count is 12 pallets, BOL says 10. One of them has a crushed corner and torn wrap.',
      minutesAfterSchedule: 65,
    },
    {
      author: 'U2',
      body: 'Confirmed with the shipper, both extras are ours. Scrap the damaged one and note it on the POD.',
      minutesAfterSchedule: 75,
    },
    {
      author: 'U1',
      body: '11 pallets loaded and strapped. Photos are attached to the unloading and disposal lines.',
      minutesAfterSchedule: 165,
    },
  ],
  FR001676: [
    {
      author: 'U4',
      body: 'All three sub-orders are in. REF-1002 arrived with 12 pallets, one more than the manifest.',
      minutesAfterSchedule: 90,
    },
    {
      author: 'U1',
      body: 'Merged onto 18 pallets and wrapped. Holding on Dock 4 until User 5 brings the trailer.',
      minutesAfterSchedule: 155,
    },
  ],
  FR001681: [
    {
      author: 'U3',
      body: 'Schneider dropped TRL-4417 at Dock 3. 23 pallets, count matches the BOL.',
      minutesAfterSchedule: 30,
    },
    {
      author: 'U3',
      body: 'Restacked and moved into storage bay 3. Nothing damaged.',
      minutesAfterSchedule: 80,
    },
    {
      author: 'U2',
      body: 'Still no outbound truck from the customer. Leaving it flagged as awaiting action.',
      minutesAfterSchedule: 245,
    },
  ],
  FR001672: [
    {
      author: 'U5',
      body: 'Flatbed only had 9 XL pallets on it. Photographed the empty slot before unloading.',
      minutesAfterSchedule: 20,
    },
    {
      author: 'U1',
      body: 'Shortage noted on the POD and sent to the customer. Proceeding with 9.',
      minutesAfterSchedule: 55,
    },
    {
      author: 'U5',
      body: 'Customer truck loaded with all 9 and gone. Ready to close.',
      minutesAfterSchedule: 105,
    },
  ],
};

const MINUTE_MS = 60 * 1000;

export async function seedAttachmentsAndComments(
  tx: Prisma.TransactionClient,
  ref: ReferenceData,
  named: NamedOrders,
) {
  const enriched = [named.fr001383, named.fr001676, named.fr001681, named.fr001672];

  for (const order of enriched) {
    const operations = await tx.operation.findMany({
      where: { orderId: order.id },
      orderBy: { sortIndex: 'asc' },
    });

    for (const operation of operations) {
      const specs = OPERATION_PHOTOS[operation.kind];
      if (operation.photoCount > specs.length) {
        throw new Error(
          `[seed] ${order.number} ${operation.kind} wants ${operation.photoCount} photos, ` +
            `only ${specs.length} captions are defined`,
        );
      }
      for (let i = 0; i < operation.photoCount; i++) {
        const spec = at(specs, i, `${operation.kind} photo caption`);
        await tx.attachment.create({
          data: {
            operationId: operation.id,
            url: photoDataUri(order.number, spec.caption, spec.variant),
            label: spec.caption,
            createdAt: new Date(operation.appliedAt.getTime() + (i + 1) * MINUTE_MS),
          },
        });
      }
    }

    for (const spec of ORDER_PHOTOS[order.number] ?? []) {
      await tx.attachment.create({
        data: {
          orderId: order.id,
          url: photoDataUri(order.number, spec.caption, spec.variant),
          label: spec.caption,
          createdAt: new Date(order.scheduledAt.getTime() + spec.minutesAfterSchedule * MINUTE_MS),
        },
      });
    }

    for (const spec of ORDER_COMMENTS[order.number] ?? []) {
      const author = ref.users[spec.author];
      await tx.comment.create({
        data: {
          orderId: order.id,
          userId: author.id,
          body: spec.body,
          createdAt: new Date(order.scheduledAt.getTime() + spec.minutesAfterSchedule * MINUTE_MS),
        },
      });
    }
  }
}
