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
}
