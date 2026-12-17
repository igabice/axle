import { useParams } from 'react-router-dom';
import { useAuth } from '../../auth';
import { useRecord } from '../../hooks/useRecord';
import RecordSheet from './RecordSheet';
import RecordView from './RecordView';

/** The loaded sheet, shared by the editor and the record view. */
export type RecordState = ReturnType<typeof useRecord>;

/**
 * One page for one sheet at /records/:id. While the sheet is open and the
 * user can record, the page is the sheet editor. Otherwise it is the record:
 * readings, sign-off, audit trail and PDF export.
 */
export default function RecordPage() {
  const { id } = useParams<{ id: string }>();
  const { can } = useAuth();
  const state = useRecord(id, 'Could not load this sheet.');

  if (!state.record) {
    return (
      <div className="page">
        {state.error ? (
          <p className="error" role="alert">
            {state.error}
          </p>
        ) : (
          <p className="hint">Loading sheet…</p>
        )}
      </div>
    );
  }

  const editable = state.record.session.status === 'open' && can('sheets.enter');
  return editable ? <RecordSheet state={state} /> : <RecordView state={state} />;
}
