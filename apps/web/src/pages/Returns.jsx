import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, RotateCcw, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { OrdersApi } from '../lib/api';
import { money, statusLabel } from '../lib/format';

export default function Returns() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [form, setForm] = useState({ orderNumber: '', reason: '', amount: '' });
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (!user) {
      toast({ title: 'Sign in to start a return', status: 'warning' });
      return;
    }
    setBusy(true);
    try {
      const data = await OrdersApi.requestReturn(form.orderNumber.trim(), {
        reason: form.reason,
        amountCents: form.amount ? Math.round(Number(form.amount) * 100) : undefined,
      });
      setResult(data);
      toast({ title: 'Return requested', description: 'Our team will review it shortly.', status: 'success' });
    } catch (error) {
      toast({ title: 'Return not submitted', description: error.message, status: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container" style={{ padding: '46px 24px 90px', maxWidth: 900 }}>
      <span className="eyebrow">Returns & warranty</span>
      <h1 className="page-title" style={{ marginTop: 8 }}>30 days. No drama.</h1>
      <p className="section-sub" style={{ marginBottom: 26 }}>
        If it is not right, send it back. Start a return below and we will email a prepaid label for
        eligible orders.
      </p>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <form className="card" style={{ padding: 24 }} onSubmit={submit}>
          <h3 style={{ fontSize: 17, marginBottom: 14 }}>Start a return</h3>
          {!user ? (
            <div className="pill" style={{ marginBottom: 14, width: '100%', justifyContent: 'space-between' }}>
              <span>Sign in to access your orders.</span>
              <Link to="/login?next=/returns" className="text-link">Sign in</Link>
            </div>
          ) : null}
          <div className="form-grid">
            <div className="field">
              <label className="label" htmlFor="orderNumber">Order number</label>
              <input
                id="orderNumber"
                className="input"
                placeholder="TBZ-..."
                value={form.orderNumber}
                onChange={(event) => setForm((current) => ({ ...current, orderNumber: event.target.value }))}
                required
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="reason">Reason</label>
              <select
                id="reason"
                className="select"
                value={form.reason}
                onChange={(event) => setForm((current) => ({ ...current, reason: event.target.value }))}
                required
              >
                <option value="">Select a reason</option>
                <option>Changed my mind</option>
                <option>Size or fit issue</option>
                <option>Arrived damaged</option>
                <option>Not as described</option>
                <option>Faulty or defective</option>
              </select>
            </div>
            <div className="field">
              <label className="label" htmlFor="amount">Refund amount (optional)</label>
              <input
                id="amount"
                className="input"
                inputMode="decimal"
                placeholder="Full order by default"
                value={form.amount}
                onChange={(event) => setForm((current) => ({ ...current, amount: event.target.value }))}
              />
            </div>
          </div>
          <button className="btn btn-primary" type="submit" style={{ marginTop: 14 }} disabled={busy}>
            <RotateCcw size={15} /> {busy ? 'Submitting…' : 'Request return'}
          </button>
        </form>

        <div className="stack gap-16">
          <div className="card" style={{ padding: 22 }}>
            <ShieldCheck size={22} color="var(--teal-700)" />
            <h3 style={{ fontSize: 16, margin: '10px 0 6px' }}>What is covered</h3>
            <p className="small muted" style={{ margin: 0 }}>
              Unused items in original packaging within 30 days of delivery. Faulty items are covered
              by our 2-year warranty regardless of the return window.
            </p>
          </div>
          <div className="card" style={{ padding: 22 }}>
            <h3 style={{ fontSize: 16, marginBottom: 10 }}>How it works</h3>
            <ol className="small muted" style={{ paddingLeft: 18, margin: 0, lineHeight: 1.9 }}>
              <li>Submit the return request with your order number.</li>
              <li>We review and email a prepaid label for eligible orders.</li>
              <li>Drop the parcel off and we will refund once it is scanned.</li>
            </ol>
          </div>
          <div className="empty-state" style={{ padding: 22, textAlign: 'left' }}>
            <h3 style={{ fontSize: 17 }}>Need a human?</h3>
            <p className="small" style={{ marginBottom: 12 }}>
              Our support team replies within one business day.
            </p>
            <Link to="/contact" className="text-link">Contact support <ArrowRight size={13} /></Link>
          </div>
        </div>
      </div>

      {result ? (
        <div className="card" style={{ padding: 24, marginTop: 22 }}>
          <h3 style={{ fontSize: 17 }}>Return received</h3>
          <p className="small muted">
            Order {result.orderNumber ?? form.orderNumber} is marked{' '}
            <b>{statusLabel(result.status ?? 'returned')}</b>.
          </p>
          {result.refund ? (
            <div className="pill" style={{ marginTop: 10 }}>
              Refund {money(result.refund.amountCents, 'USD')} · {statusLabel(result.refund.status)}
              {result.refund.status === 'pending' ? ' — awaiting approval' : ''}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
