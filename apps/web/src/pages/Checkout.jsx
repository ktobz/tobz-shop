import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  CreditCard,
  Lock,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Truck,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { CheckoutApi, ShippingApi, UsersApi } from '../lib/api';
import { money } from '../lib/format';

function newKey() {
  try {
    return `checkout-${crypto.randomUUID()}`;
  } catch {
    return `checkout-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }
}

export default function Checkout() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { cart, loading, refresh } = useCart();
  const { toast } = useToast();

  const [form, setForm] = useState({
    email: user?.email ?? '',
    fullName: [user?.firstName, user?.lastName].filter(Boolean).join(' '),
    phone: '',
    line1: '',
    line2: '',
    city: '',
    state: '',
    postalCode: '',
    country: 'US',
    shippingMethod: 'standard',
    couponCode: cart?.coupon?.code ?? '',
    paymentProvider: 'stripe',
    notes: '',
  });
  const [quote, setQuote] = useState(null);
  const [quoting, setQuoting] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState(null);
  const [placed, setPlaced] = useState(null);
  const [paying, setPaying] = useState(false);
  const [prefilled, setPrefilled] = useState(false);

  const idempotencyKey = useMemo(() => {
    const existing = sessionStorage.getItem('tobz:checkout:key');
    if (existing) return existing;
    const key = newKey();
    sessionStorage.setItem('tobz:checkout:key', key);
    return key;
  }, []);

  useEffect(() => {
    if (!user || prefilled) return;
    UsersApi.addresses()
      .then((addresses) => {
        const address = addresses?.find((item) => item.isDefaultShipping) ?? addresses?.[0];
        if (address) {
          setForm((current) => ({
            ...current,
            fullName: current.fullName || address.fullName,
            phone: current.phone || address.phone || '',
            line1: address.line1,
            line2: address.line2 ?? '',
            city: address.city,
            state: address.state ?? '',
            postalCode: address.postalCode,
            country: address.country || 'US',
          }));
        }
      })
      .catch(() => undefined)
      .finally(() => setPrefilled(true));
  }, [user, prefilled]);

  useEffect(() => {
    if (!form.fullName || !form.line1 || !form.city || !form.postalCode || !form.country) {
      setQuote(null);
      return undefined;
    }
    const timer = setTimeout(() => {
      setQuoting(true);
      CheckoutApi.quote({
        shippingAddress: {
          fullName: form.fullName,
          phone: form.phone || undefined,
          line1: form.line1,
          line2: form.line2 || undefined,
          city: form.city,
          state: form.state || undefined,
          postalCode: form.postalCode,
          country: form.country,
        },
        shippingMethod: form.shippingMethod,
        couponCode: form.couponCode || undefined,
      })
        .then((data) => {
          setQuote(data);
          setForm((current) => {
            const valid = data.shippingOptions?.some((option) => option.id === current.shippingMethod);
            return valid ? current : { ...current, shippingMethod: data.shippingMethod };
          });
        })
        .catch(() => setQuote(null))
        .finally(() => setQuoting(false));
    }, 420);
    return () => clearTimeout(timer);
  }, [
    form.fullName,
    form.line1,
    form.line2,
    form.city,
    form.state,
    form.postalCode,
    form.country,
    form.phone,
    form.shippingMethod,
    form.couponCode,
  ]);

  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  const summary = quote ?? {
    items: cart.items,
    subtotalCents: cart.subtotalCents,
    discountCents: cart.discountCents,
    shippingCents: cart.shippingEstimateCents,
    taxCents: 0,
    totalCents: cart.totalCents,
    currency: cart.currency,
    shippingOptions: [
      { id: 'standard', label: 'Standard delivery', amountCents: cart.shippingEstimateCents, description: '4–7 days' },
    ],
    coupon: cart.coupon,
    shippingMethod: form.shippingMethod,
  };

  if (loading) {
    return (
      <div className="container" style={{ padding: '70px 24px' }}>
        <div className="skeleton" style={{ height: 300, borderRadius: 18 }} />
      </div>
    );
  }

  if (!placed && !cart.items.length) {
    return (
      <div className="container" style={{ padding: '70px 24px' }}>
        <div className="empty-state">
          <h3>Your bag is empty</h3>
          <p>Add something you love before heading to checkout.</p>
          <Link to="/catalog" className="btn btn-primary">
            Shop the collection <ArrowRight size={15} />
          </Link>
        </div>
      </div>
    );
  }

  const placeOrder = async (event) => {
    event.preventDefault();
    setError(null);
    if (!form.email) {
      setError('Enter your email so we can send the receipt and tracking.');
      return;
    }
    if (!form.fullName || !form.line1 || !form.city || !form.postalCode) {
      setError('Complete your delivery address to continue.');
      return;
    }
    setPlacing(true);
    try {
      const result = await CheckoutApi.place({
        email: form.email,
        shippingAddress: {
          fullName: form.fullName,
          phone: form.phone || undefined,
          line1: form.line1,
          line2: form.line2 || undefined,
          city: form.city,
          state: form.state || undefined,
          postalCode: form.postalCode,
          country: form.country,
        },
        shippingMethod: form.shippingMethod,
        couponCode: form.couponCode || undefined,
        paymentProvider: form.paymentProvider,
        idempotencyKey,
        notes: form.notes || undefined,
      });
      setPlaced(result);
      sessionStorage.setItem('tobz:last-order', JSON.stringify(result.order));
      if (result.payment?.status === 'succeeded') {
        sessionStorage.removeItem('tobz:checkout:key');
        navigate('/checkout/success', { state: { order: result.order, payment: result.payment } });
      } else {
        toast({
          title: 'Order reserved',
          description: 'Complete payment to confirm your order.',
          status: 'info',
        });
      }
    } catch (err) {
      setError(err.message);
      if (err.details?.shortages?.length) {
        toast({ title: 'Stock changed', description: 'Some items are no longer available in that quantity.', status: 'warning' });
        refresh();
      }
    } finally {
      setPlacing(false);
    }
  };

  const completePayment = async () => {
    if (!placed?.payment) return;
    setPaying(true);
    try {
      const payment = await CheckoutApi.mockConfirm(placed.payment.providerRef);
      sessionStorage.removeItem('tobz:checkout:key');
      sessionStorage.setItem('tobz:last-order', JSON.stringify(placed.order));
      navigate('/checkout/success', { state: { order: placed.order, payment } });
    } catch (err) {
      toast({ title: 'Payment failed', description: err.message, status: 'error' });
    } finally {
      setPaying(false);
    }
  };

  const retryIntent = async () => {
    if (!placed?.order) return;
    setPaying(true);
    try {
      const payment = await CheckoutApi.intent(placed.order.id, form.paymentProvider);
      setPlaced((current) => ({ ...current, payment, paymentError: null }));
    } catch (err) {
      toast({ title: 'Could not start payment', description: err.message, status: 'error' });
    } finally {
      setPaying(false);
    }
  };

  const paymentOptions = [
    { id: 'stripe', label: 'Card', copy: 'Visa, Mastercard, Amex via Stripe', icon: CreditCard },
    { id: 'paystack', label: 'Paystack', copy: 'Card, bank transfer and USSD', icon: Wallet },
  ];

  return (
    <div className="checkout-page">
      <div className="container">
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link to="/">Home</Link>
          <span>/</span>
          <Link to="/cart">Bag</Link>
          <span>/</span>
          <span>Checkout</span>
        </nav>

        <div className="row between" style={{ margin: '16px 0 24px', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h1 style={{ fontSize: 'clamp(28px, 3.5vw, 40px)', fontWeight: 800 }}>
              {placed ? 'Confirm your payment' : 'Secure checkout'}
            </h1>
            <p className="muted small" style={{ marginTop: 4 }}>
              {placed
                ? 'Your stock is reserved while you complete payment.'
                : 'Encrypted, idempotent and built to never double-charge.'}
            </p>
          </div>
          <span className="row gap-8 small muted">
            <Lock size={14} /> Secure checkout
          </span>
        </div>

        {!user && !placed ? (
          <div className="pill" style={{ marginBottom: 16, width: '100%', justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <span>Checking out as a guest. Track your order with your email.</span>
            <Link to="/login?next=/checkout" className="text-link">
              Sign in for faster checkout <ArrowRight size={13} />
            </Link>
          </div>
        ) : null}

        {placed ? (
          <div className="checkout-grid">
            <div>
              <div className="checkout-section">
                <h3>
                  <span className="step-num">✓</span> Order {placed.order.orderNumber} reserved
                </h3>
                <p className="small muted" style={{ marginTop: 0 }}>
                  We have reserved your items for 30 minutes. Complete payment to confirm.
                </p>
                <div className="summary-row">
                  <span>Total due</span>
                  <span className="value">{money(placed.order.totalCents, placed.order.currency)}</span>
                </div>
                <div className="summary-row">
                  <span>Provider</span>
                  <span className="value" style={{ textTransform: 'capitalize' }}>{form.paymentProvider}</span>
                </div>
                {placed.paymentError ? (
                  <div className="pill" style={{ marginTop: 12, background: 'var(--rose-050)', color: 'var(--rose)', borderColor: 'rgba(190,18,60,.2)', width: '100%' }}>
                    {placed.paymentError}
                  </div>
                ) : null}

                {placed.payment && placed.payment.status !== 'succeeded' ? (
                  <div style={{ marginTop: 18 }}>
                    <button className="btn btn-primary btn-block btn-lg" onClick={completePayment} disabled={paying}>
                      {paying ? 'Processing…' : `Pay ${money(placed.order.totalCents, placed.order.currency)} now`}
                      <ArrowRight size={16} />
                    </button>
                    <p className="tiny muted center" style={{ marginTop: 10 }}>
                      Local demo mode simulates a successful {form.paymentProvider} payment. In
                      production this launches the provider's secure flow.
                    </p>
                    {placed.payment.authorizationUrl ? (
                      <a
                        className="btn btn-secondary btn-block btn-sm"
                        style={{ marginTop: 8 }}
                        href={placed.payment.authorizationUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Open provider checkout
                      </a>
                    ) : null}
                  </div>
                ) : null}

                {!placed.payment ? (
                  <button className="btn btn-primary btn-block" style={{ marginTop: 14 }} onClick={retryIntent} disabled={paying}>
                    Retry payment setup
                  </button>
                ) : null}
              </div>
              <Link to="/account?tab=orders" className="text-link">
                View my orders <ArrowRight size={13} />
              </Link>
            </div>

            <OrderSummary summary={{ ...summary, items: placed.order.items, totalCents: placed.order.totalCents, currency: placed.order.currency, subtotalCents: placed.order.subtotalCents, discountCents: placed.order.discountCents, shippingCents: placed.order.shippingCents, taxCents: placed.order.taxCents, coupon: placed.order.coupon }} />
          </div>
        ) : (
          <form className="checkout-grid" onSubmit={placeOrder}>
            <div>
              <div className="checkout-section">
                <h3>
                  <span className="step-num">1</span> Contact
                </h3>
                <div className="form-grid">
                  <div className="field">
                    <label className="label" htmlFor="email">Email</label>
                    <input
                      id="email"
                      className="input"
                      type="email"
                      value={form.email}
                      onChange={(event) => update('email', event.target.value)}
                      placeholder="you@example.com"
                      required
                    />
                    <span className="helper">Receipt, tracking and delivery updates go here.</span>
                  </div>
                  <label className="check">
                    <input type="checkbox" defaultChecked /> Email me order and delivery updates
                  </label>
                </div>
              </div>

              <div className="checkout-section">
                <h3>
                  <span className="step-num">2</span> Delivery address
                </h3>
                <div className="form-grid">
                  <div className="form-grid form-grid-2">
                    <div className="field">
                      <label className="label" htmlFor="fullName">Full name</label>
                      <input id="fullName" className="input" value={form.fullName} onChange={(event) => update('fullName', event.target.value)} required />
                    </div>
                    <div className="field">
                      <label className="label" htmlFor="phone">Phone</label>
                      <input id="phone" className="input" value={form.phone} onChange={(event) => update('phone', event.target.value)} placeholder="Optional" />
                    </div>
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="line1">Address</label>
                    <input id="line1" className="input" value={form.line1} onChange={(event) => update('line1', event.target.value)} placeholder="Street address" required />
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="line2">Apartment, suite, etc.</label>
                    <input id="line2" className="input" value={form.line2} onChange={(event) => update('line2', event.target.value)} placeholder="Optional" />
                  </div>
                  <div className="form-grid form-grid-2">
                    <div className="field">
                      <label className="label" htmlFor="city">City</label>
                      <input id="city" className="input" value={form.city} onChange={(event) => update('city', event.target.value)} required />
                    </div>
                    <div className="field">
                      <label className="label" htmlFor="state">State / region</label>
                      <input id="state" className="input" value={form.state} onChange={(event) => update('state', event.target.value)} />
                    </div>
                  </div>
                  <div className="form-grid form-grid-2">
                    <div className="field">
                      <label className="label" htmlFor="postalCode">Postal code</label>
                      <input id="postalCode" className="input" value={form.postalCode} onChange={(event) => update('postalCode', event.target.value)} required />
                    </div>
                    <div className="field">
                      <label className="label" htmlFor="country">Country</label>
                      <select id="country" className="select" value={form.country} onChange={(event) => update('country', event.target.value)}>
                        <option value="US">United States</option>
                        <option value="GB">United Kingdom</option>
                        <option value="CA">Canada</option>
                        <option value="NG">Nigeria</option>
                        <option value="DE">Germany</option>
                        <option value="AU">Australia</option>
                      </select>
                    </div>
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="notes">Delivery notes</label>
                    <textarea id="notes" className="textarea" style={{ minHeight: 80 }} value={form.notes} onChange={(event) => update('notes', event.target.value)} placeholder="Gate code, safe place, etc. (optional)" />
                  </div>
                </div>
              </div>

              <div className="checkout-section">
                <h3>
                  <span className="step-num">3</span> Delivery method
                </h3>
                {quoting ? <p className="small muted">Calculating delivery options…</p> : null}
                <div className="stack gap-8">
                  {(summary.shippingOptions ?? []).map((option) => (
                    <label className={`payment-option ${form.shippingMethod === option.id ? 'active' : ''}`} key={option.id}>
                      <input
                        type="radio"
                        name="shippingMethod"
                        checked={form.shippingMethod === option.id}
                        onChange={() => update('shippingMethod', option.id)}
                      />
                      <span style={{ flex: 1 }}>
                        <b>{option.label}</b>
                        <span>{option.description}{option.etaDaysMin ? ` · ${option.etaDaysMin}–${option.etaDaysMax} days` : ''}</span>
                      </span>
                      <b>{option.amountCents === 0 ? 'Free' : money(option.amountCents, summary.currency)}</b>
                    </label>
                  ))}
                </div>
              </div>

              <div className="checkout-section">
                <h3>
                  <span className="step-num">4</span> Payment
                </h3>
                <div className="payment-options">
                  {paymentOptions.map((option) => (
                    <label className={`payment-option ${form.paymentProvider === option.id ? 'active' : ''}`} key={option.id}>
                      <input
                        type="radio"
                        name="paymentProvider"
                        checked={form.paymentProvider === option.id}
                        onChange={() => update('paymentProvider', option.id)}
                      />
                      <option.icon size={20} color="var(--teal-700)" />
                      <span style={{ flex: 1 }}>
                        <b>{option.label}</b>
                        <span>{option.copy}</span>
                      </span>
                      {form.paymentProvider === option.id ? <Check size={16} color="var(--teal-700)" /> : null}
                    </label>
                  ))}
                </div>
                <div className="row gap-12 wrap" style={{ marginTop: 14 }}>
                  <span className="pill"><ShieldCheck size={14} /> PCI compliant</span>
                  <span className="pill"><Smartphone size={14} /> 3-D Secure</span>
                  <span className="pill"><Truck size={14} /> Insured delivery</span>
                </div>
                <div className="field" style={{ marginTop: 16 }}>
                  <label className="label" htmlFor="couponCode">Promo code</label>
                  <input
                    id="couponCode"
                    className="input"
                    value={form.couponCode}
                    onChange={(event) => update('couponCode', event.target.value.toUpperCase())}
                    placeholder="WELCOME10"
                  />
                </div>
              </div>

              {error ? (
                <div className="pill" style={{ marginBottom: 12, width: '100%', background: 'var(--rose-050)', color: 'var(--rose)', borderColor: 'rgba(190,18,60,.2)' }}>
                  {error}
                </div>
              ) : null}

              <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={placing}>
                {placing ? 'Reserving your order…' : `Place order · ${money(summary.totalCents, summary.currency)}`}
                <ArrowRight size={16} />
              </button>
              <p className="tiny muted center" style={{ marginTop: 10 }}>
                By placing your order you agree to our terms and privacy policy. Idempotency key{' '}
                <code style={{ fontSize: 10 }}>{idempotencyKey.slice(-8)}</code> prevents double charges.
              </p>
            </div>

            <OrderSummary summary={summary} />
          </form>
        )}
      </div>
    </div>
  );
}

function OrderSummary({ summary }) {
  return (
    <aside className="checkout-summary">
      <h3 style={{ fontSize: 17, marginBottom: 12 }}>
        <ShoppingBag size={16} style={{ verticalAlign: '-2px', marginRight: 6 }} /> Order summary
      </h3>
      <div>
        {(summary.items ?? []).map((item) => (
          <div className="summary-item" key={item.id ?? `${item.variantId}-${item.title}`}>
            {item.image ? <img src={item.image} alt={item.title} /> : <div className="search-thumb" style={{ width: 52, height: 64 }} />}
            <div>
              <div className="name">{item.title ?? item.productTitle}</div>
              <div className="meta">
                {item.variantLabel ?? item.title}
                {item.quantity ? ` · ×${item.quantity}` : ''}
              </div>
            </div>
            <div className="price">
              {money(item.totalCents ?? item.lineTotalCents ?? item.unitPriceCents * item.quantity, summary.currency)}
            </div>
          </div>
        ))}
      </div>
      <hr className="divider" />
      <div className="summary-row">
        <span>Subtotal</span>
        <span className="value">{money(summary.subtotalCents, summary.currency)}</span>
      </div>
      {summary.discountCents > 0 ? (
        <div className="summary-row">
          <span>Discount {summary.coupon?.code ? `(${summary.coupon.code})` : ''}</span>
          <span className="value" style={{ color: 'var(--teal-700)' }}>−{money(summary.discountCents, summary.currency)}</span>
        </div>
      ) : null}
      <div className="summary-row">
        <span>Shipping</span>
        <span className="value">{summary.shippingCents === 0 ? 'Free' : money(summary.shippingCents, summary.currency)}</span>
      </div>
      <div className="summary-row">
        <span>Tax</span>
        <span className="value">{summary.taxCents ? money(summary.taxCents, summary.currency) : 'Calculated'}</span>
      </div>
      <div className="summary-row total">
        <span>Total</span>
        <span>{money(summary.totalCents, summary.currency)}</span>
      </div>
      <div className="row gap-8 small muted" style={{ marginTop: 14 }}>
        <ShieldCheck size={15} /> Covered by our 30-day return promise
      </div>
    </aside>
  );
}
