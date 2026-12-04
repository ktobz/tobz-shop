import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, Package, Search, Truck } from 'lucide-react';
import { OrdersApi } from '../lib/api';
import { dateTime, money, statusLabel } from '../lib/format';
import { useToast } from '../context/ToastContext';

export default function OrderTracking() {
  const [params] = useSearchParams();
  const { toast } = useToast();
  const [orderNumber, setOrderNumber] = useState(params.get('order') ?? '');
  const [email, setEmail] = useState(params.get('email') ?? '');
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const track = async (event) => {
    event.preventDefault();
    if (!orderNumber.trim()) return;
    setLoading(true);
    setError(null);
    setOrder(null);
    try {
      const data = await OrdersApi.track(orderNumber.trim(), email.trim() || undefined);
      setOrder(data);
    } catch (err) {
      setError(err.message);
      toast({ title: 'Order not found', description: err.message, status: 'error' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container" style={{ padding: '46px 24px 90px', maxWidth: 860 }}>
      <span className="eyebrow">Order tracking</span>
      <h1 className="page-title" style={{ marginTop: 8 }}>Where is my order?</h1>
      <p className="section-sub" style={{ marginBottom: 26 }}>
        Enter your order number and the email used at checkout. Guest orders work too.
      </p>

      <form className="card" style={{ padding: 22, marginBottom: 24 }} onSubmit={track}>
        <div className="form-grid form-grid-2">
          <div className="field">
            <label className="label" htmlFor="orderNumber">Order number</label>
            <input
              id="orderNumber"
              className="input"
              placeholder="TBZ-..."
              value={orderNumber}
              onChange={(event) => setOrderNumber(event.target.value)}
              required
            />
          </div>
          <div className="field">
            <label className="label" htmlFor="email">Email</label>
            <input
              id="email"
              className="input"
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
            <span className="helper">Required for guest orders.</span>
          </div>
        </div>
        <button className="btn btn-primary" type="submit" style={{ marginTop: 14 }} disabled={loading}>
          <Search size={15} /> {loading ? 'Looking up…' : 'Track order'}
        </button>
        {error ? <p className="error-text" style={{ marginTop: 10 }}>{error}</p> : null}
      </form>

      {order ? (
        <div className="card" style={{ padding: 24 }}>
          <div className="row between" style={{ flexWrap: 'wrap', gap: 12 }}>
            <div>
              <span className="tiny muted">Order</span>
              <b style={{ display: 'block', fontFamily: 'var(--font-head)', fontSize: 20 }}>
                {order.orderNumber}
              </b>
              <span className="small muted">Placed {dateTime(order.placedAt)}</span>
            </div>
            <div style={{ textAlign: 'right' }}>
              <span className={`badge badge-${['paid', 'processing', 'shipped', 'delivered'].includes(order.status) ? 'paid' : order.status}`}>
                {statusLabel(order.status)}
              </span>
              <b style={{ display: 'block', fontFamily: 'var(--font-head)', fontSize: 18, marginTop: 6 }}>
                {money(order.totalCents, order.currency)}
              </b>
            </div>
          </div>

          <div className="timeline" style={{ marginTop: 22 }}>
            {order.timeline.map((step) => (
              <div
                key={step.status}
                className={`timeline-step ${step.done ? 'done' : ''} ${step.current ? 'current' : ''}`}
              >
                <span className="timeline-dot">{step.done ? <Check size={12} /> : null}</span>
                <span>
                  <span className="timeline-label">{step.label}</span>
                  <span className="timeline-at">{step.at ? dateTime(step.at) : 'Pending'}</span>
                </span>
              </div>
            ))}
          </div>

          {order.tracking?.number ? (
            <div className="pill" style={{ marginTop: 8 }}>
              <Truck size={15} /> {order.tracking.carrier ?? 'Carrier'} · <b>{order.tracking.number}</b>
            </div>
          ) : null}

          <hr className="divider" />
          <h3 style={{ fontSize: 15, marginBottom: 10 }}>Items</h3>
          {order.items.map((item) => (
            <div className="summary-item" key={item.id}>
              {item.image ? <img src={item.image} alt={item.title} /> : null}
              <div>
                <div className="name">{item.title}</div>
                <div className="meta">{item.variantLabel} · Qty {item.quantity}</div>
              </div>
              <div className="price">{money(item.totalCents, order.currency)}</div>
            </div>
          ))}

          <div className="row gap-12 wrap" style={{ marginTop: 18 }}>
            <Link to="/account?tab=orders" className="btn btn-secondary btn-sm">
              <Package size={14} /> All orders
            </Link>
            <Link to="/returns" className="btn btn-ghost btn-sm">
              Start a return
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
