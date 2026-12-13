import { useEffect, useState } from 'react';
import { request } from '../api';
import type { InsightGranularity, Insights } from '../types';
import { errorMessage } from './errors';

/** The dashboard figures for one reporting period. */
export function useInsights(granularity: InsightGranularity) {
  const [data, setData] = useState<Insights | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    request<Insights>(`/api/insights?granularity=${granularity}`)
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, 'Could not load insights.'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [granularity]);

  return { data, loading, error };
}
