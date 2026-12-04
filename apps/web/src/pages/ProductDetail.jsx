import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  BadgeCheck,
  Check,
  Heart,
  PackageCheck,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Star,
  Truck,
  Zap,
} from 'lucide-react';
import ProductCard from '../components/ProductCard';
import RatingStars from '../components/RatingStars';
import QuantityStepper from '../components/QuantityStepper';
import { PageLoader } from '../components/Skeletons';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { CatalogApi, ReviewsApi, ShippingApi } from '../lib/api';
import { date, discountPercent, money } from '../lib/format';
import { demoProductDetail, demoProducts } from '../lib/demo';

export default function ProductDetail() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { addItem, busyVariant } = useCart();
  const { has, toggle } = useWishlist();
  const { toast } = useToast();

  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [imageIndex, setImageIndex] = useState(0);
  const [color, setColor] = useState(null);
  const [size, setSize] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [zip, setZip] = useState('');
  const [estimate, setEstimate] = useState(null);
  const [reviewData, setReviewData] = useState(null);
  const [form, setForm] = useState({ rating: 5, title: '', body: '', orderNumber: '' });

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setImageIndex(0);
    setEstimate(null);
    CatalogApi.get(slug)
      .then((data) => {
        if (active) setProduct(data);
      })
      .catch((err) => {
        if (!active) return;
        setProduct(demoProductDetail);
        setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  useEffect(() => {
    if (!product) return;
    const variants = product.variants ?? [];
    const initial = variants.find((variant) => variant.inStock) ?? variants[0];
    setColor(initial?.color ?? null);
    setSize(initial?.size ?? null);
    setQuantity(1);
    const isRealId = /^[0-9a-f-]{36}$/i.test(product.id);
    if (isRealId) {
      ReviewsApi.list(product.id, { limit: 12 })
        .then((data) => setReviewData(data))
        .catch(() => setReviewData(null));
    }
  }, [product]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [slug]);

  const variants = product?.variants ?? [];
  const colors = useMemo(() => {
    const map = new Map();
    for (const variant of variants) {
      if (variant.color && !map.has(variant.color)) map.set(variant.color, variant.colorHex);
    }
    return [...map.entries()].map(([name, hex]) => ({ name, hex }));
  }, [variants]);
  const sizes = useMemo(
    () => [
      ...new Set(
        variants
          .filter((variant) => !color || variant.color === color)
          .map((variant) => variant.size)
          .filter(Boolean),
      ),
    ],
    [variants, color],
  );
  const selected =
    variants.find(
      (variant) => variant.color === color && (size ? variant.size === size : true) && variant.isActive !== false,
    ) ??
    variants.find((variant) => variant.color === color) ??
    variants[0] ??
    null;
  const price = selected?.priceCents ?? product?.priceCents ?? 0;
  const compare = selected?.compareAtPriceCents ?? product?.compareAtPriceCents ?? null;
  const save = discountPercent(price, compare);
  const available = selected?.available ?? product?.available ?? 0;
  const images = product?.images?.length
    ? product.images
    : [{ url: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=72', alt: product?.title }];

  if (loading) return <PageLoader label="Loading product" />;
  if (!product) {
    return (
      <div className="container" style={{ padding: '80px 24px' }}>
        <div className="empty-state">
          <h3>We couldn’t find that product</h3>
          <p>It may have sold out or moved. Try the collection instead.</p>
          <Link to="/catalog" className="btn btn-primary">
            Browse the collection
          </Link>
        </div>
      </div>
    );
  }

  const saved = has(product.id);
  const reviews = reviewData?.items ?? product.reviews ?? [];
  const summary = reviewData?.summary ?? {
    total: product.ratingCount ?? reviews.length,
    average: product.ratingAvg ?? 0,
    breakdown: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
  };

  const add = async (openDrawer = true) => {
    if (!selected) return false;
    return addItem(selected.id, quantity, { title: product.title, openDrawer });
  };

  const buyNow = async () => {
    const ok = await add(false);
    if (ok) navigate('/checkout');
  };

  const estimateDelivery = async () => {
    if (!zip.trim()) return;
    try {
      const data = await ShippingApi.estimate(zip.trim(), 'US');
      setEstimate(data);
    } catch (err) {
      toast({ title: 'Could not estimate delivery', description: err.message, status: 'error' });
    }
  };

  const submitReview = async (event) => {
    event.preventDefault();
    if (!user) {
      toast({ title: 'Sign in to review', description: 'Only verified customers can leave a review.', status: 'warning' });
      return;
    }
    try {
      await ReviewsApi.create(product.id, {
        rating: Number(form.rating),
        title: form.title || undefined,
        body: form.body,
        orderNumber: form.orderNumber || undefined,
      });
      toast({
        title: 'Review submitted',
        description: 'Thanks — our team will verify it shortly.',
        status: 'success',
      });
      setForm({ rating: 5, title: '', body: '', orderNumber: '' });
    } catch (err) {
      toast({ title: 'Review not submitted', description: err.message, status: 'error' });
    }
  };

  return (
    <div>
      <div className="container">
        <nav className="crumbs" style={{ paddingTop: 22 }} aria-label="Breadcrumb">
          <Link to="/">Home</Link>
          <span>/</span>
          <Link to="/catalog">Shop</Link>
          {product.category ? (
            <>
              <span>/</span>
              <Link to={`/catalog?category=${product.category.slug}`}>{product.category.name}</Link>
            </>
          ) : null}
          <span>/</span>
          <span>{product.title}</span>
        </nav>
      </div>

      <div className="container pdp">
        <div className="pdp-gallery">
          <div className="pdp-main">
            <img src={images[imageIndex]?.url} alt={images[imageIndex]?.alt ?? product.title} />
          </div>
          {images.length > 1 ? (
            <div className="pdp-thumbs">
              {images.map((image, index) => (
                <button
                  key={`${image.url}-${index}`}
                  type="button"
                  className={`pdp-thumb ${index === imageIndex ? 'active' : ''}`}
                  onClick={() => setImageIndex(index)}
                  aria-label={`View image ${index + 1}`}
                >
                  <img src={image.url} alt="" />
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="pdp-info">
          <div className="row between" style={{ alignItems: 'flex-start', gap: 12 }}>
            <span className="eyebrow">{product.brand ?? 'tobzshop'}</span>
            <button
              type="button"
              className={`wish-btn ${saved ? 'active' : ''}`}
              style={{ position: 'static' }}
              onClick={() => toggle(product.id)}
              aria-label={saved ? 'Remove from wishlist' : 'Save to wishlist'}
            >
              <Heart size={17} fill={saved ? 'currentColor' : 'none'} />
            </button>
          </div>
          <h1 className="pdp-title">{product.title}</h1>
          <div className="pdp-rating">
            <RatingStars rating={summary.average ?? product.ratingAvg} showCount count={summary.total ?? product.ratingCount} />
            <span>·</span>
            <a href="#reviews" style={{ textDecoration: 'underline' }}>
              Read reviews
            </a>
          </div>

          <div className="pdp-price-row">
            <span className="pdp-price">{money(price, product.currency)}</span>
            {compare ? <span className="price-compare">{money(compare, product.currency)}</span> : null}
            {save > 0 ? <span className="pdp-save">Save {save}%</span> : null}
          </div>
          <p className="helper">Inclusive of taxes. Free shipping over $75.</p>

          <p className="pdp-desc">{product.description}</p>

          {colors.length > 1 ? (
            <div className="variant-group">
              <div className="variant-label">
                Colour <span>{color}</span>
              </div>
              <div className="color-row">
                {colors.map((entry) => {
                  const inStock = variants.some(
                    (variant) => variant.color === entry.name && variant.inStock,
                  );
                  return (
                    <button
                      key={entry.name}
                      type="button"
                      className={`color-btn ${color === entry.name ? 'active' : ''} ${inStock ? '' : 'unavailable'}`}
                      style={{ background: entry.hex ?? '#ddd' }}
                      onClick={() => {
                        setColor(entry.name);
                        const nextSizes = variants.filter(
                          (variant) => variant.color === entry.name && variant.inStock,
                        );
                        setSize(nextSizes[0]?.size ?? null);
                      }}
                      aria-label={entry.name}
                      title={entry.name}
                    />
                  );
                })}
              </div>
            </div>
          ) : null}

          {sizes.length > 0 ? (
            <div className="variant-group">
              <div className="variant-label">
                Size <span>{size ?? 'Select a size'}</span>
              </div>
              <div className="size-grid">
                {sizes.map((entry) => {
                  const variant = variants.find(
                    (row) => row.color === color && row.size === entry,
                  );
                  return (
                    <button
                      key={entry}
                      type="button"
                      className={`size-btn ${size === entry ? 'active' : ''}`}
                      onClick={() => setSize(entry)}
                      disabled={variant && !variant.inStock}
                      style={variant && !variant.inStock ? { opacity: 0.4 } : undefined}
                    >
                      {entry}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="stock-line">
            <span className={`stock-dot ${available === 0 ? 'out' : available <= 5 ? 'low' : ''}`} />
            {available === 0
              ? 'Out of stock — join the waitlist below'
              : available <= 5
                ? `Only ${available} left — selling fast`
                : 'In stock · ships within 24 hours'}
          </div>

          <div className="buy-row">
            <QuantityStepper
              value={quantity}
              onChange={setQuantity}
              max={Math.max(1, available)}
              disabled={available === 0}
            />
            <button
              className="btn btn-primary btn-lg"
              style={{ flex: 1 }}
              disabled={!selected?.inStock || busyVariant === selected?.id}
              onClick={() => add(true)}
            >
              <ShoppingBag size={17} /> Add to bag
            </button>
            <button
              className="btn btn-dark btn-lg"
              style={{ flex: 1 }}
              disabled={!selected?.inStock}
              onClick={buyNow}
            >
              <Zap size={17} /> Buy now
            </button>
          </div>

          <div className="zip">
            <Truck size={17} color="var(--teal-700)" />
            <input
              className="input"
              placeholder="Enter ZIP for delivery"
              value={zip}
              onChange={(event) => setZip(event.target.value)}
              aria-label="ZIP code"
            />
            <button type="button" className="btn btn-secondary btn-sm" onClick={estimateDelivery}>
              Estimate
            </button>
            {estimate ? (
              <span className="zip-result">
                Arrives {date(estimate.from)} – {date(estimate.to)}
              </span>
            ) : null}
          </div>

          <div className="pdp-trust">
            <span className="pdp-trust-item">
              <RotateCcw size={15} /> 30-day returns
            </span>
            <span className="pdp-trust-item">
              <ShieldCheck size={15} /> 2-year warranty
            </span>
            <span className="pdp-trust-item">
              <PackageCheck size={15} /> Carbon-neutral delivery
            </span>
          </div>

          <div className="card" style={{ marginTop: 22, padding: 16, background: 'var(--surface)' }}>
            <div className="row gap-10" style={{ alignItems: 'flex-start' }}>
              <BadgeCheck size={18} color="var(--teal-700)" style={{ marginTop: 2 }} />
              <div>
                <b style={{ fontFamily: 'var(--font-head)', fontSize: 13 }}>The tobzshop promise</b>
                <p className="small muted" style={{ margin: '3px 0 0' }}>
                  Tested by our team, covered by warranty and backed by real support. If something
                  is not right, we will make it right.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="pdp-mobile-bar">
        <div className="info">
          <b>{money(price, product.currency)}</b>
          <span>
            {available === 0
              ? 'Out of stock'
              : available <= 5
                ? `Only ${available} left`
                : 'In stock · ships in 24h'}
          </span>
        </div>
        <button
          className="btn btn-primary"
          disabled={!selected?.inStock || busyVariant === selected?.id}
          onClick={() => add(true)}
        >
          <ShoppingBag size={16} /> Add to bag
        </button>
      </div>

      <section className="reviews" id="reviews">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow">Reviews</span>
              <h2 className="section-title">What owners are saying.</h2>
            </div>
          </div>
          <div className="review-layout">
            <div>
              <div className="review-summary">
                <div className="row gap-10" style={{ alignItems: 'baseline' }}>
                  <span className="review-score">{Number(summary.average ?? 0).toFixed(1)}</span>
                  <span className="muted small">out of 5</span>
                </div>
                <RatingStars rating={summary.average} size={16} />
                <p className="small muted" style={{ margin: '8px 0 0' }}>
                  Based on {summary.total ?? 0} verified reviews
                </p>
                <div className="review-bars">
                  {[5, 4, 3, 2, 1].map((star) => {
                    const count = summary.breakdown?.[star] ?? 0;
                    const percent = summary.total ? (count / summary.total) * 100 : 0;
                    return (
                      <div className="review-bar" key={star}>
                        <span>{star}★</span>
                        <span className="track">
                          <span style={{ width: `${percent}%` }} />
                        </span>
                        <span>{count}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <form className="review-form" onSubmit={submitReview}>
                <h3 style={{ fontSize: 16, marginBottom: 10 }}>Write a review</h3>
                {!user ? (
                  <p className="small muted" style={{ marginTop: 0 }}>
                    <Link to="/login" style={{ color: 'var(--teal-700)', fontWeight: 700 }}>
                      Sign in
                    </Link>{' '}
                    to share your experience.
                  </p>
                ) : null}
                <div className="row gap-8" style={{ marginBottom: 10 }}>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setForm((current) => ({ ...current, rating: star }))}
                      aria-label={`${star} star${star > 1 ? 's' : ''}`}
                      style={{ border: 0, background: 'none', cursor: 'pointer', padding: 0 }}
                    >
                      <Star
                        size={22}
                        color="#f59e0b"
                        fill={star <= form.rating ? '#f59e0b' : 'none'}
                      />
                    </button>
                  ))}
                </div>
                <div className="form-grid gap-10">
                  <input
                    className="input"
                    placeholder="Review title (optional)"
                    value={form.title}
                    onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                    maxLength={160}
                  />
                  <input
                    className="input"
                    placeholder="Order number for verified badge (optional)"
                    value={form.orderNumber}
                    onChange={(event) => setForm((current) => ({ ...current, orderNumber: event.target.value }))}
                  />
                  <textarea
                    className="textarea"
                    placeholder="What did you love? What could be better?"
                    value={form.body}
                    onChange={(event) => setForm((current) => ({ ...current, body: event.target.value }))}
                    minLength={10}
                    required
                  />
                </div>
                <button className="btn btn-primary btn-sm" type="submit" style={{ marginTop: 10 }} disabled={!user}>
                  Submit review
                </button>
              </form>
            </div>

            <div>
              {reviews.length ? (
                reviews.map((review) => (
                  <article className="review-card" key={review.id}>
                    <div className="review-head">
                      <span className="review-author">{review.author ?? 'tobzshop customer'}</span>
                      {review.isVerified ? (
                        <span className="badge badge-stock">
                          <Check size={10} /> Verified buyer
                        </span>
                      ) : null}
                      <span className="review-date">{date(review.createdAt)}</span>
                    </div>
                    <RatingStars rating={review.rating} size={13} />
                    {review.title ? (
                      <b style={{ display: 'block', fontFamily: 'var(--font-head)', fontSize: 14, marginTop: 6 }}>
                        {review.title}
                      </b>
                    ) : null}
                    <p className="review-body">{review.body}</p>
                    {review.images?.length ? (
                      <div className="row gap-8" style={{ marginTop: 10 }}>
                        {review.images.map((image) => (
                          <img
                            key={image}
                            src={image}
                            alt=""
                            style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 8 }}
                          />
                        ))}
                      </div>
                    ) : null}
                  </article>
                ))
              ) : (
                <div className="empty-state">
                  <h3>No reviews yet</h3>
                  <p>Be the first to share your experience with this product.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow">You may also like</span>
              <h2 className="section-title">Complete the everyday.</h2>
            </div>
            <Link to="/catalog" className="text-link">
              Browse all →
            </Link>
          </div>
          <div className="grid-products">
            {(product.related?.length ? product.related : demoProducts.slice(0, 4)).map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </div>
      </section>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'Product',
            name: product.title,
            image: images.map((image) => image.url),
            description: product.description,
            brand: { '@type': 'Brand', name: product.brand ?? 'tobzshop' },
            aggregateRating: {
              '@type': 'AggregateRating',
              ratingValue: Number(summary.average ?? 0).toFixed(1),
              reviewCount: summary.total ?? 0,
            },
            offers: {
              '@type': 'Offer',
              price: (price / 100).toFixed(2),
              priceCurrency: product.currency ?? 'USD',
              availability:
                available > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
            },
          }),
        }}
      />
    </div>
  );
}
