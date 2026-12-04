import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, Sparkles } from 'lucide-react';
import BrandMark from '../components/BrandMark';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { AuthApi } from '../lib/api';

function GoogleAuth({ onCredential }) {
  const ref = useRef(null);
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

  useEffect(() => {
    if (!clientId) return undefined;
    const init = () => {
      if (!window.google?.accounts?.id || !ref.current) return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: (response) => onCredential(response.credential),
      });
      window.google.accounts.id.renderButton(ref.current, {
        theme: 'outline',
        size: 'large',
        width: 380,
        text: 'continue_with',
        shape: 'pill',
      });
    };
    const existing = document.getElementById('google-gsi');
    if (existing) {
      init();
      return undefined;
    }
    const script = document.createElement('script');
    script.id = 'google-gsi';
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = init;
    document.body.appendChild(script);
    return undefined;
  }, [clientId, onCredential]);

  if (!clientId) {
    return (
      <button type="button" className="google-btn" disabled title="Set VITE_GOOGLE_CLIENT_ID to enable">
        <span style={{ fontWeight: 800, color: '#1D4ED8' }}>G</span> Continue with Google
        <span className="tiny muted">(not configured)</span>
      </button>
    );
  }
  return <div ref={ref} style={{ display: 'flex', justifyContent: 'center' }} />;
}

const COPY = {
  login: {
    eyebrow: 'Welcome back',
    title: 'Sign in to tobzshop',
    lede: 'Faster checkout, order tracking and your wishlist — exactly where you left it.',
    cta: 'Sign in',
    footer: (
      <>
        New to tobzshop? <Link to="/signup" style={{ color: 'var(--teal-700)', fontWeight: 700 }}>Create an account</Link>
      </>
    ),
  },
  signup: {
    eyebrow: 'Join tobzshop',
    title: 'Create your account',
    lede: 'Save favourites, track deliveries and unlock member-only drops.',
    cta: 'Create account',
    footer: (
      <>
        Already have an account? <Link to="/login" style={{ color: 'var(--teal-700)', fontWeight: 700 }}>Sign in</Link>
      </>
    ),
  },
  forgot: {
    eyebrow: 'Reset password',
    title: 'Forgot your password?',
    lede: 'Enter your email and we will send a secure, expiring reset link.',
    cta: 'Send reset link',
    footer: <Link to="/login" style={{ color: 'var(--teal-700)', fontWeight: 700 }}>Back to sign in</Link>,
  },
  reset: {
    eyebrow: 'New password',
    title: 'Choose a new password',
    lede: 'Use at least 8 characters with uppercase, lowercase and a number.',
    cta: 'Update password',
    footer: <Link to="/login" style={{ color: 'var(--teal-700)', fontWeight: 700 }}>Back to sign in</Link>,
  },
  verify: {
    eyebrow: 'Email verification',
    title: 'Verifying your email',
    lede: 'One moment while we confirm your address.',
    cta: '',
    footer: <Link to="/login" style={{ color: 'var(--teal-700)', fontWeight: 700 }}>Back to sign in</Link>,
  },
};

