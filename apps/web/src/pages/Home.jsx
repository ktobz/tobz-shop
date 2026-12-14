import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  ChevronRight,
  CreditCard,
  Headphones,
  Leaf,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Star,
  Truck,
} from 'lucide-react';
import ProductCard from '../components/ProductCard';
import { ProductGridSkeleton } from '../components/Skeletons';
import { CatalogApi } from '../lib/api';
import { useCountdown } from '../hooks';
import { money, discountPercent } from '../lib/format';
import { demoCategories, demoProducts } from '../lib/demo';
import { useToast } from '../context/ToastContext';

const HERO_SLIDES = [
  {
    eyebrow: 'The new everyday',
    title: (
      <>
        Everyday
        <br />
        <span className="teal">extraordinary.</span>
      </>
    ),
    lede: 'Considered products, honest prices and checkout that simply works. Meet the pieces designed to make ordinary days feel a little more intentional.',
    primary: { label: 'Shop the edit', to: '/catalog?featured=true' },
    secondary: { label: 'Explore best sellers', to: '/catalog?sort=popular' },
    image: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=1600&q=72',
    chipTop: { icon: Star, title: '4.9 / 5', copy: 'from 2,400+ reviews' },
    chipBottom: { icon: BadgeCheck, title: '30-day returns', copy: 'no questions asked' },
  },
  {
    eyebrow: 'Sound, refined',
    title: (
      <>
        Silence the
        <br />
        <span className="cobalt">noise.</span>
      </>
    ),
    lede: 'Studio-tuned audio with adaptive noise cancellation and battery that outlasts your day. Built for focus, made for everywhere.',
    primary: { label: 'Shop audio', to: '/catalog?category=audio' },
    secondary: { label: 'See the deal', to: '/catalog?onSale=true' },
    image: 'https://images.unsplash.com/photo-1606220945770-b5b6c2c55bf1?auto=format&fit=crop&w=1600&q=72',
    chipTop: { icon: Headphones, title: '40h battery', copy: 'adaptive ANC' },
    chipBottom: { icon: Leaf, title: 'Carbon-neutral', copy: 'delivery on every order' },
  },
  {
    eyebrow: 'Workspace, upgraded',
    title: (
      <>
        Your best work
        <br />
        <span className="teal">starts here.</span>
      </>
    ),
    lede: 'Ergonomic essentials that quietly disappear into your routine. Furniture and tools designed for long, focused creative days.',
    primary: { label: 'Shop workspace', to: '/catalog?category=workspace' },
    secondary: { label: 'Browse all', to: '/catalog' },
    image: 'https://images.unsplash.com/photo-1580480055273-228ff5388ef8?auto=format&fit=crop&w=1600&q=72',
    chipTop: { icon: ShieldCheck, title: '12-year warranty', copy: 'on Arc seating' },
    chipBottom: { icon: Truck, title: 'Free delivery', copy: 'on orders over $75' },
  },
];

const CATEGORY_IMAGES = {
  audio: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=640&q=72',
  wearables: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=640&q=72',
  workspace: 'https://images.unsplash.com/photo-1567538096630-e0c55bd6374c?auto=format&fit=crop&w=640&q=72',
  home: 'https://images.unsplash.com/photo-1603006905003-be475563bc59?auto=format&fit=crop&w=640&q=72',
  accessories: 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=640&q=72',
};

