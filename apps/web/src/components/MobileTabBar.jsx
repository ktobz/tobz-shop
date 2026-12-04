import { Heart, Home, LayoutGrid, ShoppingBag, User } from 'lucide-react';
import { NavLink, useLocation } from 'react-router-dom';
import { useCart } from '../context/CartContext';

const TABS = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/catalog', label: 'Shop', icon: LayoutGrid },
  { to: '/wishlist', label: 'Saved', icon: Heart },
  { to: '/account', label: 'Account', icon: User },
];

export default function MobileTabBar({ hidden = false }) {
  const { count, openDrawer } = useCart();
  const location = useLocation();

  if (hidden) return null;

  return (
    <nav className="mobile-tabbar" aria-label="Mobile navigation">
      {TABS.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          end={tab.end}
          className={({ isActive }) =>
            `mobile-tab ${isActive || (tab.to === '/account' && location.pathname.startsWith('/account')) ? 'active' : ''}`
          }
        >
          <tab.icon size={21} />
          <span>{tab.label}</span>
        </NavLink>
      ))}
      <button type="button" className="mobile-tab" onClick={openDrawer} aria-label={`Open bag, ${count} items`}>
        <span className="mobile-tab-icon">
          <ShoppingBag size={21} />
          {count > 0 ? <span className="mobile-tab-badge">{count > 9 ? '9+' : count}</span> : null}
        </span>
        <span>Bag</span>
      </button>
    </nav>
  );
}