export default function AuthPage({ mode = 'login' }) {
  const copy = COPY[mode] ?? COPY.login;
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { login, register, loginWithGoogle } = useAuth();
  const { toast } = useToast();
  const [form, setForm] = useState({
    email: '',
    password: '',
    confirm: '',
    firstName: '',
    lastName: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [devToken, setDevToken] = useState(null);
  const [verifyState, setVerifyState] = useState(mode === 'verify' ? 'verifying' : 'idle');

  const next = params.get('next') || '/';
  const token = params.get('token') ?? '';

  useEffect(() => {
    if (mode !== 'verify') return;
    if (!token) {
      setVerifyState('error');
      return;
    }
    AuthApi.verifyEmail(token)
      .then(() => setVerifyState('success'))
      .catch((err) => {
        setVerifyState('error');
        setError(err.message);
      });
  }, [mode, token]);

  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  const validPassword = (value) =>
    value.length >= 8 && /[a-z]/.test(value) && /[A-Z]/.test(value) && /\d/.test(value);

  const submit = async (event) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'login') {
        await login(form.email.trim(), form.password);
        toast({ title: 'Signed in', status: 'success' });
        navigate(next, { replace: true });
      } else if (mode === 'signup') {
        if (!validPassword(form.password)) {
          throw new Error('Password must be 8+ characters with upper, lower and a number.');
        }
        await register({
          email: form.email.trim(),
          password: form.password,
          firstName: form.firstName || undefined,
          lastName: form.lastName || undefined,
        });
        toast({ title: 'Account created', description: 'Welcome to tobzshop.', status: 'success' });
        navigate(next, { replace: true });
      } else if (mode === 'forgot') {
        const result = await AuthApi.forgotPassword(form.email.trim());
        setDevToken(result?.devToken ?? null);
        toast({
          title: 'Check your inbox',
          description: 'If an account exists, a reset link is on its way.',
          status: 'success',
        });
      } else if (mode === 'reset') {
        if (!validPassword(form.password)) {
          throw new Error('Password must be 8+ characters with upper, lower and a number.');
        }
        if (form.password !== form.confirm) throw new Error('Passwords do not match.');
        await AuthApi.resetPassword(token, form.password);
        toast({ title: 'Password updated', description: 'Sign in with your new password.', status: 'success' });
        navigate('/login', { replace: true });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const onGoogle = useCallback(
    async (credential) => {
      try {
        await loginWithGoogle(credential);
        toast({ title: 'Signed in with Google', status: 'success' });
        navigate(next, { replace: true });
      } catch (err) {
        toast({ title: 'Google sign-in failed', description: err.message, status: 'error' });
      }
    },
    [loginWithGoogle, navigate, next, toast],
  );

  return (
    <div className="auth-page">
      <div className="auth-panel">
        <div className="auth-card">
          <BrandMark />
          <span className="eyebrow" style={{ display: 'block', marginTop: 22 }}>{copy.eyebrow}</span>
          <h1>{copy.title}</h1>
          <p className="lede">{copy.lede}</p>

          {mode === 'verify' ? (
            <div style={{ marginTop: 10 }}>
              {verifyState === 'verifying' ? (
                <p className="muted">Verifying…</p>
              ) : verifyState === 'success' ? (
                <div className="pill" style={{ background: 'var(--green-050)', color: 'var(--green)', borderColor: 'rgba(21,128,61,.2)' }}>
                  <CheckCircle2 size={16} /> Your email is verified.
                </div>
              ) : (
                <div className="pill" style={{ background: 'var(--rose-050)', color: 'var(--rose)', borderColor: 'rgba(190,18,60,.2)' }}>
                  {error ?? 'This verification link is invalid or expired.'}
                </div>
              )}
              <div className="stack gap-10" style={{ marginTop: 18 }}>
                <Link to="/login" className="btn btn-primary btn-block">Continue to sign in</Link>
                <Link to="/account" className="btn btn-secondary btn-block">Go to my account</Link>
              </div>
            </div>
          ) : (
            <>
              {mode === 'login' || mode === 'signup' ? (
                <>
                  <GoogleAuth onCredential={onGoogle} />
                  <div className="auth-divider">or continue with email</div>
                </>
              ) : null}

              <form onSubmit={submit}>
                <div className="form-grid">
                  {mode === 'signup' ? (
                    <div className="form-grid form-grid-2">
                      <div className="field">
                        <label className="label" htmlFor="firstName">First name</label>
                        <input id="firstName" className="input" value={form.firstName} onChange={(event) => update('firstName', event.target.value)} autoComplete="given-name" />
                      </div>
                      <div className="field">
                        <label className="label" htmlFor="lastName">Last name</label>
                        <input id="lastName" className="input" value={form.lastName} onChange={(event) => update('lastName', event.target.value)} autoComplete="family-name" />
                      </div>
                    </div>
                  ) : null}

                  {mode !== 'reset' ? (
                    <div className="field">
                      <label className="label" htmlFor="email">Email</label>
                      <input
                        id="email"
                        className="input"
                        type="email"
                        autoComplete="email"
                        value={form.email}
                        onChange={(event) => update('email', event.target.value)}
                        required
                      />
                    </div>
                  ) : null}

                  {mode !== 'forgot' ? (
                    <div className="field">
                      <label className="label" htmlFor="password">
                        {mode === 'reset' ? 'New password' : 'Password'}
                      </label>
                      <input
                        id="password"
                        className="input"
                        type="password"
                        autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                        value={form.password}
                        onChange={(event) => update('password', event.target.value)}
                        required
                      />
                      {mode === 'signup' || mode === 'reset' ? (
                        <span className="helper">8+ characters with upper, lower and a number.</span>
                      ) : null}
                    </div>
                  ) : null}

                  {mode === 'reset' ? (
                    <div className="field">
                      <label className="label" htmlFor="confirm">Confirm password</label>
                      <input
                        id="confirm"
                        className="input"
                        type="password"
                        autoComplete="new-password"
                        value={form.confirm}
                        onChange={(event) => update('confirm', event.target.value)}
                        required
                      />
                    </div>
                  ) : null}
                </div>

                {mode === 'login' ? (
                  <div className="row between" style={{ marginTop: 12 }}>
                    <label className="check"><input type="checkbox" defaultChecked /> Remember me</label>
                    <Link to="/forgot-password" className="text-link" style={{ fontSize: 12 }}>Forgot password?</Link>
                  </div>
                ) : null}

                {error ? <p className="error-text" style={{ marginTop: 12 }}>{error}</p> : null}

                <button className="btn btn-primary btn-block btn-lg" type="submit" style={{ marginTop: 16 }} disabled={busy}>
                  {busy ? 'Please wait…' : copy.cta} {!busy ? <ArrowRight size={16} /> : null}
                </button>
              </form>

              {devToken ? (
                <div className="pill" style={{ marginTop: 14, width: '100%', flexWrap: 'wrap' }}>
                  <Sparkles size={14} />
                  <span>Dev reset link:</span>
                  <Link to={`/reset-password?token=${devToken}`} className="text-link">Open reset</Link>
                </div>
              ) : null}

              <p className="small muted center" style={{ marginTop: 18 }}>{copy.footer}</p>
            </>
          )}

          <p className="tiny muted" style={{ marginTop: 24 }}>
            <Link to="/" className="text-link"><ArrowLeft size={12} /> Back to store</Link>
          </p>
        </div>
      </div>

      <aside className="auth-aside">
        <div className="row between">
          <BrandMark light />
          <span className="auth-badge">Members save more</span>
        </div>
        <div>
          <p className="quote">
            “Fewer, better things — <span>chosen with intention.</span>”
          </p>
          <div className="auth-badges" style={{ marginTop: 24 }}>
            <span className="auth-badge">Free shipping over $75</span>
            <span className="auth-badge">30-day returns</span>
            <span className="auth-badge">2-year warranty</span>
          </div>
        </div>
        <div className="tiny" style={{ color: '#7d97ae' }}>
          Secure by design · JWT access + rotating refresh · GDPR ready
        </div>
      </aside>
    </div>
  );
}
