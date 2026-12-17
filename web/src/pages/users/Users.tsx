import { Fragment, useCallback, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { ApiError } from '../../api';
import { useAuth } from '../../auth';
import RoleChoices from '../../components/RoleChoices';
import { formatDate, formatDateTime } from '../../format';
import { useUsers } from '../../hooks/useUsers';
import type { AdminUser, CreatedInvitation, PendingInvitation, Role } from '../../types';
import { PIN_RULE, PASSWORD_MIN_LENGTH, isValidPin } from '../../validation';

function message(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Something went wrong. Try again.';
}

interface InviteForm {
  name: string;
  email: string;
  badge: string;
  roles: Role[];
}

export default function Users() {
  const { user: me } = useAuth();
  const {
    users,
    invitations,
    roles,
    emailSettings,
    ready,
    error,
    setError,
    reload,
    invite: createInvitation,
    revoke: revokeInvitation,
    updateRoles,
    updatePin,
    resetPassword,
    setActive: setAccountActive,
  } = useUsers();

  const inviteForm = useForm<InviteForm>({
    defaultValues: { name: '', email: '', badge: '', roles: ['operator'] },
    mode: 'onChange',
  });
  const inviteValues = inviteForm.watch();
  const [busy, setBusy] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedInvitation | null>(null);
  const [copied, setCopied] = useState(false);

  const [editing, setEditing] = useState<string | null>(null);
  const [pinFor, setPinFor] = useState<string | null>(null);
  const [passwordFor, setPasswordFor] = useState<string | null>(null);
  const editForm = useForm<{ roles: Role[] }>({ defaultValues: { roles: [] } });
  const pinForm = useForm<{ pin: string }>({ defaultValues: { pin: '' } });
  const passwordForm = useForm<{ password: string }>({ defaultValues: { password: '' } });
  const editRoles = editForm.watch('roles');
  const pinValue = pinForm.watch('pin');
  const passwordValue = passwordForm.watch('password');

  const labels = useMemo(() => new Map(roles.map((entry) => [entry.key, entry.label])), [roles]);
  const label = useCallback(
    (role: Role) => labels.get(role) ?? role.replace(/_/g, ' '),
    [labels],
  );

  const invite = inviteForm.handleSubmit(async (values) => {
    setBusy(true);
    setInviteError(null);
    setCopied(false);
    try {
      const result = await createInvitation({
        name: values.name,
        email: values.email,
        badge: values.badge.trim() || undefined,
        roles: values.roles,
      });
      setCreated(result);
      inviteForm.reset();
    } catch (err) {
      setInviteError(message(err));
    } finally {
      setBusy(false);
    }
  });

  function openInvite() {
    setInviteOpen(true);
    setInviteError(null);
    setCreated(null);
    setCopied(false);
  }

  function closeInvite() {
    setInviteOpen(false);
    setInviteError(null);
    setCreated(null);
    setCopied(false);
    inviteForm.reset();
  }

  async function revoke(invitation: PendingInvitation) {
    setError(null);
    try {
      await revokeInvitation(invitation.id);
    } catch (err) {
      setError(message(err));
    }
  }

  const saveRoles = editForm.handleSubmit(async (values) => {
    if (!editing) return;
    setError(null);
    try {
      await updateRoles(editing, values.roles);
      setEditing(null);
    } catch (err) {
      setError(message(err));
    }
  });

  const savePin = pinForm.handleSubmit(async (values) => {
    if (!pinFor) return;
    setError(null);
    try {
      await updatePin(pinFor, values.pin);
      setPinFor(null);
      pinForm.reset();
    } catch (err) {
      setError(message(err));
    }
  });

  const savePassword = passwordForm.handleSubmit(async (values) => {
    if (!passwordFor) return;
    setError(null);
    try {
      await resetPassword(passwordFor, values.password);
      setPasswordFor(null);
      passwordForm.reset();
    } catch (err) {
      setError(message(err));
    }
  });

  async function toggleActive(account: AdminUser) {
    setError(null);
    try {
      await setAccountActive(account.id, !account.active);
    } catch (err) {
      setError(message(err));
    }
  }

  async function copyLink(path: string) {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${path}`);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Users and access</h1>
          <p className="subtitle">
            Everyone who can open, sign or read a record. Invite someone to choose their own
            password, or create an account directly with an office password or a floor PIN.
          </p>
        </div>
        <div className="page-actions">
          <button type="button" className="button primary" onClick={openInvite}>
            Invite someone
          </button>
          <button type="button" className="button" onClick={() => void reload()} disabled={busy}>
            Refresh
          </button>
        </div>
      </header>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <section className="panel create-user-cta">
        <div>
          <h2>Create a user directly</h2>
          <p className="hint">
            No invitation is sent. Add an office account with email and password, or a floor
            account with badge and PIN.
          </p>
        </div>
        <Link to="/users/new" className="button primary">
          Create a user
        </Link>
      </section>

      <section>
        <h2 className="section-title">
          Accounts <span className="hint">{ready ? users.length : ''}</span>
        </h2>
        <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Sign-in</th>
              <th>Roles</th>
              <th>Status</th>
              <th>Last sign-in</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {users.map((account) => {
              const isSelf = me?.id === account.id;
              return (
                <Fragment key={account.id}>
                  <tr>
                    <td>
                      <Link to={`/users/${account.id}`} className="row-link">
                        {account.name}
                      </Link>
                      {account.badge && (
                        <div className="mono muted small">
                          {account.badge}
                          {account.hasPin ? '' : ' · no PIN yet'}
                        </div>
                      )}
                    </td>
                    <td className="mono">{account.email ?? '—'}</td>
                    <td>
                      <div className="role-tags">
                        {account.roles.map((role) => (
                          <span key={role} className="pill role">
                            {label(role)}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td>
                      <span className={`pill ${account.active ? 'active' : 'inactive'}`}>
                        {account.active ? 'Active' : 'Disabled'}
                      </span>
                    </td>
                    <td className="muted">{formatDateTime(account.lastLoginAt)}</td>
                    <td className="actions">
                      <button
                        type="button"
                        className="button small"
                        onClick={() => {
                          editForm.reset({ roles: account.roles });
                          setEditing(account.id);
                          setPinFor(null);
                          setPasswordFor(null);
                        }}
                      >
                        Edit roles
                      </button>
                      {account.badge && (
                        <button
                          type="button"
                          className="button small"
                          onClick={() => {
                            pinForm.reset();
                            setPinFor(account.id);
                            setEditing(null);
                            setPasswordFor(null);
                          }}
                        >
                          {account.hasPin ? 'Reset PIN' : 'Set PIN'}
                        </button>
                      )}
                      {account.email && (
                        <button
                          type="button"
                          className="button small"
                          onClick={() => {
                            passwordForm.reset();
                            setPasswordFor(account.id);
                            setEditing(null);
                            setPinFor(null);
                          }}
                        >
                          Reset password
                        </button>
                      )}
                      <button
                        type="button"
                        className="button small"
                        disabled={isSelf}
                        title={isSelf ? 'You cannot disable your own account' : undefined}
                        onClick={() => void toggleActive(account)}
                      >
                        {account.active ? 'Disable' : 'Enable'}
                      </button>
                    </td>
                  </tr>
                  {pinFor === account.id && (
                    <tr className="inline-edit">
                      <td colSpan={6}>
                        <div className="inline-edit-row">
                          <label className="field">
                            <span>New floor PIN for {account.badge} (4–12 digits)</span>
                            <input
                              className="mono"
                              inputMode="numeric"
                              {...pinForm.register('pin', PIN_RULE)}
                              autoFocus
                            />
                          </label>
                          <button
                            type="button"
                            className="button primary small"
                            disabled={!isValidPin(pinValue)}
                            onClick={() => void savePin()}
                          >
                            Save PIN
                          </button>
                          <button
                            type="button"
                            className="button small"
                            onClick={() => setPinFor(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                  {passwordFor === account.id && (
                    <tr className="inline-edit">
                      <td colSpan={6}>
                        <div className="inline-edit-row">
                          <label className="field">
                            <span>
                              New password for {account.email} (at least {PASSWORD_MIN_LENGTH}{' '}
                              characters)
                            </span>
                            <input
                              type="password"
                              autoComplete="new-password"
                              {...passwordForm.register('password')}
                              autoFocus
                            />
                          </label>
                          <button
                            type="button"
                            className="button primary small"
                            disabled={(passwordValue ?? '').length < PASSWORD_MIN_LENGTH}
                            onClick={() => void savePassword()}
                          >
                            Save password
                          </button>
                          <button
                            type="button"
                            className="button small"
                            onClick={() => setPasswordFor(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                  {editing === account.id && (
                    <tr className="inline-edit">
                      <td colSpan={6}>
                        <div className="inline-edit-row">
                          <Controller
                            control={editForm.control}
                            name="roles"
                            render={({ field }) => (
                              <RoleChoices roles={roles} value={field.value} onChange={field.onChange} />
                            )}
                          />
                          <button
                            type="button"
                            className="button primary small"
                            disabled={editRoles.length === 0}
                            onClick={() => void saveRoles()}
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            className="button small"
                            onClick={() => setEditing(null)}
                          >
                            Cancel
                          </button>
                        </div>
                        {editRoles.length === 0 && (
                          <p className="hint">An account needs at least one role.</p>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
        </div>
      </section>

      <section>
        <h2 className="section-title">
          Pending invitations <span className="hint">{invitations.length}</span>
        </h2>
        {invitations.length === 0 ? (
          <p className="hint">No invitation is waiting to be accepted.</p>
        ) : (
          <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Roles</th>
                <th>Invited by</th>
                <th>Expires</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {invitations.map((invitation) => (
                <tr key={invitation.id}>
                  <td>{invitation.name}</td>
                  <td className="mono">{invitation.email}</td>
                  <td>
                    <div className="role-tags">
                      {invitation.roles.map((role) => (
                        <span key={role} className="pill role">
                          {label(role)}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="muted">{invitation.invitedBy ?? '—'}</td>
                  <td className="muted">{formatDate(invitation.expiresAt)}</td>
                  <td className="actions">
                    <button
                      type="button"
                      className="button small"
                      onClick={() => void revoke(invitation)}
                    >
                      Revoke
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
        <p className="hint" style={{ marginTop: 8 }}>
          The link itself is shown once, when the invitation is created, and only its hash is
          stored. If it is lost, revoke the invitation and create another.
        </p>
      </section>

      {inviteOpen && (
        <div
          className="dialog-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busy) closeInvite();
          }}
        >
          <div
            className="dialog dialog-wide"
            role="dialog"
            aria-modal="true"
            aria-labelledby="invite-title"
          >
            <div>
              <h2 id="invite-title" className="dialog-title">
                Invite someone
              </h2>
              <p className="hint small">
                They choose their own password through a one-time link. A badge is only needed for
                the floor tablet; a PIN is set by an admin afterwards.
              </p>
            </div>

            <form className="invite-form" onSubmit={(event) => void invite(event)}>
              <label className="field">
                <span>Full name</span>
                <input {...inviteForm.register('name')} placeholder="Jordan Reyes" />
              </label>
              <label className="field">
                <span>Email</span>
                <input
                  type="email"
                  {...inviteForm.register('email')}
                  placeholder="jordan.reyes@ronsco.local"
                />
              </label>
              <label className="field">
                <span>Badge (floor PIN, optional)</span>
                <input className="mono" {...inviteForm.register('badge')} placeholder="OP-104" />
              </label>
              <div className="field invite-roles">
                <span>Roles</span>
                <Controller
                  control={inviteForm.control}
                  name="roles"
                  render={({ field }) => (
                    <RoleChoices roles={roles} value={field.value} onChange={field.onChange} />
                  )}
                />
              </div>
              <div className="invite-actions">
                <button
                  type="submit"
                  className="button primary"
                  disabled={
                    busy ||
                    !inviteValues.name.trim() ||
                    !inviteValues.email.trim() ||
                    inviteValues.roles.length === 0
                  }
                >
                  {busy ? 'Creating…' : 'Create invitation'}
                </button>
                <button type="button" className="button" disabled={busy} onClick={closeInvite}>
                  Close
                </button>
                <p className="hint">
                  {emailSettings?.configured
                    ? `They are emailed a one-time link from ${emailSettings.from}, valid for 7 days.`
                    : `Email is not configured (${emailSettings?.provider ?? 'log'}), so the one-time link is yours to send. It is valid for 7 days.`}{
                    ' '
                  }
                  Copy the link before closing this dialog; it is not shown again.
                </p>
              </div>
            </form>

            {inviteError && (
              <p className="error" role="alert">
                {inviteError}
              </p>
            )}

            {created && (
              <div className="invite-result">
                <p>
                  <strong>Invitation ready for {created.invitation.email}</strong>
                </p>
                <p className="hint">
                  {created.email.status === 'sent'
                    ? `Emailed to ${created.invitation.email} (${created.email.provider}). `
                    : created.email.status === 'failed'
                      ? `Email failed: ${created.email.error ?? 'the provider refused it'}. Send the link below instead. `
                      : 'Not emailed: send the link below. '}
                  It works once, expires {formatDate(created.invitation.expiresAt)}, and is not shown
                  again.
                </p>
                <div className="invite-link">
                  <input
                    readOnly
                    value={`${window.location.origin}${created.acceptPath}`}
                    onFocus={(event) => event.currentTarget.select()}
                    aria-label="Invitation link"
                  />
                  <button
                    type="button"
                    className="button"
                    onClick={() => void copyLink(created.acceptPath)}
                  >
                    {copied ? 'Copied' : 'Copy link'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
