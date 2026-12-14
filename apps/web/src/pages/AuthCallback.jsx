import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Loader2 } from 'lucide-react';
import BrandMark from '../components/BrandMark';
import { useAuth } from '../context/AuthContext';

export default function AuthCallback() {
  const { refreshUser } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [state, setState] = useState('working');
  const [error, setError] = useState(params.get('error'));

  useEffect(() => {
    if (params.get('error')) {
      setState('error');
      setError(params.get('error'));
      return undefined;
    }
    let active = true;
    refreshUser()
      .then((user) => {
        if (!active) return;
        if (user) {
          const next = sessionStorage.getItem('tobz:auth-next') || '/';
          sessionStorage.removeItem('tobz:auth-next');
          navigate(next, { replace: true });
        } else {
          setState('error');
          setError('We could not establish a session. Please sign in again.');
        }
      })
      .catch((err) => {
        if (!active) return;
        setState('error');
        setError(err.message);
      });
    return () => {
      active = false;
    };
  }, [navigate, params, refreshUser]);

  return (
    <div className="auth-page">
      <div className="auth-panel">
        <div className="auth-card" style={{ textAlign: 'center' }}>
          <BrandMark />
          <div style={{ margin: '30px 0 8px' }}>
            {state === 'working' ? (
              <Loader2 size={36} color="var(--teal)" style={{ animation: 'spin 1s linear infinite' }} />
            ) : (
              <CheckCircle2 size={36} color="var(--teal-700)" />
            )}
          </div>
          <h1 style={{ fontSize: 28, marginTop: 8 }}>
            {state === 'working' ? 'Signing you in…' : 'Sign-in needs another try'}
          </h1>
          <p className="lede" style={{ marginTop: 8 }}>
            {state === 'working'
              ? 'Finishing Google sign-in and restoring your bag.'
              : error}
          </p>
          {state === 'error' ? (
            <div className="stack gap-10" style={{ marginTop: 18 }}>
              <Link to="/login" className="btn btn-primary btn-block">Back to sign in</Link>
              <Link to="/" className="btn btn-secondary btn-block">Continue browsing</Link>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
