import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import type { FormEvent } from 'react';

import { getErrorMessage } from '../api';
import { AuthFrame } from '../components/AuthFrame';
import { useAuth } from '../auth/AuthContext';

const demoEmail = 'reelwise-demo@example.com';

function destinationFromState(state: unknown): string {
  if (typeof state === 'object' && state !== null && 'from' in state) {
    const from = (state as { from?: unknown }).from;
    if (typeof from === 'string' && from.startsWith('/app')) return from;
  }
  return '/app';
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const reelwise = new URLSearchParams(location.search).get('demo') === 'reelwise';
  const fillDemo = reelwise && (import.meta.env.PROD || import.meta.env.MODE === 'reelwise');
  const [credentials, setCredentials] = useState<{ email: string; password: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!fillDemo) return;
    const controller = new AbortController();
    fetch('/api/reelwise-login', { method: 'POST', signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then((data) => {
        if (!data?.email || !data?.password) throw new Error();
        if (!controller.signal.aborted) setCredentials(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setCredentials({ email: demoEmail, password: '' });
          setError('Demo credentials unavailable. Enter the Reelwise password to continue.');
        }
      });
    return () => controller.abort();
  }, [fillDemo]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await login(String(fields.get('email')).trim(), String(fields.get('password')));
      navigate(destinationFromState(location.state), { replace: true });
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Unable to sign in'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthFrame
      eyebrow={reelwise ? 'Reelwise demo' : 'Welcome back'}
      title={reelwise ? 'Sign in to Reelwise.' : 'Return to your control room.'}
      subtitle={reelwise
        ? 'This is a shared demo account. Changes are visible to everyone.'
        : 'Sign in to manage rollouts, environments, and the next safe release.'}
    >
      {fillDemo && !credentials ? (
        <p role="status">Loading demo account…</p>
      ) : (
        <form key={location.search} className="auth-form" onSubmit={submit}>
          <div className="form-group">
            <label className="form-label" htmlFor="login-email">Email address</label>
            <input
              id="login-email"
              className="form-input"
              type="email"
              name="email"
              autoComplete={reelwise ? 'off' : 'username'}
              required
              placeholder="you@company.com"
              defaultValue={reelwise ? credentials?.email ?? demoEmail : ''}
            />
          </div>
          <div className="form-group">
            <div className="label-row"><label className="form-label" htmlFor="login-password">Password</label><span className="form-hint">8+ characters</span></div>
            <input
              id="login-password"
              className="form-input"
              type="password"
              name="password"
              autoComplete={reelwise ? 'off' : 'current-password'}
              required
              placeholder="Your password"
              defaultValue={fillDemo ? credentials?.password : ''}
            />
          </div>
          {error && <div className="form-error" role="alert">{error}</div>}
          <button type="submit" className="btn-primary auth-submit" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'} <span aria-hidden="true">→</span>
          </button>
        </form>
      )}
      <p className="auth-switch">Don’t have an account? <Link to="/register">Register</Link></p>
    </AuthFrame>
  );
}
