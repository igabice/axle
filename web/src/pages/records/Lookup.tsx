import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { formatDate, verdictLabel } from '../../format';
import { useLookup } from '../../hooks/useLookup';

interface LookupForm {
  serial: string;
}

export default function Lookup() {
  const { searched, records, error, busy, search } = useLookup();

  const { register, handleSubmit } = useForm<LookupForm>({ defaultValues: { serial: '' } });

  const submit = handleSubmit(async (values) => {
    await search(values.serial);
  });

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Record lookup</h1>
          <p className="subtitle">
            Every sheet an axle appears on, retrieved from the record as it stood on the day.
          </p>
        </div>
      </header>

      <form className="lookup-form" onSubmit={(event) => void submit(event)}>
        <label className="field">
          <span>Axle serial</span>
          <input
            className="mono"
            {...register('serial')}
            placeholder="AX-0001"
            autoFocus
          />
        </label>
        <button type="submit" className="button primary" disabled={busy}>
          {busy ? 'Searching…' : 'Search'}
        </button>
      </form>

      {error && <p className="error" role="alert">{error}</p>}

      {records !== null && records.length === 0 && (
        <div className="empty">
          <div className="empty-title">No record for {searched}</div>
          <p className="hint">Check the serial, or confirm the axle has been through QA.</p>
        </div>
      )}

      {records !== null && records.length > 0 && (
        <table className="table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Document</th>
              <th>Sheet position</th>
              <th>Role</th>
              <th>Verdict</th>
              <th>Record</th>
            </tr>
          </thead>
          <tbody>
            {records.map((record) => (
              <tr key={record.sessionId} className={record.verdict === 'rej' ? 'has-reject' : undefined}>
                <td>{formatDate(record.sessionDate)}</td>
                <td className="mono">
                  {record.documentNumber} · {record.documentRevision}
                </td>
                <td className="mono">
                  Group {record.column}, position {record.position}
                </td>
                <td>{record.role === 'full_check' ? 'Full check' : 'Follower'}</td>
                <td>
                  <span className={`verdict-tag ${record.verdict ?? 'none'}`}>
                    {verdictLabel(record.verdict)}
                  </span>
                </td>
                <td>
                  <Link to={`/records/${record.sessionId}`} className="row-link">
                    Open
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
