import { useCallback, useState } from 'react';
import { request } from '../api';
import type { RecordHit } from '../types';
import { errorMessage } from './errors';

/** Every sheet an axle serial appears on. */
export function useLookup() {
  const [searched, setSearched] = useState<string | null>(null);
  const [records, setRecords] = useState<RecordHit[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const search = useCallback(async (serial: string) => {
    const value = serial.trim();
    if (!value) return;
    setBusy(true);
    setError(null);
    try {
      const result = await request<{ serial: string; records: RecordHit[] }>(
        `/api/records?serial=${encodeURIComponent(value)}`,
      );
      setRecords(result.records);
      setSearched(result.serial);
    } catch (err) {
      setError(errorMessage(err, 'Could not search the records.'));
      setRecords(null);
    } finally {
      setBusy(false);
    }
  }, []);

  return { searched, records, error, busy, search };
}
