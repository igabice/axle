import { useCallback, useEffect, useState } from 'react';
import { request } from '../api';
import type { QueueRow, RecordOwner, SessionPage, SessionRecord, ShiftSheet } from '../types';
import { errorMessage } from './errors';

export interface SessionQuery {
  openedBy?: string;
  status?: string;
  rejects?: string;
  from?: string;
  to?: string;
  limit: number;
  offset: number;
}

/** A page of sheets, filtered the same way the API filters them. */
export function useSessionList({ openedBy, status, rejects, from, to, limit, offset }: SessionQuery) {
  const [result, setResult] = useState<SessionPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    const query = new URLSearchParams();
    query.set('limit', String(limit));
    query.set('offset', String(offset));
    if (openedBy) query.set('openedBy', openedBy);
    if (status) query.set('status', status);
    if (rejects) query.set('rejects', rejects);
    if (from) query.set('from', from);
    if (to) query.set('to', to);

    let live = true;
    setLoading(true);
    setError(null);
    request<SessionPage>(`/api/sessions?${query.toString()}`)
      .then((loaded) => {
        if (live) setResult(loaded);
      })
      .catch((err) => {
        if (live) {
          setError(errorMessage(err, 'Could not load the records.'));
          setResult(null);
        }
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [openedBy, status, rejects, from, to, limit, offset, tick]);

  return { result, error, loading, reload };
}

const OPEN_SHEET_EVENT = 'axle:open-sheet-changed';

/**
 * Tells the reminder banner that a sheet opened, submitted or voided. Pass the
 * closed sheet id so the banner clears at once, even if the reload fails.
 */
export function notifyOpenSheetChanged(closedSheetId?: string) {
  window.dispatchEvent(new CustomEvent(OPEN_SHEET_EVENT, { detail: closedSheetId }));
}

/** The signed-in user's own open sheet, for the reminder banner on every tab. */
export function useOwnOpenSheet(userId?: string) {
  const [sheet, setSheet] = useState<QueueRow | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!userId) {
      setSheet(null);
      return;
    }
    let live = true;
    const query = new URLSearchParams({
      openedBy: userId,
      status: 'open',
      limit: '1',
      offset: '0',
    });
    request<SessionPage>(`/api/sessions?${query.toString()}`)
      .then((loaded) => {
        if (live) setSheet(loaded.sessions[0] ?? null);
      })
      .catch(() => {
        // Keep the last known reminder while the network is down.
      });
    return () => {
      live = false;
    };
  }, [userId, tick]);

  useEffect(() => {
    const reload = () => setTick((n) => n + 1);
    const onChange = (event: Event) => {
      const closedId = (event as CustomEvent<string | undefined>).detail;
      if (closedId) {
        setSheet((current) => (current?.id === closedId ? null : current));
      }
      reload();
    };
    window.addEventListener(OPEN_SHEET_EVENT, onChange);
    window.addEventListener('focus', reload);
    return () => {
      window.removeEventListener(OPEN_SHEET_EVENT, onChange);
      window.removeEventListener('focus', reload);
    };
  }, []);

  return sheet;
}

/**
 * Non-void sheets already on a date and shift, plus the caller's own open
 * sheet (on any date and shift), so the start form can warn.
 */
export function useShiftSheets(date: string, shift: string) {
  const [sheets, setSheets] = useState<ShiftSheet[]>([]);
  const [openSheet, setOpenSheet] = useState<ShiftSheet | null>(null);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    if (!date || !shift) {
      setSheets([]);
      setOpenSheet(null);
      return;
    }
    let live = true;
    const query = new URLSearchParams({ date, shift });
    request<{ sheets: ShiftSheet[]; openSheet: ShiftSheet | null }>(
      `/api/sessions/same-shift?${query.toString()}`,
    )
      .then((loaded) => {
        if (!live) return;
        setSheets(loaded.sheets);
        setOpenSheet(loaded.openSheet ?? null);
      })
      .catch(() => {
        if (!live) return;
        setSheets([]);
        setOpenSheet(null);
      });
    return () => {
      live = false;
    };
  }, [date, shift, tick]);

  return { sheets, openSheet, reload };
}

/** The people who opened at least one sheet, for the "opened by" filter. */
export function useOpeners() {
  const [openers, setOpeners] = useState<RecordOwner[]>([]);

  useEffect(() => {
    let live = true;
    request<{ openers: RecordOwner[] }>('/api/sessions/openers')
      .then((loaded) => {
        if (live) setOpeners(loaded.openers);
      })
      .catch(() => {
        if (live) setOpeners([]);
      });
    return () => {
      live = false;
    };
  }, []);

  return openers;
}

/** The review queue: submitted sheets, newest first. */
export function useQueue() {
  const [rows, setRows] = useState<QueueRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await request<{ sessions: QueueRow[] }>('/api/sessions?status=submitted');
      setRows(result.sessions);
    } catch (err) {
      setError(errorMessage(err, 'Could not load the queue.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { rows, error, loading, reload };
}

export interface NewSheet {
  sessionDate: string;
  shift: string;
  wheelsetSize: 'R' | 'OS';
}

/** Opens a sheet and returns it, so the caller can navigate to it. */
export function useCreateRecord() {
  const open = useCallback(async (input: NewSheet) => {
    const record = await request<SessionRecord>('/api/sessions', { method: 'POST', body: input });
    notifyOpenSheetChanged();
    return record.session;
  }, []);

  return { open };
}
