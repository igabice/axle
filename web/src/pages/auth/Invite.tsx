import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '../../api';
import { useAuth } from '../../auth';
import { formatDate } from '../../format';
import { useInvitation } from '../../hooks/useInvite';
import { passwordError } from '../../validation';

interface AcceptForm {
  password: string;
  confirm: string;
}

export default function Invite() {
  const { token = '' } = useParams();
  const navigate = useNavigate();
  const { setUser } = useAuth();
  const { preview, invalid, accept } = useInvitation(token);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const { register, handleSubmit } = useForm<AcceptForm>({
    defaultValues: { password: '', confirm: '' },
  });

  const submit = handleSubmit(async (values) => {
    const problem = passwordError(values.password, values.confirm);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      setUser(await accept(values.password));
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'The invitation could not be accepted.');
    } finally {
      setBusy(false);
    }
  });

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-head">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              QA
            </span>
            <div>
              <div className="brand-name">Axle Manager</div>
              <div className="brand-sub">Quality records · QAF 7.1</div>
            </div>
          </div>
        </div>

        {invalid && (
          <div className="login-form">
            <h1>This invitation is no longer valid</h1>
            <p className="hint">{invalid}</p>
            <p className="hint">
              Ask an administrator for a new link, or <Link to="/login">sign in</Link> if you
              already have an account.
            </p>
          </div>
        )}

        {!invalid && !preview && <p className="hint" style={{ padding: '20px 0' }}>Checking your invitation…</p>}

        {preview && (
          <form className="login-form" onSubmit={(event) => void submit(event)}>
            <div>
              <h1>Set a password</h1>
              <p className="hint" style={{ marginTop: 4 }}>
                {preview.name} · {preview.email}
              </p>
              <div className="role-tags" style={{ marginTop: 8 }}>
                {preview.roles.map((role) => (
                  <span key={role} className="pill role">
                    {role.replace(/_/g, ' ')}
                  </span>
                ))}
              </div>
            </div>

            <label className="field">
              <span>Password (at least 10 characters)</span>
              <input
                type="password"
                {...register('password')}
                autoFocus
                autoComplete="new-password"
              />
            </label>
            <label className="field">
              <span>Repeat password</span>
              <input
                type="password"
                {...register('confirm')}
                autoComplete="new-password"
              />
            </label>

            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}

            <button type="submit" className="button primary" disabled={busy}>
              {busy ? 'Creating your account…' : 'Create account and sign in'}
            </button>
            <p className="hint">This link expires {formatDate(preview.expiresAt)}.</p>
          </form>
        )}
      </div>
    </div>
  );
}
