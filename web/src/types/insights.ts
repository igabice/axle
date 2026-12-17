export type InsightGranularity = 'day' | 'week' | 'month';

export interface InsightTotals {
  records: number;
  axles: number;
  rejects: number;
  signed: number;
}

export interface InsightBucket {
  key: string;
  label: string;
  previousKey: string;
  current: InsightTotals;
  previous: InsightTotals;
}

export interface InsightOpenSheet {
  id: string;
  sessionDate: string;
  shift: string | null;
  openedBy: string | null;
  axles: number;
  rejects: number;
  undecided: number;
  startedAt: string;
  /** Open for more than 8 hours. */
  stale: boolean;
}

export interface Insights {
  granularity: InsightGranularity;
  today: string;
  generatedAt: string;
  windows: {
    current: { from: string; to: string };
    previous: { from: string; to: string };
  };
  totals: {
    current: InsightTotals & { voids: number };
    previous: InsightTotals & { voids: number };
  };
  buckets: InsightBucket[];
  open: {
    total: number;
    limit: number;
    /** Open for more than 8 hours, across every open sheet. */
    staleTotal: number;
    sheets: InsightOpenSheet[];
  };
}
