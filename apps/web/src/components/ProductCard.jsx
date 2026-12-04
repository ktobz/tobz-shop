import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Eye, Heart, ShoppingBag, X } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { useLockBody } from '../hooks';
import { money, discountPercent } from '../lib/format';
import RatingStars from './RatingStars';
import QuantityStepper from './QuantityStepper';

function badgeClass(badge) {
  if (badge === 'SALE') return 'badge badge-sale';
  if (badge === 'Low stock') return 'badge badge-low';
  if (badge === 'Out of stock') return 'badge badge-out';
  if (badge === 'New') return 'badge badge-new';
  return 'badge badge-stock';
}

function QuickView({ product, onClose }) {
  useLockBody(true);
  const { addItem, busyVariant } = useCart();
  const [quantity, setQuantity] = useState(1);
  const variants = product.variants ?? [];
  const colors = useMemo(() => {
    const map = new Map();
    for (const variant of variants) {
      if (variant.color && !map.has(variant.color)) {
        map.set(variant.color, variant.colorHex);
      }
    }
    return [...map.entries()].map(([name, hex]) => ({ name, hex }));
  }, [variants]);
  const [color, setColor] = useState(
    variants.find((variant) => variant.inStock)?.color ?? variants[0]?.color ?? null,
  );
  const sizes = useMemo(
    () =>
      [...new Set(variants.filter((variant) => !color || variant.color === color).map((variant) => variant.size).filter(Boolean))],
    [variants, color],
  );
  const [size, setSize] = useState(null);
  const selected =
    variants.find(
      (variant) =>
        variant.color === color &&
        (size ? variant.size === size : true) &&
        variant.inStock,
    ) ??
    variants.find((variant) => variant.color === color) ??
    variants[0] ??
    null;

  const price = selected?.priceCents ?? product.priceCents;

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="modal"
        style={{ position: 'relative' }}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`Quick view — ${product.title}`}
      >
        <button className="icon-btn modal-close" onClick={onClose} aria-label="Close quick view">
          <X size={19} />
        </button>
        <div className="quickview">
          <div className="media">
            {product.images?.[0]?.url ? (
              <img src={product.images[0].url} alt={product.title} />
            ) : (
              <div style={{ height: '100%', display: 'grid', placeItems: 'center', color: 'var(--muted)' }}>
                {product.title}
              </div>
            )}
          </div>
          <div className="info">
            <span className="eyebrow">{product.brand ?? 'tobzshop'}</span>
            <h2 style={{ fontSize: 28, margin: '8px 0 8px' }}>{product.title}</h2>
            <div className="pdp-rating" style={{ marginBottom: 12 }}>
              <RatingStars rating={product.ratingAvg} count={product.ratingCount} showCount />
            </div>
            <div className="row gap-12" style={{ marginBottom: 16 }}>
              <span className="pdp-price" style={{ fontSize: 24 }}>{money(price, product.currency)}</span>
              {product.compareAtPriceCents ? (
                <span className="price-compare" style={{ fontSize: 15 }}>
                  {money(product.compareAtPriceCents, product.currency)}
                </span>
              ) : null}
            </div>

            {colors.length > 1 ? (
              <div className="variant-group">
                <div className="variant-label">
                  Colour <span>{color}</span>
                </div>
                <div className="color-row">
                  {colors.map((entry) => (
                    <button
                      key={entry.name}
                      type="button"
                      className={`color-btn ${color === entry.name ? 'active' : ''}`}
                      style={{ background: entry.hex ?? '#ddd' }}
                      onClick={() => {
                        setColor(entry.name);
                        setSize(null);
                      }}
                      aria-label={entry.name}
                      title={entry.name}
                    />
                  ))}
                </div>
              </div>
            ) : null}

            {sizes.length > 0 ? (
              <div className="variant-group">
                <div className="variant-label">Size</div>
                <div className="size-grid">
                  {sizes.map((entry) => (
                    <button
                      key={entry}
                      type="button"
                      className={`size-btn ${size === entry ? 'active' : ''}`}
                      onClick={() => setSize(entry)}
                    >
                      {entry}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="row gap-12" style={{ marginTop: 18 }}>
              <QuantityStepper value={quantity} onChange={setQuantity} max={Math.max(1, selected?.available ?? 1)} />
              <button
                className="btn btn-primary"
                style={{ flex: 1 }}
                disabled={!selected?.inStock || busyVariant === selected?.id}
                onClick={async () => {
                  const ok = await addItem(selected.id, quantity, { title: product.title });
                  if (ok) onClose();
                }}
              >
                <ShoppingBag size={15} /> Add to bag
              </button>
            </div>
            <Link to={`/product/${product.slug}`} className="text-link" style={{ marginTop: 16 }} onClick={onClose}>
              View full details →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ProductCard({ product }) {
  const { addItem, busyVariant } = useCart();
  const { has, toggle } = useWishlist();
  const [quickView, setQuickView] = useState(false);
  const images = product.images ?? [];
  const primary = images[0]?.url;
  const secondary = images[1]?.url ?? primary;
  const saved = has(product.id);
  const save = discountPercent(product.priceCents, product.compareAtPriceCents);
  const badges = (product.badges ?? []).filter((badge) => badge !== 'In stock' && badge !== 'Featured').slice(0, 2);

  return (
    <>
      <article className="product-card">
        <div className="product-media">
          {primary ? (
            <>
              <img className="primary" src={primary} alt={product.title} loading="lazy" />
              <img className="secondary" src={secondary} alt="" loading="lazy" aria-hidden="true" />
            </>
          ) : (
            <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: 'var(--muted)' }}>
              {product.title}
            </div>
          )}

          <div className="product-badges">
            {save > 0 ? <span className="badge badge-sale">−{save}%</span> : null}
            {badges.map((badge) => (
              <span key={badge} className={badgeClass(badge)}>
                {badge}
              </span>
            ))}
          </div>

          <button
            type="button"
            className={`wish-btn ${saved ? 'active' : ''}`}
            onClick={() => toggle(product.id)}
            aria-label={saved ? 'Remove from wishlist' : 'Save to wishlist'}
            aria-pressed={saved}
          >
            <Heart size={16} fill={saved ? 'currentColor' : 'none'} />
          </button>

          <div className="quick-actions">
            <button
              type="button"
              className="btn btn-primary"
              disabled={!product.inStock || busyVariant === product.defaultVariantId}
              onClick={() => addItem(product.defaultVariantId, 1, { title: product.title })}
            >
              <ShoppingBag size={14} /> {product.inStock ? 'Quick add' : 'Sold out'}
            </button>
            <button
              type="button"
              className="btn quick-view-btn"
              onClick={() => setQuickView(true)}
              aria-label="Quick view"
            >
              <Eye size={16} />
            </button>
          </div>
        </div>

        <div className="product-body">
          <span className="product-brand">{product.brand ?? 'tobzshop'}</span>
          <Link to={`/product/${product.slug}`} className="product-title">
            {product.title}
          </Link>
          <div className="product-meta">
            <span className="product-price">
              {money(product.priceCents, product.currency)}
              {product.compareAtPriceCents ? (
                <span className="price-compare">{money(product.compareAtPriceCents, product.currency)}</span>
              ) : null}
            </span>
            <span className="swatches" aria-hidden="true">
              {(product.colors ?? []).slice(0, 4).map((color) => (
                <span key={color.name} className="swatch" style={{ background: color.hex ?? '#ccc' }} />
              ))}
              {(product.colors ?? []).length > 4 ? (
                <span className="swatch-more">+{(product.colors ?? []).length - 4}</span>
              ) : null}
            </span>
          </div>
          <div className="rating-line">
            <RatingStars rating={product.ratingAvg} size={11} />
            <span>{Number(product.ratingAvg ?? 0).toFixed(1)}</span>
            <span className="muted">({product.ratingCount ?? 0})</span>
          </div>
        </div>
      </article>
      {quickView ? <QuickView product={product} onClose={() => setQuickView(false)} /> : null}
    </>
  );
}
