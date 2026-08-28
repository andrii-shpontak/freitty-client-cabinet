import type { Prisma } from '@prisma/client';

// Two concurrent POST /orders requests must never mint the same number. A plain
// "read max, then insert" is a classic race under concurrent transactions — the
// second transaction can read the same max before the first commits. Postgres
// advisory locks serialize just the number-generation critical section (held only
// for the transaction's lifetime, released automatically on commit/rollback)
// without locking the whole Order table.
const FR_LOCK_KEY = "hashtext('freitty:order-number:fr')";
const DRAFT_LOCK_KEY = "hashtext('freitty:order-number:draft')";

export async function nextOrderNumber(tx: Prisma.TransactionClient): Promise<string> {
  await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(${FR_LOCK_KEY})`);
  const [row] = await tx.$queryRaw<{ max: number | null }[]>`
    SELECT MAX(CAST(SUBSTRING(number FROM 3) AS INTEGER)) AS max
    FROM "Order"
    WHERE number ~ '^FR[0-9]+$'
  `;
  const next = (row?.max ?? 0) + 1;
  return `FR${String(next).padStart(6, '0')}`;
}

export async function nextDraftNumber(tx: Prisma.TransactionClient): Promise<string> {
  await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(${DRAFT_LOCK_KEY})`);
  const [row] = await tx.$queryRaw<{ max: number | null }[]>`
    SELECT MAX(CAST(SUBSTRING(number FROM 7) AS INTEGER)) AS max
    FROM "Order"
    WHERE number ~ '^DRAFT-[0-9]+$'
  `;
  const next = (row?.max ?? 0) + 1;
  return `DRAFT-${String(next).padStart(3, '0')}`;
}
