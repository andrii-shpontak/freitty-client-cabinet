// The seed's whole calendar is anchored to *today* so the deployed app's
// "last 30 days" / "this week" queries against real now() are never empty.
// ANCHOR_DAY is midnight UTC of the day the seed runs — this is the day the
// mockup itself calls "today" (FR001383's date). Every other named order and
// the ~10 weeks of generated history are placed at a fixed day offset from
// this anchor, so re-running the seed on a different day shifts the whole
// dataset forward with it while preserving every relative gap.
import { buildBucketWindows, type BucketWindow } from '../../src/dashboard/activity-bucket.util';

export const MINUTE_MS = 60 * 1000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;

// Captured once, at seed start, and handed to the dashboard's window builder as its
// `referenceNow` (see CW_WINDOWS below). SEED_NOW must be the *real* current instant, not
// offset into the future: the current CW bucket runs to the end of today, so what keeps
// generated rows in the past is the day offsets the generators pick plus SEED_NOW itself
// not being ahead of real time.
// (A prior version offset SEED_NOW +1.5 days ahead of "today" — harmless
// with the old fixed-date anchor, but it pushed some week-10 rows past real
// now() once the anchor became live, undercounting "last 30 days" by one.)
export const SEED_NOW = new Date();
export const ANCHOR_DAY = new Date(
  Date.UTC(SEED_NOW.getUTCFullYear(), SEED_NOW.getUTCMonth(), SEED_NOW.getUTCDate()),
);

/** A date `dayOffset` days from the anchor (negative = before), at `hour:minute` UTC. */
export function anchorOffset(dayOffset: number, hour: number, minute = 0): Date {
  return new Date(ANCHOR_DAY.getTime() + dayOffset * DAY_MS + hour * 60 * 60 * 1000 + minute * 60 * 1000);
}

// The latest wall-clock instant any day-0 fixture names: FR001383's LOADING operation
// at 10:40 UTC (named-orders.ts).
const LAST_TODAY_FIXTURE_MS = 10 * HOUR_MS + 40 * MINUTE_MS;

// FR001383 is the order the mockup calls "today", and its schedule plus four operations
// are written as wall-clock UTC times from 08:00 to 10:40. Seeding earlier in the day put
// that whole chain in the *future*, where every upper-bounded window drops it: the
// activity chart's ten week buckets, and the "▲2 this week" KPI check, which is why
// `pnpm db:seed` aborted on its own invariant before ~10:41 UTC. The chain is shifted back
// by one delta rather than clamped per row, so the gaps between the four operations — and
// with them the detail-page timeline — survive intact.
const TODAY_SHIFT_MS = Math.max(
  0,
  ANCHOR_DAY.getTime() + LAST_TODAY_FIXTURE_MS + MINUTE_MS - SEED_NOW.getTime(),
);

/** A wall-clock time on the anchor day, guaranteed to be in the past. */
export function todayAt(hour: number, minute = 0): Date {
  return new Date(ANCHOR_DAY.getTime() + hour * HOUR_MS + minute * MINUTE_MS - TODAY_SHIFT_MS);
}

// W1..W10 is not a grid the seed owns. It is exactly the CW bucket list the dashboard
// draws — `buildBucketWindows` is the same function DashboardService.getActivity calls —
// so a row a generator places "in week 7" lands in the bar the chart labels W7 and inside
// the window the "vs previous month" delta compares. The seed used to keep a second,
// instant-anchored grid here ([SEED_NOW - 28d, SEED_NOW) and friends) while the dashboard
// aligned its windows to UTC midnight; the two disagreed by up to a day, which is how the
// seed came to assert +20% growth on data the screen rendered as +15%.
const CW_WINDOWS = buildBucketWindows('CW', SEED_NOW);

/** The dashboard CW bucket for week `weekNum` (1..10, 10 being the current week). */
function cwWindow(weekNum: number): BucketWindow {
  const window = CW_WINDOWS[weekNum - 1];
  if (!window) {
    throw new Error(`[seed] week ${weekNum} is outside the chart's W1..W${CW_WINDOWS.length}`);
  }
  return window;
}

/** A date inside week `weekNum` (1..10, 10 being the current week), at `dayOfWeek` + `hour`. */
export function dateInWeek(weekNum: number, dayOfWeek: number, hour = 10): Date {
  return new Date(cwWindow(weekNum).start.getTime() + dayOfWeek * DAY_MS + hour * HOUR_MS);
}
