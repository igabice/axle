import type { Request, Response } from 'express';
import Joi from 'joi';
import { db } from '../db.ts';
import { dateOnly, parseDateOnly } from '../dates.ts';
import { customMessage, validate } from '../validation.ts';

type Granularity = 'day' | 'week' | 'month';

const BUCKETS: Record<Granularity, number> = { day: 14, week: 8, month: 6 };
const STALE_OPEN_MS = 8 * 60 * 60 * 1000;

const insightsQuerySchema = Joi.object({
  granularity: Joi.any()
    .default('day')
    .custom((value, helpers) => {
      const requested = typeof value === 'string' ? value : 'day';
      if (requested !== 'day' && requested !== 'week' && requested !== 'month') {
        return customMessage(helpers, 'granularity must be one of: day, week, month');
      }
      return requested;
    }),
});

interface BucketTotals {
  records: number;
  axles: number;
  rejects: number;
  signed: number;
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function parseDate(value: string): Date {
  return parseDateOnly(value);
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

/** The date_trunc bucket a session falls into, in UTC. */
function bucketStart(date: Date, granularity: Granularity): Date {
  if (granularity === 'week') return startOfWeek(date);
  if (granularity === 'month') return startOfMonth(date);
  return date;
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
export async function getInsights(req: Request, res: Response) {
  const granularity = validate<{ granularity: Granularity }>(insightsQuerySchema, req.query).granularity;
  const count = BUCKETS[granularity];

  const today = parseDate(isoDate(new Date()));
  const { currentStart, currentEnd, previousStart } = windows(today, granularity);

  const sessions = await db().inspectionSession.findMany({
    where: {
      status: { in: ['submitted', 'signed'] },
      sessionDate: { gte: previousStart, lt: currentEnd },
    },
    select: {
      status: true,
      sessionDate: true,
      units: { select: { verdict: true } },
    },
  });

  const voids = await db().inspectionSession.findMany({
    where: {
      status: 'void',
      sessionDate: { gte: previousStart, lt: currentEnd },
    },
    select: { sessionDate: true },
  });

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

  for (const session of sessions) {
    const isCurrent = session.sessionDate >= currentStart;
    const key = isoDate(bucketStart(session.sessionDate, granularity));
    const index = isCurrent ? currentIndex.get(key) : previousIndex.get(key);
    if (index === undefined) continue;
    const target = isCurrent ? buckets[index]!.current : buckets[index]!.previous;
    target.records += 1;
    target.axles += session.units.length;
    target.rejects += session.units.filter((unit) => unit.verdict === 'rej').length;
    if (session.status === 'signed') target.signed += 1;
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
  for (const session of voids) {
    const target = session.sessionDate >= currentStart ? totals.current : totals.previous;
    target.voids += 1;
  }

  // Open sheets are work in progress: they sit outside the counts above and
  // are listed instead, oldest first, so an unsubmitted shift is visible.
  const now = Date.now();
  const staleBefore = new Date(now - STALE_OPEN_MS);
  const [openTotal, staleOpen, openSheets] = await Promise.all([
    db().inspectionSession.count({ where: { status: 'open' } }),
    db().inspectionSession.count({
      where: { status: 'open', startedAt: { lt: staleBefore } },
    }),
    db().inspectionSession.findMany({
      where: { status: 'open' },
      orderBy: [{ sessionDate: 'asc' }, { startedAt: 'asc' }],
      take: 25,
      select: {
        id: true,
        sessionDate: true,
        shift: true,
        startedAt: true,
        opener: { select: { displayName: true } },
        units: { select: { verdict: true } },
      },
    }),
  ]);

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
      total: openTotal,
      limit: 25,
      staleTotal: staleOpen,
      sheets: openSheets.map((row) => ({
        id: row.id,
        sessionDate: dateOnly(row.sessionDate),
        shift: row.shift,
        openedBy: row.opener?.displayName ?? null,
        axles: row.units.length,
        rejects: row.units.filter((unit) => unit.verdict === 'rej').length,
        undecided: row.units.filter((unit) => unit.verdict === null).length,
        startedAt: row.startedAt,
        stale: row.startedAt.getTime() < staleBefore.getTime(),
      })),
    },
  });
}
