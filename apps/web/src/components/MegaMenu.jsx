import { Link } from 'react-router-dom';
import { ArrowRight, Headphones, Home, Monitor, ShoppingBag, Watch } from 'lucide-react';

const FALLBACK = {
  audio: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=640&q=72',
  wearables: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=640&q=72',
  workspace: 'https://images.unsplash.com/photo-1567538096630-e0c55bd6374c?auto=format&fit=crop&w=640&q=72',
  home: 'https://images.unsplash.com/photo-1603006905003-be475563bc59?auto=format&fit=crop&w=640&q=72',
  accessories: 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=640&q=72',
};

const ICONS = {
  audio: Headphones,
  wearables: Watch,
  workspace: Monitor,
  home: Home,
  accessories: ShoppingBag,
};

export default function MegaMenu({ categories = [], onNavigate }) {
  return (
    <div className="mega">
      <div className="container mega-inner">
        <div>
          <div className="mega-title">Shop by category</div>
          {categories.map((category) => {
            const Icon = ICONS[category.slug] ?? ShoppingBag;
            return (
              <Link
                key={category.id}
                to={`/catalog?category=${category.slug}`}
                className="mega-link"
                onClick={onNavigate}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                  <Icon size={15} color="#0D9488" />
                  {category.name}
                </span>
                <small>{category.productCount ?? 0} items</small>
              </Link>
            );
          })}
          <Link
            to="/catalog"
            className="mega-link"
            style={{ color: 'var(--teal-700)' }}
            onClick={onNavigate}
          >
            <span>View all products</span>
            <ArrowRight size={14} />
          </Link>
        </div>

        <div>
          <div className="mega-title">Collections</div>
          <Link to="/catalog?sort=newest" className="mega-link" onClick={onNavigate}>
            <span>New arrivals</span>
            <small>Shop</small>
          </Link>
          <Link to="/catalog?onSale=true" className="mega-link" onClick={onNavigate}>
            <span>Flash deals</span>
            <small>Up to 30% off</small>
          </Link>
          <Link to="/catalog?sort=popular" className="mega-link" onClick={onNavigate}>
            <span>Best sellers</span>
            <small>Loved by you</small>
          </Link>
          <Link to="/catalog?featured=true" className="mega-link" onClick={onNavigate}>
            <span>The edit</span>
            <small>Featured</small>
          </Link>
          <Link to="/returns" className="mega-link" onClick={onNavigate}>
            <span>Returns & warranty</span>
            <small>30 days</small>
          </Link>
        </div>

        <div>
          <div className="mega-title">Featured now</div>
          <div className="mega-cards">
            {(categories.length ? categories : [{ slug: 'audio' }, { slug: 'workspace' }])
              .slice(0, 2)
              .map((category) => (
                <Link
                  key={category.slug}
                  to={`/catalog?category=${category.slug}`}
                  className="mega-card"
                  onClick={onNavigate}
                >
                  <img src={FALLBACK[category.slug] ?? FALLBACK.audio} alt="" />
                  <span>
                    <b>{category.name ?? 'The edit'}</b>
                    <span>Curated essentials</span>
                  </span>
                </Link>
              ))}
          </div>
          <div
            style={{
              marginTop: 14,
              padding: '12px 14px',
              borderRadius: 12,
              background: 'var(--teal-050)',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              fontSize: 12.5,
              color: 'var(--teal-700)',
              fontWeight: 600,
            }}
          >
            <span
              style={{
                width: 28,
                height: 28,
                borderRadius: 8,
                background: '#fff',
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <ArrowRight size={14} />
            </span>
            Use <b style={{ margin: '0 3px' }}>WELCOME10</b> for 10% off your first order.
          </div>
        </div>
      </div>
    </div>
  );
}


