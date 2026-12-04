import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Boxes,
  ExternalLink,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  Package,
  Search,
  Settings,
  ShoppingBag,
  X,
} from 'lucide-react';
import BrandMark from './BrandMark';
import CommandPalette from './CommandPalette';
import { useAuth } from '../context/AuthContext';
import { initials } from '../lib/format';

const NAV = [
  { label: 'Overview', to: '/admin', icon: LayoutDashboard, end: true },
  { label: 'Orders', to: '/admin/orders', icon: Package },
  { label: 'Products', to: '/admin/products', icon: Boxes },
  { label: 'Analytics', to: '/admin/analytics', icon: BarChart3 },
  { label: 'Support', to: '/admin/support', icon: LifeBuoy },
  { label: 'Settings', to: '/admin/settings', icon: Settings },
];

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const handler = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  return (
    <div className="admin-shell">
      {sidebarOpen ? <div className="drawer-backdrop" onClick={() => setSidebarOpen(false)} /> : null}
      <aside className={`admin-sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="row between">
          <BrandMark to="/admin" light />
          <button className="icon-btn" style={{ color: '#fff' }} onClick={() => setSidebarOpen(false)} aria-label="Close menu">
            <X size={18} />
          </button>
        </div>
        <div className="admin-nav-label">Operating system</div>
        <nav className="admin-nav">
          {NAV.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => `admin-link ${isActive ? 'active' : ''}`}>
              <item.icon size={17} /> {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="admin-nav-label">Shortcuts</div>
        <div className="admin-nav">
          <button type="button" className="admin-link" onClick={() => setPaletteOpen(true)} style={{ background: 'transparent', border: 0, width: '100%', textAlign: 'left' }}>
            <Search size={17} /> Command palette <span style={{ marginLeft: 'auto', fontSize: 10, color: '#5f7a93' }}>⌘K</span>
          </button>
          <Link to="/" className="admin-link"><ShoppingBag size={17} /> View storefront</Link>
          <a href="/api/docs" target="_blank" rel="noreferrer" className="admin-link"><ExternalLink size={17} /> API docs</a>
        </div>
        <div className="admin-user">
          <span className="avatar">{initials(`${user?.firstName ?? ''} ${user?.lastName ?? ''}`, 'T')}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <b>{[user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'Staff'}</b>
            <span>{user?.roles?.[0] ?? 'staff'}</span>
          </div>
          <button
            className="icon-btn"
            style={{ color: '#9fb0c3', width: 30, height: 30 }}
            onClick={async () => {
              await logout();
              navigate('/login?next=/admin');
            }}
            aria-label="Sign out"
          >
            <LogOut size={15} />
          </button>
        </div>
      </aside>

      <div className="admin-main">
        <header className="admin-topbar">
          <button className="icon-btn mobile-toggle" onClick={() => setSidebarOpen(true)} aria-label="Open admin menu">
            <Menu size={19} />
          </button>
          <button type="button" className="admin-search" onClick={() => setPaletteOpen(true)}>
            <Search size={14} /> Search or jump to…
            <span className="kbd" style={{ position: 'static', transform: 'none' }}>⌘K</span>
          </button>
          <div style={{ marginLeft: 'auto' }} className="row gap-8">
            <Link to="/admin/orders?status=pending" className="icon-btn" aria-label="Pending orders">
              <Bell size={18} />
            </Link>
            <Link to="/" className="btn btn-secondary btn-sm" target="_blank">
              View store <ExternalLink size={13} />
            </Link>
          </div>
        </header>
        <main className="admin-content">
          <Outlet />
        </main>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}