function TrustBar() {
  const items = [
    { icon: Truck, title: 'Free shipping over $75', copy: 'Tracked, carbon-neutral delivery' },
    { icon: RotateCcw, title: '30-day easy returns', copy: 'Changed your mind? No problem.' },
    { icon: ShieldCheck, title: '2-year warranty', copy: 'Covered against the unexpected' },
    { icon: CreditCard, title: 'Secure checkout', copy: 'Stripe & Paystack protected' },
  ];
  return (
    <div className="container">
      <div className="trust-bar">
        {items.map((item) => (
          <div className="trust-item" key={item.title}>
            <span className="trust-icon">
              <item.icon size={19} />
            </span>
            <span>
              <b>{item.title}</b>
              <span>{item.copy}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Home() {
  const { toast } = useToast();
  const [slide, setSlide] = useState(0);
  const [categories, setCategories] = useState([]);
  const [featured, setFeatured] = useState([]);
  const [deals, setDeals] = useState([]);
  const [best, setBest] = useState([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');

  const endOfDay = useMemo(() => {
    const target = new Date();
    target.setHours(23, 59, 59, 999);
    return target.getTime();
  }, []);
  const countdown = useCountdown(endOfDay);

  useEffect(() => {
    const timer = setInterval(() => {
      setSlide((current) => (current + 1) % HERO_SLIDES.length);
    }, 6500);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      const [categoryResult, featuredResult, dealsResult, bestResult] = await Promise.allSettled([
        CatalogApi.categories(),
        CatalogApi.list({ featured: true, limit: 8, sort: 'featured' }),
        CatalogApi.list({ onSale: true, limit: 4, sort: 'popular' }),
        CatalogApi.list({ sort: 'popular', limit: 8 }),
      ]);
      if (!active) return;
      const categoriesValue = categoryResult.status === 'fulfilled' ? categoryResult.value : null;
      const featuredValue = featuredResult.status === 'fulfilled' ? featuredResult.value : null;
      const dealsValue = dealsResult.status === 'fulfilled' ? dealsResult.value : null;
      const bestValue = bestResult.status === 'fulfilled' ? bestResult.value : null;
      setCategories(Array.isArray(categoriesValue) && categoriesValue.length ? categoriesValue : demoCategories);
      setFeatured(featuredValue?.items?.length ? featuredValue.items : demoProducts.slice(0, 4));
      setDeals(dealsValue?.items?.length ? dealsValue.items : demoProducts.filter((item) => item.onSale).slice(0, 4));
      setBest(bestValue?.items?.length ? bestValue.items : demoProducts);
      setLoading(false);
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const hero = HERO_SLIDES[slide];

  const subscribe = (event) => {
    event.preventDefault();
    if (!email.trim()) return;
    toast({
      title: 'Welcome to the list',
      description: 'Your 10% code is on its way. Use WELCOME10 at checkout.',
      status: 'success',
    });
    setEmail('');
  };

  return (
    <div>
      <section className="hero hero-immersive">
        <div
          className="hero-stage"
          style={{
            backgroundImage: `linear-gradient(90deg, rgba(4, 24, 34, 0.92) 0%, rgba(4, 24, 34, 0.66) 42%, rgba(4, 24, 34, 0.18) 100%), url("${hero.image}")`,
          }}
        >
          <div className="container hero-inner">
            <div className="hero-copy">
              <span className="eyebrow">{hero.eyebrow}</span>
              <h1 className="hero-title">{hero.title}</h1>
              <p className="hero-lede">{hero.lede}</p>
              <div className="hero-cta">
                <Link to={hero.primary.to} className="btn btn-primary btn-lg">
                  {hero.primary.label} <ArrowRight size={16} />
                </Link>
                <Link to={hero.secondary.to} className="btn btn-secondary btn-lg">
                  {hero.secondary.label}
                </Link>
              </div>
              <div className="hero-meta">
                <div>
                  <b>2,400+</b>
                  <span>five-star reviews</span>
                </div>
                <div>
                  <b>75+</b>
                  <span>countries served</span>
                </div>
                <div>
                  <b>30 days</b>
                  <span>easy returns</span>
                </div>
              </div>
            </div>
            <div className="hero-side" aria-hidden="true">
              <div className="hero-floating">
                <span className="dot">
                  <hero.chipTop.icon size={16} />
                </span>
                <span>
                  <b>{hero.chipTop.title}</b>
                  <span>{hero.chipTop.copy}</span>
                </span>
              </div>
              <div className="hero-floating">
                <span className="dot">
                  <hero.chipBottom.icon size={16} />
                </span>
                <span>
                  <b>{hero.chipBottom.title}</b>
                  <span>{hero.chipBottom.copy}</span>
                </span>
              </div>
            </div>
          </div>
          <div className="container hero-dots-wrap">
            <div className="hero-dots" role="tablist" aria-label="Featured stories">
              {HERO_SLIDES.map((item, index) => (
                <button
                  key={item.eyebrow}
                  type="button"
                  role="tab"
                  aria-selected={index === slide}
                  className={`hero-dot ${index === slide ? 'active' : ''}`}
                  onClick={() => setSlide(index)}
                  aria-label={item.eyebrow}
                />
              ))}
            </div>
            <span className="hero-slide-count">
              {String(slide + 1).padStart(2, '0')} / {String(HERO_SLIDES.length).padStart(2, '0')}
            </span>
          </div>
        </div>
      </section>

      <TrustBar />

      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow">Shop by category</span>
              <h2 className="section-title">Find your everyday.</h2>
              <p className="section-sub">
                Five considered collections. One standard: it has to earn its place in your day.
              </p>
            </div>
            <Link to="/catalog" className="text-link">
              Browse everything <ArrowRight size={14} />
            </Link>
          </div>
          <div className="category-tiles">
            {(categories.length ? categories : demoCategories).slice(0, 5).map((category) => (
              <Link
                key={category.id}
                to={`/catalog?category=${category.slug}`}
                className="category-tile"
              >
                <img src={CATEGORY_IMAGES[category.slug] ?? CATEGORY_IMAGES.audio} alt="" />
                <b>{category.name}</b>
                <span>{category.productCount ?? 0} pieces</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 10 }}>
        <div className="container">
          <div className="flash-head">
            <div>
              <span className="eyebrow">Flash deals</span>
              <h2 className="section-title" style={{ fontSize: 'clamp(24px, 3vw, 34px)' }}>
                Ends at midnight.
              </h2>
            </div>
            <div className="countdown">
              <span>Ends in</span>
              <b>{countdown.hours}</b>
              <span className="sep">:</span>
              <b>{countdown.minutes}</b>
              <span className="sep">:</span>
              <b>{countdown.seconds}</b>
            </div>
          </div>
          <div className="deal-grid">
            {deals.map((product) => {
              const save = discountPercent(product.priceCents, product.compareAtPriceCents);
              return (
                <article className="deal-card" key={product.id}>
                  <Link to={`/product/${product.slug}`} className="media" style={{ display: 'block' }}>
                    {product.images?.[0]?.url ? (
                      <img src={product.images[0].url} alt={product.title} loading="lazy" />
                    ) : null}
                  </Link>
                  {save > 0 ? <span className="deal-save">SAVE {save}%</span> : null}
                  <div className="body">
                    <Link to={`/product/${product.slug}`} className="title">
                      {product.title}
                    </Link>
                    <div className="row gap-8" style={{ marginTop: 6 }}>
                      <span className="price">{money(product.priceCents, product.currency)}</span>
                      {product.compareAtPriceCents ? (
                        <span className="price-compare">
                          {money(product.compareAtPriceCents, product.currency)}
                        </span>
                      ) : null}
                    </div>
                    <div className="deal-progress">
                      <span style={{ width: `${Math.min(92, 35 + (product.soldCount % 50))}%` }} />
                    </div>
                    <span className="tiny muted" style={{ display: 'block', marginTop: 6 }}>
                      {Math.max(4, (product.soldCount ?? 0) % 23)} left at this price
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow">The edit</span>
              <h2 className="section-title">Loved by the tobzshop community.</h2>
              <p className="section-sub">
                The pieces that keep selling out — and keep earning five stars.
              </p>
            </div>
            <Link to="/catalog?featured=true" className="text-link">
              Shop featured <ArrowRight size={14} />
            </Link>
          </div>
          {loading ? <ProductGridSkeleton count={8} /> : (
            <div className="grid-products">
              {(featured.length ? featured : demoProducts.slice(0, 4)).map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="container">
          <div className="grid-2" style={{ alignItems: 'stretch' }}>
            <div
              style={{
                borderRadius: 26,
                overflow: 'hidden',
                minHeight: 380,
                position: 'relative',
                background: 'var(--teal-700)',
              }}
            >
              <img
                src="https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=900&q=72"
                alt="The tobzshop standard"
                style={{ width: '100%', height: '100%', objectFit: 'cover', position: 'absolute', inset: 0, opacity: 0.75 }}
              />
              <div
                style={{
                  position: 'relative',
                  padding: 34,
                  minHeight: 380,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'flex-end',
                  background: 'linear-gradient(180deg, rgba(6,24,40,0.05), rgba(6,24,40,0.82))',
                  color: '#fff',
                }}
              >
                <span className="eyebrow" style={{ color: '#5eead4' }}>The tobzshop standard</span>
                <h2 style={{ color: '#fff', fontSize: 'clamp(26px, 3vw, 36px)', margin: '10px 0 10px', maxWidth: 380 }}>
                  Fewer, better things — chosen with intention.
                </h2>
                <p style={{ color: '#c8e3e0', margin: 0, maxWidth: 400, fontSize: 14.5 }}>
                  Every product is sampled, tested and stress-tested by our team before it earns a
                  place on tobzshop. If it does not make the everyday better, it does not make the cut.
                </p>
                <Link to="/catalog" className="btn btn-secondary btn-sm" style={{ alignSelf: 'flex-start', marginTop: 18 }}>
                  Explore the collection <ArrowRight size={14} />
                </Link>
              </div>
            </div>

            <div className="card" style={{ padding: 34, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              <div className="row gap-12" style={{ marginBottom: 16 }}>
                <span className="trust-icon"><Sparkles size={20} /></span>
                <span className="eyebrow">Why tobzshop</span>
              </div>
              <h2 style={{ fontSize: 'clamp(24px, 3vw, 32px)', marginBottom: 18 }}>
                The details that make the difference.
              </h2>
              <div className="stack gap-16">
                {[
                  ['Tested, not just stocked', 'Every SKU is lived with by our team before launch.'],
                  ['Checkout that behaves', 'Reserved stock, idempotent orders and zero double charges.'],
                  ['Support that answers', 'Real humans, 7 days a week, with order context in hand.'],
                ].map(([title, copy]) => (
                  <div key={title} className="row gap-12" style={{ alignItems: 'flex-start' }}>
                    <span className="trust-icon" style={{ width: 32, height: 32, borderRadius: 9 }}>
                      <BadgeCheck size={15} />
                    </span>
                    <div>
                      <b style={{ fontFamily: 'var(--font-head)', fontSize: 14 }}>{title}</b>
                      <p className="small muted" style={{ margin: '2px 0 0' }}>{copy}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow">Best sellers</span>
              <h2 className="section-title">The ones everyone comes back for.</h2>
            </div>
            <Link to="/catalog?sort=popular" className="text-link">
              All best sellers <ChevronRight size={14} />
            </Link>
          </div>
          {loading ? <ProductGridSkeleton count={8} /> : (
            <div className="grid-products">
              {(best.length ? best : demoProducts).slice(0, 8).map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="container">
          <div className="newsletter">
            <div>
              <span className="eyebrow" style={{ color: '#5eead4' }}>The list</span>
              <h2 style={{ marginTop: 10 }}>Good things, occasionally.</h2>
              <p>
                Early access to drops, member-only pricing and the occasional good read. No noise —
                just the things worth knowing.
              </p>
            </div>
            <form className="newsletter-form" onSubmit={subscribe}>
              <input
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                aria-label="Email address"
                required
              />
              <button className="btn btn-primary" type="submit">
                Join the list <ArrowRight size={15} />
              </button>
              <small>Get 10% off your first order. Unsubscribe anytime.</small>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
}




