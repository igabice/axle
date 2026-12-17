import { Router } from 'express';
import { db } from '../db.ts';
import { requireAuth, requirePermission } from '../auth.ts';
import { badRequest } from '../http.ts';
import { PERMISSION } from '../permissions.ts';

export const insightsRouter = Router();

type Granularity = 'day' | 'week' | 'month';

const BUCKETS: Record<Granularity, number> = { day: 14, week: 8, month: 6 };

interface BucketTotals {
  records: number;
  axles: number;
  rejects: number;
  signed: number;
}

interface CountRow {
  bucket: string;
  period: 'current' | 'previous';
  records: number;
  axles: number;
  rejects: number;
  signed: number;
}

interface VoidRow {
  period: 'current' | 'previous';
  voids: number;
}

interface OpenSheetRow {
  id: string;
  session_date: string;
  shift: string | null;
  started_at: string;
  opened_by: string | null;
  axles: number;
  rejects: number;
  undecided: number;
  total: number;
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function parseDate(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(Date.UTC(year!, month! - 1, day!));
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function addMonths(date: Date, months: number): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1));
}

function startOfWeek(date: Date): Date {
  return addDays(date, -((date.getUTCDay() + 6) % 7));
}

function startOfMonth(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
}

interface Windows {
  currentStart: Date;
  currentEnd: Date;
  previousStart: Date;
}

/**
 * The two windows are the same length and aligned to the same bucket boundary,
 * so bucket i of the current window compares with bucket i of the previous one.
 */
function windows(today: Date, granularity: Granularity): Windows {
  const count = BUCKETS[granularity];
  if (granularity === 'day') {
    const currentStart = addDays(today, -(count - 1));
    return { currentStart, currentEnd: addDays(today, 1), previousStart: addDays(currentStart, -count) };
  }
  if (granularity === 'week') {
    const thisWeek = startOfWeek(today);
    const currentStart = addDays(thisWeek, -(count - 1) * 7);
    return {
      currentStart,
      currentEnd: addDays(thisWeek, 7),
      previousStart: addDays(currentStart, -count * 7),
    };
  }
  const thisMonth = startOfMonth(today);
  const currentStart = addMonths(thisMonth, -(count - 1));
  return {
    currentStart,
    currentEnd: addMonths(thisMonth, 1),
    previousStart: addMonths(currentStart, -count),
  };
}

function bucketStarts(start: Date, granularity: Granularity, count: number): Date[] {
  return Array.from({ length: count }, (_, index) =>
    granularity === 'day'
      ? addDays(start, index)
      : granularity === 'week'
        ? addDays(start, index * 7)
        : addMonths(start, index),
  );
}

function labelFor(date: Date, granularity: Granularity): string {
  if (granularity === 'month') {
    return new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(date);
  }
  const weekday = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' }).format(date);
  return granularity === 'week' ? `w/c ${weekday}` : weekday;
}

function emptyTotals(): BucketTotals {
  return { records: 0, axles: 0, rejects: 0, signed: 0 };
}

/**
 * Record volume by day, week or month, with the same bucket from the previous
 * window alongside it. A sheet counts once it has been submitted: an open sheet
 * is work in progress, and a void sheet is not a record. Axles and rejects come
 * from the units on those sheets.
 */
