import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { ApiError } from '../../api';
import RoleChoices from '../../components/RoleChoices';
import { useUsers } from '../../hooks/useUsers';
import type { AdminUser, Role } from '../../types';
import { PASSWORD_MIN_LENGTH, isValidPin } from '../../validation';

interface CreateForm {
  name: string;
  email: string;
  badge: string;
  password: string;
  pin: string;
  roles: Role[];
}

/**
 * Direct account creation: no invitation and no email. Office sign-in needs
 * an email and a password; floor sign-in needs a badge and a PIN. Fill one
 * pair or both. The account is active at once.
 */
export default function CreateUser() {
  const { roles, error, setError, create: createUserAccount } = useUsers();
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<AdminUser | null>(null);

  const form = useForm<CreateForm>({
    defaultValues: {
      name: '',
      email: '',
      badge: '',
      password: '',
      pin: '',
      roles: ['operator'],
    },
    mode: 'onChange',
  });
  const values = form.watch();
  const officeReady = Boolean(
    values.email?.trim() && (values.password ?? '').length >= PASSWORD_MIN_LENGTH,
  );
  const floorReady = Boolean(values.badge?.trim() && isValidPin(values.pin ?? ''));
  const canCreate = Boolean(
    values.name?.trim() && (values.roles?.length ?? 0) > 0 && (officeReady || floorReady),
  );

  const createUser = form.handleSubmit(async (data) => {
    setBusy(true);
    setError(null);
    setCreated(null);
    try {
      const account = await createUserAccount({
        name: data.name.trim(),
        email: data.email.trim() || undefined,
        badge: data.badge.trim() || undefined,
        password: data.password || undefined,
        pin: data.pin.trim() || undefined,
        roles: data.roles,
      });
      setCreated(account);
      form.reset();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  });

  return (
    <div className="page">
      <div className="record-toolbar">
        <Link to="/users" className="back-link">
          ← Back to users
        </Link>
      </div>

      <header className="page-head">
        <div>
          <h1>Create a user</h1>
          <p className="subtitle">
            No invitation is sent. The account works at once: office sign-in needs an email and a
            password of at least {PASSWORD_MIN_LENGTH} characters; floor sign-in needs a badge and
            a 4–12 digit PIN. Fill one pair or both.
          </p>
        </div>
      </header>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <section className="panel">
        <form className="invite-form" onSubmit={(event) => void createUser(event)}>
          <label className="field">
            <span>Full name</span>
            <input {...form.register('name')} placeholder="Jordan Reyes" />
          </label>
          <label className="field">
            <span>Email (office sign-in)</span>
            <input
              type="email"
              {...form.register('email')}
              placeholder="jordan.reyes@ronsco.local"
            />
          </label>
          <label className="field">
            <span>Password (at least {PASSWORD_MIN_LENGTH} characters)</span>
            <input
              type="password"
              autoComplete="new-password"
              {...form.register('password')}
              placeholder="Only with an email"
            />
          </label>
          <label className="field">
            <span>Badge (floor sign-in)</span>
            <input className="mono" {...form.register('badge')} placeholder="OP-104" />
          </label>
          <label className="field">
            <span>Floor PIN (4–12 digits)</span>
            <input
              className="mono"
              inputMode="numeric"
              {...form.register('pin')}
              placeholder="Only with a badge"
            />
          </label>
          <div className="field invite-roles">
            <span>Roles</span>
            <Controller
              control={form.control}
              name="roles"
              render={({ field }) => (
                <RoleChoices roles={roles} value={field.value} onChange={field.onChange} />
              )}
            />
          </div>
          <div className="invite-actions">
            <button type="submit" className="button primary" disabled={busy || !canCreate}>
              {busy ? 'Creating…' : 'Create user'}
            </button>
            <p className="hint">
              The password or PIN is stored hashed, and the creation is written to the audit trail.
            </p>
          </div>
        </form>

        {created && (
          <div className="invite-result">
            <p>
              <strong>{created.name} was created.</strong>
            </p>
            <p className="hint">
              {created.email && created.badge
                ? `Sign in with ${created.email} and the password you set, or on the floor tablet with badge ${created.badge} and its PIN.`
                : created.email
                  ? `Sign in with ${created.email} and the password you set.`
                  : `Sign in on the floor tablet with badge ${created.badge} and the PIN you set.`}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
