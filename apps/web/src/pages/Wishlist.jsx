import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Heart } from 'lucide-react';
import ProductCard from '../components/ProductCard';
import { ProductGridSkeleton } from '../components/Skeletons';
import { useAuth } from '../context/AuthContext';
import { WishlistApi } from '../lib/api';

export default function Wishlist() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    WishlistApi.list()
      .then((data) => setItems(Array.isArray(data) ? data : []))
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, [user]);

  return (
    <div className="container" style={{ padding: '46px 24px 80px' }}>
      <span className="eyebrow">Saved for later</span>
      <h1 className="page-title" style={{ marginTop: 8 }}>Your wishlist</h1>
      <p className="section-sub" style={{ marginBottom: 28 }}>
        The pieces you keep coming back to. We will keep them here — and tell you if they are
        running low.
      </p>

      {!user ? (
        <div className="empty-state">
          <Heart size={30} style={{ color: 'var(--teal-700)', marginBottom: 10 }} />
          <h3>Sign in to see your wishlist</h3>
          <p>Create an account to save favourites across every device.</p>
          <div className="row gap-12" style={{ justifyContent: 'center' }}>
            <Link to="/login?next=/wishlist" className="btn btn-primary">Sign in</Link>
            <Link to="/signup" className="btn btn-secondary">Create account</Link>
          </div>
        </div>
      ) : loading ? (
        <ProductGridSkeleton count={4} />
      ) : items.length ? (
        <div className="grid-products">
          {items.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <h3>Nothing saved yet</h3>
          <p>Tap the heart on any product to keep it here for later.</p>
          <Link to="/catalog" className="btn btn-primary">
            Explore the collection <ArrowRight size={15} />
          </Link>
        </div>
      )}
    </div>
  );
}

