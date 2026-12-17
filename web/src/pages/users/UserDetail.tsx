import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../../auth';
import RoleChoices from '../../components/RoleChoices';
import { formatDate, formatDateTime, humanise } from '../../format';
import { useUserDetail } from '../../hooks/useUsers';
import type { Role } from '../../types';
import { PIN_RULE, PASSWORD_MIN_LENGTH, isValidPin } from '../../validation';

export default function UserDetail() {
  const { id } = useParams<{ id: string }>();
  const { user: me } = useAuth();

  const { detail, catalogue, error, busy, reload, update: save } = useUserDetail(id);

  const nameForm = useForm<{ name: string }>({ defaultValues: { name: '' } });
  const pinForm = useForm<{ pin: string }>({ defaultValues: { pin: '' } });
  const passwordForm = useForm<{ password: string }>({ defaultValues: { password: '' } });
  const nameValues = nameForm.watch();
  const pinValues = pinForm.watch();
  const passwordValues = passwordForm.watch();

  const [editingRoles, setEditingRoles] = useState(false);
  const [draftRoles, setDraftRoles] = useState<Role[]>([]);
  const [passwordDone, setPasswordDone] = useState(false);

  // Every load, including the one after a save, starts the name field at the
  // value the API now holds.
  useEffect(() => {
    if (detail) nameForm.reset({ name: detail.user.name });
  }, [detail, nameForm]);

  const label = (role: Role) =>
    catalogue.find((entry) => entry.key === role)?.label ?? humanise(role);

  const user = detail?.user;
  const activity = detail?.activity;
  const isSelf = !!user && me?.id === user.id;

  return (
    <div className="page">
      <Link to="/users" className="back-link">
        ← Users
      </Link>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {!detail && !error && <p className="hint">Loading…</p>}

      {detail && user && activity && (
        <>
          <header className="page-head">
            <div>
              <h1>{user.name}</h1>
              <p className="subtitle">
                {user.email ? user.email : `Badge ${user.badge ?? '—'}`}
                {' · '}
                {user.roles.map(label).join(', ')}
                {user.active ? '' : ' · disabled'}
              </p>
            </div>
            <div className="page-actions">
              <Link to="/roles" className="button">
                Roles &amp; permissions
              </Link>
              <button
                type="button"
                className="button"
                onClick={() => void reload()}
                disabled={busy !== null}
              >
                Refresh
              </button>
            </div>
          </header>

          <div className="detail-layout">
            <div className="detail-main">
              <div className="kpis">
                <div className="kpi">
                  <div className="kpi-label">Records opened</div>
                  <div className="kpi-value">{activity.records}</div>
                  <div className="kpi-delta">
                    {activity.open} open · {activity.submitted} awaiting review
                  </div>
                </div>
                <div className="kpi">
                  <div className="kpi-label">Axles inspected</div>
                  <div className="kpi-value">{activity.axles}</div>
                  <div className="kpi-delta">{activity.signed} sheet(s) signed off</div>
                </div>
                <div className="kpi">
                  <div className="kpi-label">Rejected axles</div>
                  <div className="kpi-value">{activity.rejects}</div>
                  <div className="kpi-delta">{activity.voids} sheet(s) voided</div>
                </div>
                <div className="kpi">
                  <div className="kpi-label">Sign-offs given</div>
                  <div className="kpi-value">{activity.signatures}</div>
                  <div className="kpi-delta">Recorded, reviewed or approved</div>
                </div>
              </div>

              <section>
                <h2 className="section-title">
                  Records created <span className="hint">{detail.records.length}</span>
                </h2>
                {detail.records.length === 0 ? (
                  <div className="empty">
                    <div className="empty-title">No records opened by this account</div>
                    <p className="hint">
                      Sheets opened from this sign-in appear here, newest first. Records from before
                      accounts were identified have no opener and cannot be listed.
                    </p>
                  </div>
                ) : (
                  <div className="table-wrap">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Wheelset</th>
                          <th className="num">Axles</th>
                          <th className="num">Rejects</th>
                          <th>Status</th>
                          <th>Submitted</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detail.records.map((record) => (
                          <tr
                            key={record.id}
                            className={record.rejectCount > 0 ? 'has-reject' : undefined}
                          >
                            <td>
                              <Link to={`/records/${record.id}`} className="row-link">
                                {formatDate(record.sessionDate)}
                              </Link>
                              <div className="mono muted small">
                                {record.documentNumber} rev {record.documentRevision}
                              </div>
                            </td>
                            <td className="mono">{record.wheelsetSize ?? '—'}</td>
                            <td className="num mono">{record.unitCount}</td>
                            <td className="num mono">
                              {record.rejectCount > 0 ? (
                                <span className="pill rej">{record.rejectCount}</span>
                              ) : (
                                <span className="muted">0</span>
                              )}
                            </td>
                            <td>
                              <span className={`pill ${record.status}`}>{record.status}</span>
                            </td>
                            <td className="muted">{formatDateTime(record.submittedAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <section>
                <h2 className="section-title">Account history</h2>
                {detail.events.length === 0 ? (
                  <p className="hint">No changes have been recorded against this account.</p>
                ) : (
                  <ul className="audit">
                    {detail.events.map((event) => (
                      <li key={event.id}>
                        <span className="audit-action">{humanise(event.action)}</span>
                        <span className="muted small">{formatDateTime(event.occurredAt)}</span>
                        <span className="muted">{event.actor ?? 'system'}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            <aside className="detail-side">
              <section className="panel">
                <h2>Account</h2>
                <dl className="fact-list">
                  <div className="fact">
                    <dt>Sign-in</dt>
                    <dd className="mono">{user.email ?? '—'}</dd>
                  </div>
                  <div className="fact">
                    <dt>Badge</dt>
                    <dd className="mono">{user.badge ?? '—'}</dd>
                  </div>
                  <div className="fact">
                    <dt>Floor PIN</dt>
                    <dd>{user.hasPin ? 'Set' : user.badge ? 'Not set' : 'No badge'}</dd>
                  </div>
                  <div className="fact">
                    <dt>Status</dt>
                    <dd>
                      <span className={`pill ${user.active ? 'active' : 'inactive'}`}>
                        {user.active ? 'Active' : 'Disabled'}
                      </span>
                    </dd>
                  </div>
                  <div className="fact">
                    <dt>Added</dt>
                    <dd>{formatDate(user.createdAt)}</dd>
                  </div>
                  <div className="fact">
                    <dt>Last sign-in</dt>
                    <dd>{formatDateTime(user.lastLoginAt)}</dd>
                  </div>
                </dl>

                <label className="field">
                  <span>Display name</span>
                  <input {...nameForm.register('name')} disabled={busy !== null} />
                </label>
                <div className="panel-actions">
                  <button
                    type="button"
                    className="button primary small"
                    disabled={
                      busy !== null ||
                      !nameValues.name.trim() ||
                      nameValues.name.trim() === user.name
                    }
                    onClick={nameForm.handleSubmit(async (values) => {
                      await save('name', { name: values.name });
                    })}
                  >
                    {busy === 'name' ? 'Saving…' : 'Save name'}
                  </button>
                </div>
              </section>

              <section className="panel">
                <h2>Roles</h2>
                <div className="role-tags">
                  {user.roles.map((role) => (
                    <span key={role} className="pill role">
                      {label(role)}
                    </span>
                  ))}
                </div>

                {editingRoles ? (
                  <>
                    <div className="access-editor">
                      <RoleChoices
                        roles={catalogue}
                        value={draftRoles}
                        onChange={setDraftRoles}
                        disabled={busy !== null}
                      />
                      {draftRoles.length === 0 && (
                        <p className="hint">An account needs at least one role.</p>
                      )}
                    </div>
                    <div className="panel-actions">
                      <button
                        type="button"
                        className="button small"
                        disabled={busy !== null || draftRoles.length === 0}
                        onClick={() =>
                          void save('roles', { roles: draftRoles }, () => setEditingRoles(false))
                        }
                      >
                        {busy === 'roles' ? 'Saving…' : 'Save roles'}
                      </button>
                      <button
                        type="button"
                        className="button small"
                        disabled={busy !== null}
                        onClick={() => {
                          setDraftRoles(user.roles);
                          setEditingRoles(false);
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="panel-actions">
                    <button
                      type="button"
                      className="button small"
                      disabled={busy !== null}
                      onClick={() => {
                        setDraftRoles(user.roles);
                        setEditingRoles(true);
                      }}
                    >
                      Edit roles
                    </button>
                    <Link to="/roles" className="link-button">
                      Role definitions
                    </Link>
                  </div>
                )}
              </section>

              <section className="panel">
                <h2>Floor PIN</h2>
                {user.badge ? (
                  <>
                    <p className="hint">
                      {user.hasPin
                        ? `A PIN is set for badge ${user.badge}. Setting a new one replaces it.`
                        : `Badge ${user.badge} has no PIN yet, so it cannot sign in on the floor.`}
                    </p>
                    <label className="field">
                      <span>{user.hasPin ? 'New PIN (4–12 digits)' : 'PIN (4–12 digits)'}</span>
                      <input
                        className="mono"
                        inputMode="numeric"
                        {...pinForm.register('pin', PIN_RULE)}
                        disabled={busy !== null}
                      />
                    </label>
                    <div className="panel-actions">
                      <button
                        type="button"
                        className="button small"
                        disabled={busy !== null || !isValidPin(pinValues.pin)}
                        onClick={pinForm.handleSubmit(async (values) => {
                          await save('pin', { pin: values.pin }, () => pinForm.reset());
                        })}
                      >
                        {busy === 'pin' ? 'Saving…' : user.hasPin ? 'Reset PIN' : 'Set PIN'}
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="hint">
                    A floor PIN needs a badge, and this account signs in with an email address.
                  </p>
                )}
              </section>

              <section className="panel">
                <h2>Password</h2>
                {user.email ? (
                  <>
                    <p className="hint">
                      Set a new sign-in password for {user.email}. The old password stops working at
                      once. Share the new password with the account owner; it is not shown again.
                    </p>
                    <form
                      onSubmit={passwordForm.handleSubmit(async (values) => {
                        setPasswordDone(false);
                        await save('password', { password: values.password }, () => {
                          passwordForm.reset();
                          setPasswordDone(true);
                        });
                      })}
                    >
                      <label className="field">
                        <span>New password (at least {PASSWORD_MIN_LENGTH} characters)</span>
                        <input
                          type="password"
                          autoComplete="new-password"
                          {...passwordForm.register('password')}
                          onInput={() => setPasswordDone(false)}
                          disabled={busy !== null}
                        />
                      </label>
                      {passwordDone && <p className="hint">Password saved.</p>}
                      <div className="panel-actions">
                        <button
                          type="submit"
                          className="button small"
                          disabled={
                            busy !== null ||
                            (passwordValues.password ?? '').length < PASSWORD_MIN_LENGTH
                          }
                        >
                          {busy === 'password' ? 'Saving…' : 'Reset password'}
                        </button>
                      </div>
                    </form>
                  </>
                ) : (
                  <p className="hint">
                    A password needs an email address, and this account signs in on the floor with a
                    badge and PIN.
                  </p>
                )}
              </section>

              <section className="panel">
                <h2>Access</h2>
                <p className="hint">
                  {user.active
                    ? 'This account can sign in. Disabling it blocks new sign-ins and refuses the next request from any session it already holds — the account is checked on every call.'
                    : 'This account is disabled. Any session it still holds is refused on its next request.'}
                </p>
                <div className="panel-actions">
                  <button
                    type="button"
                    className="button small"
                    disabled={busy !== null || isSelf}
                    title={isSelf ? 'You cannot disable your own account' : undefined}
                    onClick={() => void save('active', { isActive: !user.active })}
                  >
                    {busy === 'active' ? 'Saving…' : user.active ? 'Disable account' : 'Enable account'}
                  </button>
                </div>
              </section>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
