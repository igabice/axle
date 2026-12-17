import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { ApiError, request } from '../../api';
import { useAuth } from '../../auth';
import { passwordError } from '../../validation';

interface PasswordForm {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

/** Changing your own office sign-in password. Floor accounts use a PIN. */
export default function ChangePassword() {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);

  const form = useForm<PasswordForm>({
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
    mode: 'onChange',
  });
  const values = form.watch();

  const submit = form.handleSubmit(async (data) => {
    if (!data.currentPassword) {
      setFieldError('Enter your current password.');
      return;
    }
    const problem = passwordError(data.newPassword, data.confirmPassword);
    if (problem) {
      setFieldError(problem);
      return;
    }
    setFieldError(null);
    setBusy(true);
    setError(null);
    setDone(false);
    try {
      await request('/api/auth/change-password', {
        method: 'POST',
        body: {
          currentPassword: data.currentPassword,
          newPassword: data.newPassword,
        },
      });
      setDone(true);
      form.reset();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not change the password.');
    } finally {
      setBusy(false);
    }
  });

  const floorOnly = user?.email === null;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Change password</h1>
          <p className="subtitle">
            {user?.email
              ? `Signed in as ${user.email}. Your new password must be at least 10 characters.`
              : 'Your new password must be at least 10 characters.'}
          </p>
        </div>
      </header>

      {floorOnly ? (
        <p className="hint">
          This account signs in on the floor tablet with a badge and PIN, so it has no password.
          Ask a user manager to reset the PIN if you need a new one.
        </p>
      ) : (
        <section className="panel">
          <form className="login-form" onSubmit={(event) => void submit(event)}>
            <label className="field">
              <span>Current password</span>
              <input
                type="password"
                autoComplete="current-password"
                {...form.register('currentPassword')}
              />
            </label>
            <label className="field">
              <span>New password (at least 10 characters)</span>
              <input
                type="password"
                autoComplete="new-password"
                {...form.register('newPassword')}
              />
            </label>
            <label className="field">
              <span>Repeat the new password</span>
              <input
                type="password"
                autoComplete="new-password"
                {...form.register('confirmPassword')}
              />
            </label>

            {(fieldError || error) && (
              <p className="error" role="alert">
                {fieldError ?? error}
              </p>
            )}
            {done && (
              <p className="hint" role="status">
                Password changed. Use the new password at your next sign-in.
              </p>
            )}

            <button
              type="submit"
              className="button primary"
              disabled={busy || !values.currentPassword || !values.newPassword || !values.confirmPassword}
            >
              {busy ? 'Saving…' : 'Change password'}
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
