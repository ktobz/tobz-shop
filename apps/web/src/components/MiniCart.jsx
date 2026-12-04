import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useLockBody } from '../hooks';
import { money } from '../lib/format';

export default function MiniCart() {
  const { cart, drawerOpen, closeDrawer, updateItem, removeItem } = useCart();
  const navigate = useNavigate();
  useLockBody(drawerOpen);

  if (!drawerOpen) return null;

  const progress = Math.min(
    100,
    ((cart.freeShippingThresholdCents - cart.remainingForFreeShippingCents) /
      Math.max(1, cart.freeShippingThresholdCents)) *
      100,
  );

  const go = (path) => {
    closeDrawer();
    navigate(path);
  };

  return (
    <>
      <div className="drawer-backdrop" onClick={closeDrawer} aria-hidden="true" />
      <aside className="mini-cart" aria-label="Shopping bag">
        <div className="mini-cart-head">
          <h3>
            Your bag <span className="muted small">({cart.count})</span>
          </h3>
          <button className="icon-btn" onClick={closeDrawer} aria-label="Close bag">
            <X size={20} />
          </button>
        </div>

        {cart.items.length === 0 ? (
          <div className="mini-cart-empty">
            <div className="icon">
              <ShoppingBag size={26} />
            </div>
            <h3 style={{ fontSize: 20, marginBottom: 6 }}>Your bag is empty</h3>
            <p className="muted small" style={{ marginBottom: 18 }}>
              Good things are waiting. Start with the pieces everyone is talking about.
            </p>
            <button className="btn btn-primary" onClick={() => go('/catalog')}>
              Explore the collection <ArrowRight size={15} />
            </button>
          </div>
        ) : (
          <>
            <div className="mini-cart-items">
              {cart.items.map((item) => (
                <div className="mini-cart-item" key={item.id}>
                  {item.image ? (
                    <img src={item.image} alt={item.productTitle} />
                  ) : (
                    <div className="search-thumb" />
                  )}
                  <div>
                    <Link
                      to={`/product/${item.productSlug}`}
                      className="name"
                      onClick={closeDrawer}
                    >
                      {item.productTitle}
                    </Link>
                    <div className="meta">
                      {item.title}
                      {item.color ? ` · ${item.color}` : ''}
                      {item.size ? ` · ${item.size}` : ''}
                    </div>
                    <div className="row between" style={{ marginTop: 8 }}>
                      <div className="qty" style={{ height: 32 }}>
                        <button
                          type="button"
                          onClick={() => updateItem(item.id, Math.max(0, item.quantity - 1))}
                          aria-label="Decrease quantity"
                        >
                          <Minus size={12} />
                        </button>
                        <span style={{ minWidth: 24, fontSize: 12 }}>{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateItem(item.id, Math.min(item.available, item.quantity + 1))}
                          aria-label="Increase quantity"
                        >
                          <Plus size={12} />
                        </button>
                      </div>
                      <button
                        type="button"
                        className="remove"
                        onClick={() => removeItem(item.id)}
                        aria-label="Remove item"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div className="price" style={{ fontSize: 14 }}>
                      {money(item.lineTotalCents, cart.currency)}
                    </div>
                    {item.lowStock ? (
                      <div className="tiny" style={{ color: 'var(--amber)', marginTop: 4 }}>
                        {item.available} left
                      </div>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>

            <div className="mini-cart-foot">
              <div className="free-ship">
                <div className="free-ship-label">
                  <span>
                    {cart.freeShippingQualified
                      ? 'Free shipping unlocked'
                      : `${money(cart.remainingForFreeShippingCents, cart.currency)} to free shipping`}
                  </span>
                  <span>{Math.round(progress)}%</span>
                </div>
                <div className="free-ship-bar">
                  <span style={{ width: `${progress}%` }} />
                </div>
              </div>

              <div className="row between" style={{ marginBottom: 6 }}>
                <span className="small muted">Subtotal</span>
                <span className="price" style={{ fontSize: 18 }}>
                  {money(cart.subtotalCents, cart.currency)}
                </span>
              </div>
              {cart.discountCents > 0 ? (
                <div className="row between" style={{ marginBottom: 10 }}>
                  <span className="small" style={{ color: 'var(--teal-700)' }}>
                    Coupon {cart.coupon?.code}
                  </span>
                  <span className="small" style={{ color: 'var(--teal-700)' }}>
                    −{money(cart.discountCents, cart.currency)}
                  </span>
                </div>
              ) : null}
              <div className="stack gap-8" style={{ marginTop: 12 }}>
                <button className="btn btn-primary btn-block" onClick={() => go('/checkout')}>
                  Checkout <ArrowRight size={15} />
                </button>
                <button className="btn btn-secondary btn-block" onClick={() => go('/cart')}>
                  View bag
                </button>
              </div>
              <p className="tiny muted center" style={{ marginTop: 10 }}>
                Secure checkout · 30-day returns · Carbon-neutral delivery
              </p>
            </div>
          </>
        )}
      </aside>
    </>
  );
}
