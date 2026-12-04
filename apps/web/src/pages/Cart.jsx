import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Minus, Plus, ShieldCheck, ShoppingBag, Trash2, Truck } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { ShippingApi } from '../lib/api';
import { money } from '../lib/format';

export default function Cart() {
  const { cart, loading, updateItem, removeItem, applyCoupon, removeCoupon } = useCart();
  const navigate = useNavigate();
  const [coupon, setCoupon] = useState('');
  const [country, setCountry] = useState('US');
  const [postalCode, setPostalCode] = useState('');
  const [options, setOptions] = useState([]);
  const [shippingId, setShippingId] = useState('standard');
  const [quoting, setQuoting] = useState(false);

  const merchandise = Math.max(0, (cart.subtotalCents ?? 0) - (cart.discountCents ?? 0));
  const selected = options.find((option) => option.id === shippingId) ?? options[0] ?? null;
  const shipping = selected?.amountCents ?? cart.shippingEstimateCents ?? 0;
  const total = merchandise + shipping;
  const progress = Math.min(
    100,
    ((cart.freeShippingThresholdCents - cart.remainingForFreeShippingCents) /
      Math.max(1, cart.freeShippingThresholdCents)) *
      100,
  );

  useEffect(() => {
    let active = true;
    setQuoting(true);
    ShippingApi.quote({ merchandiseCents: merchandise, country, postalCode })
      .then((data) => {
        if (active) {
          setOptions(data ?? []);
          setShippingId((current) =>
            data?.some((option) => option.id === current) ? current : data?.[0]?.id ?? 'standard',
          );
        }
      })
      .catch(() => active && setOptions([]))
      .finally(() => active && setQuoting(false));
    return () => {
      active = false;
    };
  }, [merchandise, country, postalCode]);

  const apply = async (event) => {
    event.preventDefault();
    if (!coupon.trim()) return;
    const ok = await applyCoupon(coupon.trim());
    if (ok) setCoupon('');
  };

  const lineCount = useMemo(
    () => (cart.items ?? []).reduce((sum, item) => sum + item.quantity, 0),
    [cart.items],
  );

  if (loading) {
    return (
      <div className="container" style={{ padding: '70px 24px' }}>
        <div className="skeleton" style={{ height: 44, width: 220, marginBottom: 20 }} />
        <div className="skeleton" style={{ height: 260, borderRadius: 18 }} />
      </div>
    );
  }

  if (!cart.items.length) {
    return (
      <div className="container" style={{ padding: '70px 24px' }}>
        <div className="empty-state">
          <div className="mini-cart-empty" style={{ padding: 0 }}>
            <div className="icon">
              <ShoppingBag size={26} />
            </div>
          </div>
          <h3>Your bag is empty</h3>
          <p>Start with the pieces everyone is talking about — or pick up where you left off.</p>
          <div className="row gap-12" style={{ justifyContent: 'center' }}>
            <Link to="/catalog" className="btn btn-primary">
              Shop the collection <ArrowRight size={15} />
            </Link>
            <Link to="/wishlist" className="btn btn-secondary">
              View wishlist
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="cart-page">
      <div className="container">
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link to="/">Home</Link>
          <span>/</span>
          <span>Bag</span>
        </nav>
        <div className="row between" style={{ margin: '16px 0 24px', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h1 style={{ fontSize: 'clamp(28px, 3.5vw, 40px)', fontWeight: 800 }}>Your bag</h1>
            <p className="muted small" style={{ marginTop: 4 }}>
              {lineCount} item{lineCount === 1 ? '' : 's'} · reserved for you for 30 minutes
            </p>
          </div>
          <Link to="/catalog" className="text-link">
            Continue shopping <ArrowRight size={14} />
          </Link>
        </div>

        <div className="cart-layout">
          <div>
            <div className="free-ship" style={{ marginBottom: 18 }}>
              <div className="free-ship-label">
                <span>
                  {cart.freeShippingQualified
                    ? 'Free shipping unlocked'
                    : `Add ${money(cart.remainingForFreeShippingCents, cart.currency)} for free shipping`}
                </span>
                <span>{Math.round(progress)}%</span>
              </div>
              <div className="free-ship-bar">
                <span style={{ width: `${progress}%` }} />
              </div>
            </div>

            <div className="cart-items">
              <div className="cart-items-head">
                <strong style={{ fontFamily: 'var(--font-head)', fontSize: 14 }}>Items</strong>
                <span className="muted small">Price</span>
              </div>
              {cart.items.map((item) => (
                <div className="cart-line" key={item.id}>
                  <Link to={`/product/${item.productSlug}`}>
                    {item.image ? (
                      <img src={item.image} alt={item.productTitle} />
                    ) : (
                      <div className="search-thumb" style={{ width: 92, height: 112 }} />
                    )}
                  </Link>
                  <div>
                    <Link to={`/product/${item.productSlug}`} className="name">
                      {item.productTitle}
                    </Link>
                    <div className="meta">
                      {item.title}
                      {item.color ? ` · ${item.color}` : ''}
                      {item.size ? ` · ${item.size}` : ''}
                    </div>
                    <div className="meta">SKU {item.sku}</div>
                    <div className="row gap-12" style={{ marginTop: 10, flexWrap: 'wrap' }}>
                      <div className="qty" style={{ height: 38 }}>
                        <button
                          type="button"
                          onClick={() => updateItem(item.id, Math.max(0, item.quantity - 1))}
                          aria-label="Decrease quantity"
                        >
                          <Minus size={13} />
                        </button>
                        <span style={{ minWidth: 28, fontSize: 13 }}>{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateItem(item.id, Math.min(item.available, item.quantity + 1))}
                          aria-label="Increase quantity"
                        >
                          <Plus size={13} />
                        </button>
                      </div>
                      <button type="button" className="remove" onClick={() => removeItem(item.id)}>
                        <Trash2 size={12} /> Remove
                      </button>
                    </div>
                    {item.lowStock ? (
                      <div className="tiny" style={{ color: 'var(--amber)', marginTop: 6 }}>
                        Only {item.available} left in stock
                      </div>
                    ) : null}
                  </div>
                  <div className="line-right" style={{ textAlign: 'right' }}>
                    <div className="price">{money(item.lineTotalCents, cart.currency)}</div>
                    <div className="tiny muted">{money(item.unitPriceCents, cart.currency)} each</div>
                  </div>
                </div>
              ))}
            </div>

            <div className="row gap-16 wrap" style={{ marginTop: 18, color: 'var(--muted)' }}>
              <span className="row gap-8 small">
                <Truck size={15} /> Free shipping over $75
              </span>
              <span className="row gap-8 small">
                <ShieldCheck size={15} /> Secure checkout
              </span>
              <span className="row gap-8 small">30-day returns</span>
            </div>
          </div>

          <aside className="cart-summary">
            <h3 style={{ fontSize: 18, marginBottom: 12 }}>Order summary</h3>

            <form className="coupon-box" onSubmit={apply}>
              <input
                className="input"
                placeholder="Promo code"
                value={coupon}
                onChange={(event) => setCoupon(event.target.value)}
                aria-label="Promo code"
              />
              <button className="btn btn-secondary btn-sm" type="submit">
                Apply
              </button>
            </form>

            {cart.coupon && !cart.coupon.invalid ? (
              <div className="coupon-applied">
                <span>
                  {cart.coupon.code} · −{money(cart.discountCents, cart.currency)}
                </span>
                <button
                  type="button"
                  className="remove"
                  style={{ color: 'inherit' }}
                  onClick={removeCoupon}
                >
                  Remove
                </button>
              </div>
            ) : cart.coupon?.invalid ? (
              <div className="coupon-applied" style={{ background: 'var(--amber-050)', borderColor: 'rgba(180,83,9,.3)', color: 'var(--amber)' }}>
                <span>{cart.coupon.code} is not valid for this bag</span>
                <button type="button" className="remove" style={{ color: 'inherit' }} onClick={removeCoupon}>
                  Remove
                </button>
              </div>
            ) : (
              <p className="tiny muted" style={{ margin: '8px 0 0' }}>
                Try <b>WELCOME10</b> for 10% off your first order.
              </p>
            )}

            <div className="ship-calc">
              <div className="row between" style={{ marginBottom: 8 }}>
                <b style={{ fontFamily: 'var(--font-head)', fontSize: 12.5 }}>Estimate shipping</b>
                {quoting ? <span className="tiny muted">Updating…</span> : null}
              </div>
              <div className="row gap-8">
                <select
                  className="select"
                  value={country}
                  onChange={(event) => setCountry(event.target.value)}
                  aria-label="Country"
                >
                  <option value="US">United States</option>
                  <option value="GB">United Kingdom</option>
                  <option value="CA">Canada</option>
                  <option value="NG">Nigeria</option>
                  <option value="DE">Germany</option>
                  <option value="AU">Australia</option>
                </select>
                <input
                  className="input"
                  placeholder="Postal code"
                  value={postalCode}
                  onChange={(event) => setPostalCode(event.target.value)}
                  aria-label="Postal code"
                />
              </div>
              <div style={{ marginTop: 8 }}>
                {options.map((option) => (
                  <label className="ship-option" key={option.id}>
                    <input
                      type="radio"
                      name="shipping"
                      checked={shippingId === option.id}
                      onChange={() => setShippingId(option.id)}
                    />
                    <span>
                      {option.label}
                      <span className="block tiny muted">{option.description}</span>
                    </span>
                    <span className="amount">
                      {option.amountCents === 0 ? 'Free' : money(option.amountCents, cart.currency)}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <div className="summary-row">
              <span>Subtotal</span>
              <span className="value">{money(cart.subtotalCents, cart.currency)}</span>
            </div>
            {cart.discountCents > 0 ? (
              <div className="summary-row">
                <span>Discount</span>
                <span className="value" style={{ color: 'var(--teal-700)' }}>
                  −{money(cart.discountCents, cart.currency)}
                </span>
              </div>
            ) : null}
            <div className="summary-row">
              <span>Shipping</span>
              <span className="value">
                {selected ? (selected.amountCents === 0 ? 'Free' : money(selected.amountCents, cart.currency)) : 'Calculated at checkout'}
              </span>
            </div>
            <div className="summary-row">
              <span>Taxes</span>
              <span className="value">Calculated at checkout</span>
            </div>
            <div className="summary-row total">
              <span>Total</span>
              <span>{money(total, cart.currency)}</span>
            </div>

            <button className="btn btn-primary btn-block btn-lg" style={{ marginTop: 16 }} onClick={() => navigate('/checkout')}>
              Checkout securely <ArrowRight size={16} />
            </button>
            <p className="tiny muted center" style={{ marginTop: 10 }}>
              You will not be charged until the next step.
            </p>
          </aside>
        </div>
      </div>
    </div>
  );
}
