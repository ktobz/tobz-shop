import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, Check, Package, Truck } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { dateTime, money, statusLabel } from '../lib/format';

export default function CheckoutSuccess() {
  const location = useLocation();
  const { refresh } = useCart();
  const [order, setOrder] = useState(location.state?.order ?? null);
  const [reference, setReference] = useState(location.state?.payment?.providerRef ?? null);

  useEffect(() => {
    refresh();
    if (!order) {
      try {
        const stored = JSON.parse(sessionStorage.getItem('tobz:last-order') ?? 'null');
        if (stored) setOrder(stored);
      } catch {
        /* ignore */
      }
    }
    const params = new URLSearchParams(location.search);
    if (params.get('reference')) setReference(params.get('reference'));
  }, [location.search, order, refresh]);

  return (
    <div className="container" style={{ padding: '60px 24px 90px', maxWidth: 820 }}>
      <div
        style={{
          textAlign: 'center',
          padding: '44px 28px',
          borderRadius: 26,
          border: '1px solid var(--line)',
          background:
            'radial-gradient(600px 220px at 50% -10%, rgba(13,148,136,.16), transparent 70%), #fff',
        }}
      >
        <div
          style={{
            width: 64,
            height: 64,
            borderRadius: '50%',
            background: 'var(--teal)',
            color: '#fff',
            display: 'grid',
            placeItems: 'center',
            margin: '0 auto 18px',
            boxShadow: '0 18px 36px -18px rgba(13,148,136,.9)',
          }}
        >
          <Check size={30} />
        </div>
        <span className="eyebrow">Payment confirmed</span>
        <h1 style={{ fontSize: 'clamp(30px, 4vw, 44px)', margin: '10px 0 8px' }}>
          {order ? 'You’re all set.' : 'Payment received.'}
        </h1>
        <p className="muted" style={{ maxWidth: 480, margin: '0 auto' }}>
          {order
            ? `Thank you${order.email ? ` — a receipt is on its way to ${order.email}` : ''}. We are preparing order ${order.orderNumber} now.`
            : 'Your payment was processed. Keep your reference safe and check your inbox for the receipt.'}
        </p>

        {order ? (
          <div className="card" style={{ marginTop: 26, padding: 20, textAlign: 'left' }}>
            <div className="row between" style={{ flexWrap: 'wrap', gap: 12 }}>
              <div>
                <span className="tiny muted">Order number</span>
                <b style={{ display: 'block', fontFamily: 'var(--font-head)', fontSize: 18 }}>
                  {order.orderNumber}
                </b>
              </div>
              <div>
                <span className="tiny muted">Total</span>
                <b style={{ display: 'block', fontFamily: 'var(--font-head)', fontSize: 18 }}>
                  {money(order.totalCents, order.currency)}
                </b>
              </div>
              <span className={`badge badge-${order.status === 'paid' ? 'paid' : 'pending'}`}>
                {statusLabel(order.status)}
              </span>
            </div>
            {order.timeline ? (
              <div className="timeline" style={{ marginTop: 18 }}>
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
            ) : null}
          </div>
        ) : reference ? (
          <div className="pill" style={{ marginTop: 18 }}>
            Reference <b>{reference}</b>
          </div>
        ) : null}

        <div className="row gap-12 wrap" style={{ justifyContent: 'center', marginTop: 24 }}>
          <Link to={order ? `/track?order=${order.orderNumber}&email=${encodeURIComponent(order.email ?? '')}` : '/track'} className="btn btn-primary">
            <Truck size={15} /> Track order
          </Link>
          <Link to="/account?tab=orders" className="btn btn-secondary">
            <Package size={15} /> My orders
          </Link>
          <Link to="/catalog" className="btn btn-ghost">
            Continue shopping <ArrowRight size={14} />
          </Link>
        </div>
      </div>
    </div>
  );
}
