import { useCallback, useEffect, useState } from 'react';
import { request } from '../api';
import type { AuditEvent, ReadingsResult, ScanResult, SessionRecord } from '../types';
import { errorMessage } from './errors';
import { notifyOpenSheetChanged } from './useRecords';

/** One sheet: its record, a scan, a save of readings, a submit and a sign-off. */
export function useRecord(id: string | undefined, loadFailed: string) {
  const [record, setRecord] = useState<SessionRecord | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!id) return;
    setError(null);
    try {
      setRecord(await request<SessionRecord>(`/api/sessions/${id}`));
    } catch (err) {
      setError(errorMessage(err, loadFailed));
    }
  }, [id, loadFailed]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const scan = useCallback(
    async (serial: string) => {
      if (!id) throw new Error('No sheet is open.');
      return request<ScanResult>(`/api/sessions/${id}/scan`, {
        method: 'POST',
        body: { serial },
      });
    },
    [id],
  );

  const saveReadings = useCallback(
    async (unitId: string, body: Record<string, unknown>) => {
      if (!id) throw new Error('No sheet is open.');
      return request<ReadingsResult>(`/api/sessions/${id}/units/${unitId}/readings`, {
        method: 'PUT',
        body,
      });
    },
    [id],
  );

  const submit = useCallback(async () => {
    if (!id) return;
    await request(`/api/sessions/${id}/submit`, { method: 'POST' });
    notifyOpenSheetChanged(id);
  }, [id]);

  const voidSheet = useCallback(
    async (reason: string) => {
      if (!id) throw new Error('No sheet is open.');
      const updated = await request<SessionRecord>(`/api/sessions/${id}/void`, {
        method: 'POST',
        body: { reason },
      });
      setRecord(updated);
      notifyOpenSheetChanged(updated.session.id);
      return updated;
    },
    [id],
  );

  const sign = useCallback(
    async (meaning: 'reviewed' | 'approved', comment?: string) => {
      if (!id) throw new Error('No sheet is open.');
      const updated = await request<SessionRecord>(`/api/sessions/${id}/signatures`, {
        method: 'POST',
        body: { meaning, ...(comment ? { comment } : {}) },
      });
      setRecord(updated);
      return updated;
    },
    [id],
  );

  return { record, error, setError, reload, scan, saveReadings, submit, sign, voidSheet };
}

/** The audit events of one sheet, when the account may read them. */
export function useAudit(id: string | undefined, enabled: boolean) {
  const [events, setEvents] = useState<AuditEvent[] | null>(null);

  const reload = useCallback(async () => {
    if (!id || !enabled) return;
    try {
      const result = await request<{ events: AuditEvent[] }>(`/api/sessions/${id}/audit`);
      setEvents(result.events);
    } catch {
      setEvents(null);
    }
  }, [id, enabled]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { events, reload };
}
