import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Download,
  Heart,
  LogOut,
  MapPin,
  Package,
  ShieldCheck,
  Trash2,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { OrdersApi, UsersApi } from '../lib/api';
import { date, money, statusLabel } from '../lib/format';

const TABS = [
  ['profile', 'Profile', User],
  ['orders', 'Orders', Package],
  ['addresses', 'Addresses', MapPin],
  ['privacy', 'Privacy', ShieldCheck],
];

export default function Account() {
  const { user, loading, updateProfile, logout } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'profile';
  const [profile, setProfile] = useState({
    firstName: user?.firstName ?? '',
    lastName: user?.lastName ?? '',
    phone: user?.phone ?? '',
  });
  const [orders, setOrders] = useState([]);
  const [addresses, setAddresses] = useState([]);
  const [saving, setSaving] = useState(false);
  const [showAddress, setShowAddress] = useState(false);
  const [addressForm, setAddressForm] = useState({
    fullName: '',
    line1: '',
    line2: '',
    city: '',
    state: '',
    postalCode: '',
    country: 'US',
    phone: '',
  });

  useEffect(() => {
    if (!user) return;
    setProfile({
      firstName: user.firstName ?? '',
      lastName: user.lastName ?? '',
      phone: user.phone ?? '',
    });
    OrdersApi.mine({ limit: 20 })
      .then((data) => setOrders(Array.isArray(data?.items) ? data.items : []))
      .catch(() => setOrders([]));
    UsersApi.addresses()
      .then((data) => setAddresses(Array.isArray(data) ? data : []))
      .catch(() => setAddresses([]));
  }, [user]);

  if (loading) {
    return <div className="container" style={{ padding: '70px 24px' }}>Loading account…</div>;
  }

  if (!user) {
    return (
      <div className="container" style={{ padding: '70px 24px' }}>
        <div className="empty-state">
          <h3>Sign in to your account</h3>
          <p>Track orders, manage addresses and keep your wishlist in sync.</p>
          <div className="row gap-12" style={{ justifyContent: 'center' }}>
            <Link to="/login?next=/account" className="btn btn-primary">Sign in</Link>
            <Link to="/signup" className="btn btn-secondary">Create account</Link>
          </div>
        </div>
      </div>
    );
  }

  const saveProfile = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const updated = await UsersApi.update(profile);
      updateProfile(updated);
      toast({ title: 'Profile updated', status: 'success' });
    } catch (error) {
      toast({ title: 'Could not update profile', description: error.message, status: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const addAddress = async (event) => {
    event.preventDefault();
    try {
      const created = await UsersApi.addAddress(addressForm);
      setAddresses((current) => [created, ...current]);
      setShowAddress(false);
      setAddressForm({ fullName: '', line1: '', line2: '', city: '', state: '', postalCode: '', country: 'US', phone: '' });
      toast({ title: 'Address saved', status: 'success' });
    } catch (error) {
      toast({ title: 'Could not save address', description: error.message, status: 'error' });
    }
  };

  const removeAddress = async (id) => {
    try {
      await UsersApi.deleteAddress(id);
      setAddresses((current) => current.filter((item) => item.id !== id));
    } catch (error) {
      toast({ title: 'Could not remove address', description: error.message, status: 'error' });
    }
  };

  const exportData = async () => {
    try {
      const data = await UsersApi.exportData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `tobzshop-data-${user.id.slice(0, 8)}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
      toast({ title: 'Export downloaded', status: 'success' });
    } catch (error) {
      toast({ title: 'Export failed', description: error.message, status: 'error' });
    }
  };

  const deleteAccount = async () => {
    if (!window.confirm('Delete your account? Orders are anonymised and this cannot be undone.')) return;
    try {
      await UsersApi.deleteAccount();
      await logout();
      navigate('/');
      toast({ title: 'Account deleted', status: 'info' });
    } catch (error) {
      toast({ title: 'Could not delete account', description: error.message, status: 'error' });
    }
  };

  return (
    <div className="container account-grid">
      <nav className="account-nav" aria-label="Account sections">
        {TABS.map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            className={tab === key ? 'active' : ''}
            onClick={() => setParams({ tab: key }, { replace: true })}
          >
            <Icon size={16} /> {label}
          </button>
        ))}
        <Link to="/wishlist"><Heart size={16} /> Wishlist</Link>
        <button type="button" onClick={async () => { await logout(); navigate('/'); }}>
          <LogOut size={16} /> Sign out
        </button>
      </nav>

      <section className="account-panel">
        {tab === 'profile' ? (
          <>
            <div className="row between wrap gap-12">
              <div>
                <span className="eyebrow">Account</span>
                <h1 style={{ fontSize: 28, marginTop: 6 }}>Your profile</h1>
                <p className="small muted">{user.email}</p>
              </div>
              <span className="badge badge-stock">
                {user.emailVerified ? 'Email verified' : 'Verify your email'}
              </span>
            </div>
            <form className="form-grid form-grid-2" style={{ marginTop: 22 }} onSubmit={saveProfile}>
              <div className="field">
                <label className="label">First name</label>
                <input className="input" value={profile.firstName} onChange={(event) => setProfile((current) => ({ ...current, firstName: event.target.value }))} />
              </div>
              <div className="field">
                <label className="label">Last name</label>
                <input className="input" value={profile.lastName} onChange={(event) => setProfile((current) => ({ ...current, lastName: event.target.value }))} />
              </div>
              <div className="field">
                <label className="label">Phone</label>
                <input className="input" value={profile.phone} onChange={(event) => setProfile((current) => ({ ...current, phone: event.target.value }))} />
              </div>
              <div className="field">
                <label className="label">Email</label>
                <input className="input" value={user.email} disabled />
              </div>
            </form>
            <button className="btn btn-primary" style={{ marginTop: 16 }} onClick={saveProfile} disabled={saving}>
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </>
        ) : null}

        {tab === 'orders' ? (
          <>
            <span className="eyebrow">Orders</span>
            <h1 style={{ fontSize: 28, margin: '6px 0 18px' }}>Your orders</h1>
            {orders.length ? (
              orders.map((order) => (
                <article className="order-card" key={order.id}>
                  <div className="order-card-head">
                    <div>
                      <b style={{ fontFamily: 'var(--font-head)', fontSize: 15 }}>{order.orderNumber}</b>
                      <div className="tiny muted">Placed {date(order.placedAt)}</div>
                    </div>
                    <span className={`badge badge-${['paid', 'processing', 'shipped', 'delivered'].includes(order.status) ? 'paid' : order.status}`}>
                      {statusLabel(order.status)}
                    </span>
                    <b className="price" style={{ fontSize: 15 }}>{money(order.totalCents, order.currency)}</b>
                  </div>
                  <div className="order-card-items">
                    {order.items.slice(0, 5).map((item) =>
                      item.image ? <img key={item.id} className="order-thumb" src={item.image} alt={item.title} /> : null,
                    )}
                  </div>
                  <div className="row gap-12 wrap" style={{ marginTop: 12 }}>
                    <Link to={`/track?order=${order.orderNumber}&email=${encodeURIComponent(order.email ?? '')}`} className="btn btn-secondary btn-sm">
                      Track
                    </Link>
                    {['shipped', 'delivered'].includes(order.status) ? (
                      <Link to="/returns" className="btn btn-ghost btn-sm">Start a return</Link>
                    ) : null}
                  </div>
                </article>
              ))
            ) : (
              <div className="empty-state">
                <h3>No orders yet</h3>
                <p>When you order, everything will live here.</p>
                <Link to="/catalog" className="btn btn-primary">Start shopping <ArrowRight size={14} /></Link>
              </div>
            )}
          </>
        ) : null}

        {tab === 'addresses' ? (
          <>
            <div className="row between wrap gap-12">
              <div>
                <span className="eyebrow">Addresses</span>
                <h1 style={{ fontSize: 28, marginTop: 6 }}>Delivery addresses</h1>
              </div>
              <button className="btn btn-primary btn-sm" onClick={() => setShowAddress((value) => !value)}>
                {showAddress ? 'Close' : 'Add address'}
              </button>
            </div>
            {showAddress ? (
              <form className="card" style={{ padding: 18, marginTop: 16 }} onSubmit={addAddress}>
                <div className="form-grid form-grid-2">
                  {[
                    ['fullName', 'Full name'],
                    ['phone', 'Phone'],
                    ['line1', 'Address'],
                    ['line2', 'Apartment, suite'],
                    ['city', 'City'],
                    ['state', 'State'],
                    ['postalCode', 'Postal code'],
                  ].map(([key, label]) => (
                    <div className="field" key={key}>
                      <label className="label">{label}</label>
                      <input
                        className="input"
                        value={addressForm[key]}
                        onChange={(event) => setAddressForm((current) => ({ ...current, [key]: event.target.value }))}
                        required={key !== 'line2' && key !== 'phone' && key !== 'state'}
                      />
                    </div>
                  ))}
                  <div className="field">
                    <label className="label">Country</label>
                    <select className="select" value={addressForm.country} onChange={(event) => setAddressForm((current) => ({ ...current, country: event.target.value }))}>
                      <option value="US">United States</option>
                      <option value="GB">United Kingdom</option>
                      <option value="CA">Canada</option>
                      <option value="NG">Nigeria</option>
                      <option value="DE">Germany</option>
                      <option value="AU">Australia</option>
                    </select>
                  </div>
                </div>
                <button className="btn btn-primary btn-sm" type="submit" style={{ marginTop: 12 }}>Save address</button>
              </form>
            ) : null}

            <div style={{ marginTop: 16 }}>
              {addresses.length ? addresses.map((address) => (
                <div className="order-card" key={address.id}>
                  <div className="row between wrap gap-12">
                    <div>
                      <b style={{ fontFamily: 'var(--font-head)', fontSize: 14 }}>{address.fullName}</b>
                      {address.isDefaultShipping ? <span className="badge badge-stock" style={{ marginLeft: 8 }}>Default</span> : null}
                      <div className="small muted">
                        {address.line1}{address.line2 ? `, ${address.line2}` : ''}<br />
                        {address.city}, {address.state ?? ''} {address.postalCode} · {address.country}
                      </div>
                    </div>
                    <button type="button" className="remove" onClick={() => removeAddress(address.id)}>
                      <Trash2 size={13} /> Remove
                    </button>
                  </div>
                </div>
              )) : (
                <p className="muted small">No saved addresses yet. Add one to speed up checkout.</p>
              )}
            </div>
          </>
        ) : null}

        {tab === 'privacy' ? (
          <>
            <span className="eyebrow">Privacy</span>
            <h1 style={{ fontSize: 28, margin: '6px 0 8px' }}>Your data, your call</h1>
            <p className="small muted" style={{ marginBottom: 20 }}>
              Download a copy of everything tobzshop knows about you, or delete your account. We
              anonymise order records for accounting integrity.
            </p>
            <div className="stack gap-12">
              <button className="btn btn-secondary" style={{ alignSelf: 'flex-start' }} onClick={exportData}>
                <Download size={15} /> Export my data (JSON)
              </button>
              <button className="btn btn-danger" style={{ alignSelf: 'flex-start' }} onClick={deleteAccount}>
                <Trash2 size={15} /> Delete my account
              </button>
            </div>
          </>
        ) : null}
      </section>
    </div>
  );
}


