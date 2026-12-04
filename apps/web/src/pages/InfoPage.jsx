import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Mail, MessageSquare, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { SupportApi } from '../lib/api';

const CONTENT = {
  contact: {
    eyebrow: 'We are here',
    title: 'Talk to a human.',
    lede: 'Order questions, product advice or something we got wrong — tell us and we will make it right.',
  },
  terms: {
    eyebrow: 'The fine print',
    title: 'Terms & privacy.',
    lede: 'Clear, plain-language terms that respect your data and your time.',
  },
  warranty: {
    eyebrow: 'Covered',
    title: 'Warranty & care.',
    lede: 'Built to last, backed for two years. Here is exactly what is covered.',
  },
};

export default function InfoPage({ kind = 'contact' }) {
  const copy = CONTENT[kind] ?? CONTENT.contact;
  const { user } = useAuth();
  const { toast } = useToast();
  const [form, setForm] = useState({
    name: '',
    email: user?.email ?? '',
    topic: 'order',
    orderNumber: '',
    message: '',
  });
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      await SupportApi.create({
        email: form.email,
        subject: `[${kind}] ${form.topic}${form.orderNumber ? ` · ${form.orderNumber}` : ''}`,
        topic: form.topic,
        message: form.message,
        orderNumber: form.orderNumber || undefined,
      });
      toast({ title: 'Message sent', description: 'Our team replies within one business day.', status: 'success' });
      setForm((current) => ({ ...current, message: '', orderNumber: '' }));
    } catch (error) {
      toast({ title: 'Could not send message', description: error.message, status: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container" style={{ padding: '48px 24px 90px', maxWidth: 980 }}>
      <span className="eyebrow">{copy.eyebrow}</span>
      <h1 className="page-title" style={{ marginTop: 8 }}>{copy.title}</h1>
      <p className="section-sub" style={{ marginBottom: 30 }}>{copy.lede}</p>

      {kind === 'contact' ? (
        <div className="grid-2" style={{ alignItems: 'start' }}>
          <form className="card" style={{ padding: 24 }} onSubmit={submit}>
            <h3 style={{ fontSize: 17, marginBottom: 14 }}>Send a message</h3>
            <div className="form-grid form-grid-2">
              <div className="field">
                <label className="label">Your name</label>
                <input className="input" value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} />
              </div>
              <div className="field">
                <label className="label">Email</label>
                <input className="input" type="email" value={form.email} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} required />
              </div>
            </div>
            <div className="form-grid form-grid-2">
              <div className="field">
                <label className="label">Topic</label>
                <select className="select" value={form.topic} onChange={(event) => setForm((current) => ({ ...current, topic: event.target.value }))}>
                  <option value="order">Order or delivery</option>
                  <option value="returns">Returns or refund</option>
                  <option value="product">Product advice</option>
                  <option value="warranty">Warranty claim</option>
                  <option value="other">Something else</option>
                </select>
              </div>
              <div className="field">
                <label className="label">Order number (optional)</label>
                <input className="input" value={form.orderNumber} onChange={(event) => setForm((current) => ({ ...current, orderNumber: event.target.value }))} placeholder="TBZ-..." />
              </div>
            </div>
            <div className="field" style={{ marginTop: 12 }}>
              <label className="label">How can we help?</label>
              <textarea className="textarea" value={form.message} onChange={(event) => setForm((current) => ({ ...current, message: event.target.value }))} minLength={10} required />
            </div>
            <button className="btn btn-primary" type="submit" style={{ marginTop: 14 }} disabled={busy}>
              <MessageSquare size={15} /> {busy ? 'Sending…' : 'Send message'}
            </button>
          </form>

          <div className="stack gap-16">
            <div className="card" style={{ padding: 22 }}>
              <Mail size={20} color="var(--teal-700)" />
              <h3 style={{ fontSize: 16, margin: '10px 0 4px' }}>Email</h3>
              <p className="small muted">support@tobzshop.test · replies within one business day.</p>
            </div>
            <div className="card" style={{ padding: 22 }}>
              <ShieldCheck size={20} color="var(--teal-700)" />
              <h3 style={{ fontSize: 16, margin: '10px 0 4px' }}>Order help</h3>
              <p className="small muted">Track any order with your number and email — no account required.</p>
              <Link to="/track" className="text-link">Track an order <ArrowRight size={13} /></Link>
            </div>
            <div className="card" style={{ padding: 22 }}>
              <h3 style={{ fontSize: 16, marginBottom: 6 }}>Hours</h3>
              <p className="small muted" style={{ margin: 0 }}>Monday–Friday 8am–8pm · Saturday 10am–4pm (GMT+1)</p>
            </div>
          </div>
        </div>
      ) : null}

      {kind === 'terms' ? (
        <div className="card" style={{ padding: 30 }}>
          {[
            ['Orders & payment', 'Orders are reserved for 30 minutes while payment completes. Prices are shown in USD and include applicable taxes where noted. Payments are processed by Stripe and Paystack; we never store card details.'],
            ['Shipping', 'Standard delivery is free over $75. Express options are shown at checkout with live estimates. Risk passes to you on delivery, but our warranty and returns policy still apply.'],
            ['Returns', 'Unused items in original packaging can be returned within 30 days of delivery. Faulty items are covered by the two-year warranty. High-value refunds may require a quick approval check.'],
            ['Privacy', 'We collect only what we need to fulfil orders, support you and improve the store. You can export or delete your data from your account at any time. Order records are anonymised on deletion for accounting integrity.'],
            ['Cookies', 'We use HttpOnly session cookies for authentication and cart persistence. Analytics is aggregated and never sold.'],
            ['Contact', 'Questions about these terms can be sent through the contact form or support@tobzshop.test.'],
          ].map(([title, body]) => (
            <section key={title} style={{ marginBottom: 20 }}>
              <h3 style={{ fontSize: 16, marginBottom: 6 }}>{title}</h3>
              <p className="small muted" style={{ margin: 0, lineHeight: 1.75 }}>{body}</p>
            </section>
          ))}
        </div>
      ) : null}

      {kind === 'warranty' ? (
        <div className="grid-2">
          <div className="card" style={{ padding: 26 }}>
            <h3 style={{ fontSize: 17, marginBottom: 8 }}>2-year warranty</h3>
            <p className="small muted" style={{ lineHeight: 1.75 }}>
              Every tobzshop product is covered against manufacturing defects for two years from
              delivery. If something fails under normal use, we repair, replace or refund it.
            </p>
            <h3 style={{ fontSize: 17, margin: '18px 0 8px' }}>Not covered</h3>
            <p className="small muted" style={{ lineHeight: 1.75 }}>
              Accidental damage, normal wear, modifications and misuse are not covered, but we will
              always try to find a fair solution.
            </p>
          </div>
          <div className="card" style={{ padding: 26 }}>
            <h3 style={{ fontSize: 17, marginBottom: 8 }}>How to claim</h3>
            <ol className="small muted" style={{ paddingLeft: 18, lineHeight: 1.9, margin: 0 }}>
              <li>Send your order number and a short description.</li>
              <li>We will ask for a photo or short video if helpful.</li>
              <li>Approved claims are repaired or replaced within 5 business days.</li>
            </ol>
            <Link to="/contact" className="btn btn-primary btn-sm" style={{ marginTop: 16 }}>
              Start a claim <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
