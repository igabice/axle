import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { ApiError, login } from '../../api';
import { useAuth } from '../../auth';
import BrandHeader from '../../components/BrandHeader';

const SEEDED = [
  { email: 'supervisor@ronsco.local', password: 'supervisor123', note: 'supervisor — may review' },
  { email: 'manager@ronsco.local', password: 'quality123', note: 'quality manager — may approve' },
  { email: 'auditor@customer.example', password: 'auditor123', note: 'customer auditor — read only' },
  { email: 'admin@ronsco.local', password: 'admin123', note: 'administrator — manages users and roles' },
];

interface SignInForm {
  email: string;
  password: string;
}

export default function Login() {
  const { setUser } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const { register, handleSubmit, setValue } = useForm<SignInForm>({
    defaultValues: { email: 'manager@ronsco.local', password: '' },
  });

  const submit = handleSubmit(async (values) => {
    setBusy(true);
    setError(null);
    try {
      const user = await login(values.email.trim(), values.password);
      setUser(user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not reach the API.');
    } finally {
      setBusy(false);
    }
  });

  return (
    <div className="login-page">
      <div className="login-card">
        <div className="login-head">
          <BrandHeader title="Axle Manager" subtitle="Quality records · QAF 7.1" logoHeight={30} />
        </div>

        <form onSubmit={(event) => void submit(event)} className="login-form">
          <h1>Sign in</h1>
          <p className="hint">Office access. Floor operators use the inspection app with a badge and PIN.</p>

          <label className="field">
            <span>Email</span>
            <input
              type="email"
              {...register('email', { required: true })}
              autoComplete="username"
              required
            />
          </label>

          <label className="field">
            <span>Password</span>
            <input
              type="password"
              {...register('password', { required: true })}
              autoComplete="current-password"
              required
            />
          </label>

          {error && <p className="error" role="alert">{error}</p>}

          <button type="submit" className="button primary" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <div className="seed-hint">
          <div className="seed-hint-title">Development accounts</div>
          <ul>
            {SEEDED.map((account) => (
              <li key={account.email}>
                <button
                  type="button"
                  className="seed-account"
                  onClick={() => {
                    setValue('email', account.email);
                    setValue('password', account.password);
                  }}
                >
                  <span className="mono">{account.email}</span>
                  <span className="mono muted">/ {account.password}</span>
                  <span className="muted">{account.note}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <p className="login-foot">
          New to the app? <Link to="/about">About Axle Manager</Link>
        </p>
      </div>
    </div>
  );
}
