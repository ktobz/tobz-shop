import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  Heart,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Settings,
  ShoppingBag,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import BrandMark from './BrandMark';
import SearchBar from './SearchBar';
import MegaMenu from './MegaMenu';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { CatalogApi } from '../lib/api';
import { initials } from '../lib/format';
import { useLockBody } from '../hooks';

export default function Header() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isStaff, logout } = useAuth();
  const { count, openDrawer } = useCart();
  const { count: wishCount } = useWishlist();
  const [categories, setCategories] = useState([]);
  const [megaOpen, setMegaOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef(null);
  const megaTimer = useRef(null);
  useLockBody(mobileOpen);

  useEffect(() => {
    CatalogApi.categories()
      .then((data) => setCategories(Array.isArray(data) ? data : []))
      .catch(() => setCategories([]));
  }, []);

  useEffect(() => {
    setMegaOpen(false);
    setMobileOpen(false);
    setAccountOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    const handler = (event) => {
      if (accountRef.current && !accountRef.current.contains(event.target)) setAccountOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const startMega = useCallback(() => {
    clearTimeout(megaTimer.current);
    setMegaOpen(true);
  }, []);

  const stopMega = useCallback(() => {
    megaTimer.current = setTimeout(() => setMegaOpen(false), 140);
  }, []);

  const handleLogout = async () => {
    await logout();
    setAccountOpen(false);
    navigate('/');
  };

  return (
    <>
    <header className="site-header">
      <div className="container header-inner">
        <button
          className="icon-btn mobile-toggle"
          onClick={() => setMobileOpen(true)}
          aria-label="Open menu"
        >
          <Menu size={21} />
        </button>

        <BrandMark />

        <nav className="nav-links" aria-label="Primary">
          <button
            type="button"
            className={`nav-link ${megaOpen ? 'active' : ''}`}
            onMouseEnter={startMega}
            onClick={() => navigate('/catalog')}
          >
            Shop <ChevronDown size={13} />
          </button>
          <NavLink to="/catalog?sort=newest" className="nav-link">
            New in
          </NavLink>
          <NavLink to="/catalog?sort=popular" className="nav-link">
            Best sellers
          </NavLink>
          <NavLink to="/catalog?onSale=true" className="nav-link">
            Deals
          </NavLink>
          <NavLink to="/catalog" className="nav-link">
            Explore
          </NavLink>
        </nav>

        <div className="header-search">
          <SearchBar />
        </div>

        <div className="header-actions">
          <Link to="/wishlist" className="icon-btn" aria-label={`Wishlist (${wishCount})`}>
            <Heart size={20} />
            {wishCount > 0 ? <span className="icon-count cobalt">{wishCount}</span> : null}
          </Link>

          <div className="account-wrap" ref={accountRef}>
            {user ? (
              <button
                type="button"
                className="icon-btn"
                onClick={() => setAccountOpen((open) => !open)}
                aria-label="Account menu"
                aria-expanded={accountOpen}
              >
                <span
                  className="avatar"
                  style={{ width: 30, height: 30, fontSize: 11 }}
                  aria-hidden="true"
                >
                  {initials(`${user.firstName ?? ''} ${user.lastName ?? ''}`, user.email?.[0] ?? 'T')}
                </span>
              </button>
            ) : (
              <Link to="/login" className="icon-btn" aria-label="Sign in">
                <User size={20} />
              </Link>
            )}

            {accountOpen && user ? (
              <div className="account-menu">
                <div className="who">
                  <b>
                    {[user.firstName, user.lastName].filter(Boolean).join(' ') || 'tobzshop member'}
                  </b>
                  <span>{user.email}</span>
                </div>
                <Link to="/account" className="account-link" onClick={() => setAccountOpen(false)}>
                  <User size={15} /> My account
                </Link>
                <Link
                  to="/account?tab=orders"
                  className="account-link"
                  onClick={() => setAccountOpen(false)}
                >
                  <Package size={15} /> Orders & tracking
                </Link>
                <Link to="/wishlist" className="account-link" onClick={() => setAccountOpen(false)}>
                  <Heart size={15} /> Wishlist
                </Link>
                {isStaff ? (
                  <Link to="/admin" className="account-link" onClick={() => setAccountOpen(false)}>
                    <LayoutDashboard size={15} /> Admin operating system
                  </Link>
                ) : null}
                <Link to="/account?tab=settings" className="account-link" onClick={() => setAccountOpen(false)}>
                  <Settings size={15} /> Settings
                </Link>
                <button type="button" className="account-link" onClick={handleLogout}>
                  <LogOut size={15} /> Sign out
                </button>
              </div>
            ) : null}
          </div>

          <button type="button" className="icon-btn" onClick={openDrawer} aria-label={`Open bag (${count})`}>
            <ShoppingBag size={20} />
            {count > 0 ? <span className="icon-count">{count}</span> : null}
          </button>
        </div>
      </div>

      {megaOpen ? (
        <div className="mega-wrap" onMouseEnter={startMega} onMouseLeave={stopMega}>
          <MegaMenu categories={categories} onNavigate={() => setMegaOpen(false)} />
        </div>
      ) : null}
    </header>

      {mobileOpen ? (
        <div className="mobile-menu">
          <div className="mobile-menu-head">
            <BrandMark />
            <button className="icon-btn" onClick={() => setMobileOpen(false)} aria-label="Close menu">
              <X size={22} />
            </button>
          </div>
          <SearchBar compact />
          <div style={{ marginTop: 20 }}>
            <Link to="/catalog" className="mobile-link" onClick={() => setMobileOpen(false)}>
              Shop all <ChevronDown size={16} style={{ transform: 'rotate(-90deg)' }} />
            </Link>
            <div className="mobile-sub">
              {categories.map((category) => (
                <Link
                  key={category.id}
                  to={`/catalog?category=${category.slug}`}
                  onClick={() => setMobileOpen(false)}
                >
                  {category.name}
                </Link>
              ))}
            </div>
            <Link to="/catalog?sort=newest" className="mobile-link" onClick={() => setMobileOpen(false)}>
              New in <ChevronDown size={16} style={{ transform: 'rotate(-90deg)' }} />
            </Link>
            <Link to="/catalog?sort=popular" className="mobile-link" onClick={() => setMobileOpen(false)}>
              Best sellers <ChevronDown size={16} style={{ transform: 'rotate(-90deg)' }} />
            </Link>
            <Link to="/catalog?onSale=true" className="mobile-link" onClick={() => setMobileOpen(false)}>
              Deals <ChevronDown size={16} style={{ transform: 'rotate(-90deg)' }} />
            </Link>
            <Link to="/wishlist" className="mobile-link" onClick={() => setMobileOpen(false)}>
              Wishlist <Heart size={18} />
            </Link>
            {isStaff ? (
              <Link to="/admin" className="mobile-link" onClick={() => setMobileOpen(false)}>
                Admin <LayoutDashboard size={18} />
              </Link>
            ) : null}
            {user ? (
              <>
                <Link to="/account" className="mobile-link" onClick={() => setMobileOpen(false)}>
                  My account <User size={18} />
                </Link>
                <button
                  type="button"
                  className="mobile-link"
                  style={{ background: 'transparent', border: 0, width: '100%', textAlign: 'left' }}
                  onClick={async () => {
                    await handleLogout();
                    setMobileOpen(false);
                  }}
                >
                  Sign out <LogOut size={18} />
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="mobile-link" onClick={() => setMobileOpen(false)}>
                  Sign in <User size={18} />
                </Link>
                <Link to="/signup" className="mobile-link" onClick={() => setMobileOpen(false)}>
                  Create account <UserPlus size={18} />
                </Link>
              </>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}

