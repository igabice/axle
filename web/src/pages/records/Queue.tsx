import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth';
import { formatDate, formatDateTime } from '../../format';
import { useQueue } from '../../hooks/useRecords';

export default function Queue() {
  const navigate = useNavigate();
  const { can } = useAuth();
  const canRecord = can('sheets.open');
  const { rows, error, loading, reload } = useQueue();

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Review queue</h1>
          <p className="subtitle">
            Sheets submitted from the floor and awaiting review. Rejects are marked in red.
          </p>
        </div>
        <div className="page-actions">
          {canRecord && (
            <Link to="/records/new" className="button primary">
              Open a sheet
            </Link>
          )}
          <button type="button" className="button" onClick={() => void reload()} disabled={loading}>
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </header>

      {error && <p className="error" role="alert">{error}</p>}

      {rows === null && !error && <p className="hint">Loading…</p>}

      {rows !== null && rows.length === 0 && (
        <div className="empty">
          <div className="empty-title">Nothing is waiting for review</div>
          <p className="hint">
            Submitted sheets appear here as soon as the operator closes a session on the floor.
          </p>
        </div>
      )}

      {rows !== null && rows.length > 0 && (
        <table className="table queue-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Shift</th>
              <th>Operator</th>
              <th>Wheelset</th>
              <th className="num">Axles</th>
              <th className="num">Rejects</th>
              <th>Submitted</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.id}
                className={row.reject_count > 0 ? 'has-reject' : undefined}
                onClick={() => navigate(`/records/${row.id}`)}
              >
                <td>
                  <Link to={`/records/${row.id}`} className="row-link">
                    {formatDate(row.session_date)}
                  </Link>
                </td>
                <td className="capitalise">{row.shift ?? '—'}</td>
                <td className="mono">{row.operator_initial}</td>
                <td className="mono">{row.wheelset_size ?? '—'}</td>
                <td className="num mono">{row.unit_count}</td>
                <td className="num mono">
                  {row.reject_count > 0 ? (
                    <span className="pill rej">{row.reject_count}</span>
                  ) : (
                    <span className="muted">0</span>
                  )}
                </td>
                <td className="muted">{formatDateTime(row.submitted_at)}</td>
                <td>
                  <span className={`pill ${row.status}`}>{row.status}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
