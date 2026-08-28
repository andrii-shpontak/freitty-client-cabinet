import type { ActivityGranularity } from '@freitty/contracts';

export interface BucketWindow {
  start: Date;
  end: Date;
  label: string;
}

const MONTH_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Bucket counts are trailing-window sizes, not something the spec pins down (only CW's
// W1..W10 is explicit) — 14 days / 10 weeks / 6 months / 4 quarters are the conventional
// "recent history" windows for each grain and keep every chart readable.
const BUCKET_COUNTS: Record<ActivityGranularity, number> = {
  DAY: 14,
  CW: 10,
  MONTH: 6,
  QUARTER: 4,
};

function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function addUtcDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

function startOfUtcMonth(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
}

function addUtcMonths(date: Date, months: number): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1));
}

function startOfUtcQuarter(date: Date): Date {
  const quarterStartMonth = Math.floor(date.getUTCMonth() / 3) * 3;
  return new Date(Date.UTC(date.getUTCFullYear(), quarterStartMonth, 1));
}

function dayLabel(date: Date): string {
  return `${MONTH_ABBR[date.getUTCMonth()]} ${date.getUTCDate()}`;
}

function monthLabel(date: Date): string {
  return `${MONTH_ABBR[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

function quarterLabel(date: Date): string {
  return `Q${Math.floor(date.getUTCMonth() / 3) + 1} ${date.getUTCFullYear()}`;
}

/**
 * Builds `count` half-open [start, end) windows ending at `referenceNow`, oldest first —
 * bucket[0] is the earliest window, the last entry is the most recent (current) one.
 *
 * `referenceNow` is caller-supplied rather than `new Date()`: the seed data is anchored to
 * a fixed demo calendar (see spec §4), so bucketing off the real wall clock would look at a
 * date range with no data in it. Callers derive it from the latest timestamp actually in the
 * company's data.
 */
export function buildBucketWindows(granularity: ActivityGranularity, referenceNow: Date): BucketWindow[] {
  const count = BUCKET_COUNTS[granularity];
  const windows: BucketWindow[] = [];

  for (let i = 0; i < count; i++) {
    const offsetFromNewest = count - 1 - i;
    let start: Date;
    let end: Date;
    let label: string;

    switch (granularity) {
      case 'DAY': {
        end = addUtcDays(startOfUtcDay(referenceNow), -offsetFromNewest + 1);
        start = addUtcDays(end, -1);
        label = dayLabel(start);
        break;
      }
      case 'CW': {
        const currentWeekEnd = addUtcDays(startOfUtcDay(referenceNow), 1);
        end = addUtcDays(currentWeekEnd, -offsetFromNewest * 7);
        start = addUtcDays(end, -7);
        label = `W${i + 1}`;
        break;
      }
      case 'MONTH': {
        end = addUtcMonths(startOfUtcMonth(referenceNow), -offsetFromNewest + 1);
        start = addUtcMonths(end, -1);
        label = monthLabel(start);
        break;
      }
      case 'QUARTER': {
        end = addUtcMonths(startOfUtcQuarter(referenceNow), (-offsetFromNewest + 1) * 3);
        start = addUtcMonths(end, -3);
        label = quarterLabel(start);
        break;
      }
    }

    windows.push({ start, end, label });
  }

  return windows;
}

/** The trailing 4-week window ending at `referenceNow` and the 4 weeks immediately before it — used for the "vs previous month" comparison independent of the selected chart granularity. */
export function buildMonthComparisonWindows(referenceNow: Date): { recent: BucketWindow; previous: BucketWindow } {
  const end = addUtcDays(startOfUtcDay(referenceNow), 1);
  const recentStart = addUtcDays(end, -28);
  const previousStart = addUtcDays(recentStart, -28);
  return {
    recent: { start: recentStart, end, label: 'recent' },
    previous: { start: previousStart, end: recentStart, label: 'previous' },
  };
}