insightsRouter.get(
  '/',
  requireAuth,
  requirePermission(PERMISSION.insightsRead),
  async (req, res) => {
    const requested = typeof req.query.granularity === 'string' ? req.query.granularity : 'day';
    if (requested !== 'day' && requested !== 'week' && requested !== 'month') {
      badRequest('granularity must be one of: day, week, month');
    }
    const granularity: Granularity = requested;
    const count = BUCKETS[granularity];

    const todayRow = await db().query<{ today: string }>('select current_date::text as today');
    const today = parseDate(todayRow.rows[0]?.today ?? isoDate(new Date()));
    const { currentStart, currentEnd, previousStart } = windows(today, granularity);

    const counts = await db().query<CountRow>(
      `select to_char(date_trunc($4::text, s.session_date), 'YYYY-MM-DD') as bucket,
              case when s.session_date >= $3::date then 'current' else 'previous' end as period,
              count(distinct s.id)::int as records,
              count(u.id)::int as axles,
              count(u.id) filter (where u.verdict = 'rej')::int as rejects,
              count(distinct s.id) filter (where s.status = 'signed')::int as signed
         from inspection_session s
         left join session_unit u on u.session_id = s.id
        where s.status in ('submitted', 'signed')
          and s.session_date >= $1::date
          and s.session_date < $2::date
        group by 1, 2`,
      [isoDate(previousStart), isoDate(currentEnd), isoDate(currentStart), granularity],
    );

    const voids = await db().query<VoidRow>(
      `select case when session_date >= $2::date then 'current' else 'previous' end as period,
              count(*)::int as voids
         from inspection_session
        where status = 'void'
          and session_date >= $1::date
          and session_date < $3::date
        group by 1`,
      [isoDate(previousStart), isoDate(currentStart), isoDate(currentEnd)],
    );

    const currentStarts = bucketStarts(currentStart, granularity, count);
    const previousStarts = bucketStarts(previousStart, granularity, count);
    const currentIndex = new Map(
      currentStarts.map((date, index) => [isoDate(date), index] as const),
    );
    const previousIndex = new Map(
      previousStarts.map((date, index) => [isoDate(date), index] as const),
    );

    const buckets = currentStarts.map((date, index) => ({
      key: isoDate(date),
      label: labelFor(date, granularity),
      previousKey: isoDate(previousStarts[index]!),
      current: emptyTotals(),
      previous: emptyTotals(),
    }));

    for (const row of counts.rows) {
      const index =
        row.period === 'current' ? currentIndex.get(row.bucket) : previousIndex.get(row.bucket);
      if (index === undefined) continue;
      const target = row.period === 'current' ? buckets[index]!.current : buckets[index]!.previous;
      target.records = Number(row.records);
      target.axles = Number(row.axles);
      target.rejects = Number(row.rejects);
      target.signed = Number(row.signed);
    }

    const totals = {
      current: { ...emptyTotals(), voids: 0 },
      previous: { ...emptyTotals(), voids: 0 },
    };
    for (const bucket of buckets) {
      for (const key of ['records', 'axles', 'rejects', 'signed'] as const) {
        totals.current[key] += bucket.current[key];
        totals.previous[key] += bucket.previous[key];
      }
    }
    for (const row of voids.rows) {
      const target = row.period === 'current' ? totals.current : totals.previous;
      target.voids = Number(row.voids);
    }

    // Open sheets are work in progress: they sit outside the counts above and
    // are listed instead, oldest first, so an unsubmitted shift is visible.
    const openSheets = await db().query<OpenSheetRow & { stale: boolean }>(
      `select s.id, s.session_date::text as session_date, s.shift, s.started_at,
              u.display_name as opened_by,
              (s.started_at < now() - interval '8 hours') as stale,
              (count(*) over ())::int as total,
              (select count(*)::int from session_unit x where x.session_id = s.id) as axles,
              (select count(*)::int from session_unit x
                where x.session_id = s.id and x.verdict = 'rej') as rejects,
              (select count(*)::int from session_unit x
                where x.session_id = s.id and x.verdict is null) as undecided
         from inspection_session s
         left join app_user u on u.id = s.opened_by
        where s.status = 'open'
        order by s.session_date, s.started_at
        limit 25`,
    );

    res.json({
      granularity,
      today: isoDate(today),
      generatedAt: new Date().toISOString(),
      windows: {
        current: { from: isoDate(currentStart), to: isoDate(addDays(currentEnd, -1)) },
        previous: { from: isoDate(previousStart), to: isoDate(addDays(currentStart, -1)) },
      },
      totals,
      buckets,
      open: {
        total: Number(openSheets.rows[0]?.total ?? 0),
        limit: 25,
        sheets: openSheets.rows.map((row) => ({
          id: row.id,
          sessionDate: row.session_date,
          shift: row.shift,
          openedBy: row.opened_by,
          axles: Number(row.axles),
          rejects: Number(row.rejects),
          undecided: Number(row.undecided),
          startedAt: row.started_at,
          stale: Boolean(row.stale),
        })),
      },
    });
  },
);
