import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { request } from '../../api';
import { useAuth } from '../../auth';
import VoidSheetDialog from '../../components/VoidSheetDialog';
import { formatDate, formatDateTime } from '../../format';
import {
  notifyOpenSheetChanged,
  useOpeners,
  useSessionList,
} from '../../hooks/useRecords';
import type { QueueRow } from '../../types';

const PAGE_SIZE = 25;

const SIGN_OFF = [
  { value: '', label: 'Any sign-off' },
  { value: 'open', label: 'Open' },
  { value: 'submitted', label: 'Awaiting review' },
  { value: 'signed', label: 'Signed off' },
  { value: 'void', label: 'Voided' },
];

const REJECTS = [
  { value: '', label: 'Any verdict' },
  { value: 'yes', label: 'Has rejected axles' },
  { value: 'no', label: 'No rejects' },
];

export default function Records() {
  const [search, setSearch] = useSearchParams();

  const user = search.get('user') ?? '';
  const status = search.get('status') ?? '';
  const rejects = search.get('rejects') ?? '';
  const from = search.get('from') ?? '';
  const to = search.get('to') ?? '';
  const pageNumber = Math.max(Number(search.get('page') ?? 1) || 1, 1);
  const filtered = Boolean(user || status || rejects || from || to);

  const { user: authUser, can } = useAuth();
  const canVoid = can('sheets.void');
  const canRecordSheet = can('sheets.open') || can('sheets.enter');
  const [voidFor, setVoidFor] = useState<QueueRow | null>(null);

  const openers = useOpeners();
  const { result, error, loading, reload } = useSessionList({
    openedBy: user,
    status,
    rejects,
    from,
    to,
    limit: PAGE_SIZE,
    offset: (pageNumber - 1) * PAGE_SIZE,
  });

  /** Any filter change starts again at page 1. */
  function update(changes: Record<string, string>) {
    const next = new URLSearchParams(search);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (!('page' in changes)) next.delete('page');
    setSearch(next, { replace: true });
  }

  function goToPage(target: number) {
    update({ page: target <= 1 ? '' : String(target) });
  }

  const total = result?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const firstRow = total === 0 ? 0 : (pageNumber - 1) * PAGE_SIZE + 1;
  const lastRow = Math.min(pageNumber * PAGE_SIZE, total);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Records</h1>
          <p className="subtitle">
            Every sheet in the system, newest first. Filter by who opened it, its sign-off state,
            whether any axle was rejected, and the sheet date. Links are shareable — the filters are
            part of the URL. The review queue stays the shortcut for sheets awaiting review.
          </p>
        </div>
        <div className="page-actions">
          <Link to="/queue" className="button">
            Review queue
          </Link>
        </div>
      </header>

      <div className="filter-bar">
        <label className="field">
          <span>Opened by</span>
          <select value={user} onChange={(event) => update({ user: event.target.value })}>
            <option value="">Anyone</option>
            {openers.map((opener) => (
              <option key={opener.id} value={opener.id}>
                {opener.name}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Sign-off</span>
          <select value={status} onChange={(event) => update({ status: event.target.value })}>
            {SIGN_OFF.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Rejected axles</span>
          <select value={rejects} onChange={(event) => update({ rejects: event.target.value })}>
            {REJECTS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Sheet date from</span>
          <input type="date" value={from} onChange={(event) => update({ from: event.target.value })} />
        </label>

        <label className="field">
          <span>Sheet date to</span>
          <input type="date" value={to} onChange={(event) => update({ to: event.target.value })} />
        </label>

        <div className="filter-actions">
          <button
            type="button"
            className="button small"
            disabled={!filtered}
            onClick={() => setSearch(new URLSearchParams(), { replace: true })}
          >
            Clear filters
          </button>
        </div>
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {!result && !error && <p className="hint">Loading records…</p>}

      {result && total === 0 && (
        <div className="empty">
          <div className="empty-title">No sheets match these filters</div>
          <p className="hint">
            {filtered
              ? 'Widen the date range or clear a filter to see more.'
              : 'Sheets appear here as soon as an operator opens one on the floor.'}
          </p>
        </div>
      )}

      {result && total > 0 && (
        <>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Sheet date</th>
                  <th>Opened by</th>
                  <th>Document</th>
                  <th className="num">Axles</th>
                  <th className="num">Rejects</th>
                  <th>Sign-off</th>
                  <th>Submitted</th>
                  {(canVoid || canRecordSheet) && <th />}
                </tr>
              </thead>
              <tbody>
                {result.sessions.map((row) => (
                  <tr key={row.id} className={row.reject_count > 0 ? 'has-reject' : undefined}>
                    <td>
                      <Link to={`/records/${row.id}`} className="row-link">
                        {formatDate(row.session_date)}
                      </Link>
                    </td>
                    <td>
                      {row.opened_by_name ?? <span className="muted">Unknown</span>}
                      <div className="mono muted small">{row.operator_initial}</div>
                    </td>
                    <td className="mono small">
                      {row.document_number} rev {row.document_revision}
                    </td>
                    <td className="num mono">{row.unit_count}</td>
                    <td className="num mono">
                      {row.reject_count > 0 ? (
                        <span className="pill rej">{row.reject_count}</span>
                      ) : (
                        <span className="muted">0</span>
                      )}
                    </td>
                    <td>
                      <span className={`pill ${row.status}`}>{row.status}</span>
                    </td>
                    <td className="muted">{formatDateTime(row.submitted_at)}</td>
                    {(canVoid || canRecordSheet) && (
                      <td className="actions">
                        {(row.status === 'open' || row.status === 'submitted') &&
                          (canVoid ||
                            (row.status === 'open' &&
                              canRecordSheet &&
                              row.opened_by === authUser?.id)) && (
                            <button
                              type="button"
                              className="button small"
                              onClick={() => setVoidFor(row)}
                              title={
                                row.status === 'open'
                                  ? 'Discard this open sheet and keep it with the status void'
                                  : 'Void this sheet and keep it with the status void'
                              }
                            >
                              {row.status === 'open' ? 'Discard' : 'Void'}
                            </button>
                          )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="pager">
            <p className="hint">
              {loading ? 'Refreshing…' : `Showing ${firstRow}–${lastRow} of ${total}`}
            </p>
            <div className="pager-actions">
              <button
                type="button"
                className="button small"
                disabled={pageNumber <= 1 || loading}
                onClick={() => goToPage(pageNumber - 1)}
              >
                Previous
              </button>
              <span className="hint">
                Page {pageNumber} of {pages}
              </span>
              <button
                type="button"
                className="button small"
                disabled={pageNumber >= pages || loading}
                onClick={() => goToPage(pageNumber + 1)}
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}

      {voidFor && (
        <VoidSheetDialog
          title={voidFor.status === 'open' ? 'Discard this open sheet?' : 'Void this sheet?'}
          onClose={() => setVoidFor(null)}
          onVoid={async (reason) => {
            await request(`/api/sessions/${voidFor.id}/void`, {
              method: 'POST',
              body: { reason },
            });
            notifyOpenSheetChanged(voidFor.id);
            setVoidFor(null);
            reload();
          }}
        />
      )}
    </div>
  );
}
