import { Fragment, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronDown, ChevronUp, RefreshCcw, Search } from 'lucide-react';
import { AdminApi } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { useDebounced } from '../../hooks';
import { dateTime, money, statusLabel } from '../../lib/format';

const STATUSES = ['', 'pending', 'paid', 'processing', 'shipped', 'delivered', 'cancelled', 'returned', 'refunded'];

const NEXT_ACTIONS = {
  pending: [
    { status: 'paid', label: 'Mark paid' },
    { status: 'cancelled', label: 'Cancel', tone: 'danger' },
  ],
  paid: [
    { status: 'processing', label: 'Start processing' },
    { status: 'shipped', label: 'Ship', tracking: true },
    { status: 'cancelled', label: 'Cancel', tone: 'danger' },
  ],
  processing: [
    { status: 'shipped', label: 'Ship', tracking: true },
    { status: 'cancelled', label: 'Cancel', tone: 'danger' },
  ],
  shipped: [{ status: 'delivered', label: 'Mark delivered' }],
  delivered: [],
  returned: [],
};

function badgeClass(status) {
  if (['paid', 'processing', 'shipped', 'delivered'].includes(status)) return 'badge badge-paid';
  if (status === 'pending') return 'badge badge-pending';
  if (['cancelled', 'refunded'].includes(status)) return 'badge badge-cancelled';
  return 'badge';
}

export default function AdminOrders() {
  const { toast } = useToast();
  const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState(params.get('status') ?? '');
  const [search, setSearch] = useState('');
  const debounced = useDebounced(search, 320);
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], meta: {} });
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const load = () => {
    setLoading(true);
    AdminApi.orders({ page, limit: 20, status: status || undefined, search: debounced || undefined })
      .then((result) => setData(result ?? { items: [], meta: {} }))
      .catch((error) => toast({ title: 'Could not load orders', description: error.message, status: 'error' }))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, status, debounced]);

  useEffect(() => {
    const next = new URLSearchParams(params);
    if (status) next.set('status', status);
    else next.delete('status');
    setParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  const transition = async (order, nextStatus) => {
    const payload = { status: nextStatus };
    if (nextStatus === 'shipped') {
      const tracking = window.prompt('Tracking number (optional)', '');
      if (tracking === null) return;
      if (tracking) payload.trackingNumber = tracking.trim();
      const carrier = window.prompt('Carrier (optional)', 'tobz logistics');
      if (carrier) payload.carrier = carrier.trim();
    }
    setBusyId(order.id);
    try {
      const updated = await AdminApi.transitionOrder(order.id, payload);
      setData((current) => ({
        ...current,
        items: current.items.map((item) => (item.id === order.id ? updated : item)),
      }));
      toast({ title: `Order ${order.orderNumber} → ${statusLabel(nextStatus)}`, status: 'success' });
    } catch (error) {
      toast({ title: 'Transition failed', description: error.message, status: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  const refund = async (order) => {
    const amount = window.prompt('Refund amount (USD)', (order.totalCents / 100).toFixed(2));
    if (!amount) return;
    const reason = window.prompt('Reason for refund', 'Customer request') ?? 'Customer request';
    try {
      const result = await AdminApi.requestRefund(order.id, {
        amountCents: Math.round(Number(amount) * 100),
        reason,
        autoApprove: false,
      });
      toast({
        title: result.status === 'pending' ? 'Refund awaiting approval' : 'Refund processed',
        description: `${money(result.amountCents, order.currency)} · ${statusLabel(result.status)}`,
        status: result.status === 'pending' ? 'warning' : 'success',
      });
      load();
    } catch (error) {
      toast({ title: 'Refund failed', description: error.message, status: 'error' });
    }
  };

  const meta = data.meta ?? {};

  return (
    <div>
      <div className="admin-page-head">
        <div>
          <h1>Orders</h1>
          <p>Fulfilment, payments and the order state machine.</p>
        </div>
        <button className="btn btn-secondary btn-sm" onClick={load}>
          <RefreshCcw size={13} /> Refresh
        </button>
      </div>

      <div className="admin-toolbar">
        <div className="row gap-8" style={{ position: 'relative' }}>
          <Search size={15} style={{ position: 'absolute', left: 10, color: 'var(--muted)' }} />
          <input
            className="input"
            style={{ paddingLeft: 32 }}
            placeholder="Search order number or email…"
            value={search}
            onChange={(event) => { setSearch(event.target.value); setPage(1); }}
          />
        </div>
        <select className="select" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
          {STATUSES.map((value) => (
            <option key={value || 'all'} value={value}>{value ? statusLabel(value) : 'All statuses'}</option>
          ))}
        </select>
        <div className="spacer" />
        <span className="tiny muted">{meta.total ?? 0} orders</span>
      </div>

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Order</th>
              <th>Customer</th>
              <th>Status</th>
              <th>Payment</th>
              <th>Total</th>
              <th>Placed</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7} className="muted" style={{ padding: 30, textAlign: 'center' }}>Loading orders…</td></tr>
            ) : data.items.length ? data.items.map((order) => (
              <Fragment key={order.id}>
                <tr>
                  <td>
                    <b style={{ fontFamily: 'var(--font-head)' }}>{order.orderNumber}</b>
                    <div className="tiny muted">{order.items.length} item{order.items.length === 1 ? '' : 's'}</div>
                  </td>
                  <td>
                    <div className="small">{order.email}</div>
                    <div className="tiny muted">{order.shippingAddress?.city ?? ''}, {order.shippingAddress?.country ?? ''}</div>
                  </td>
                  <td><span className={badgeClass(order.status)}>{statusLabel(order.status)}</span></td>
                  <td>
                    <span className={`badge ${order.payment?.status === 'succeeded' ? 'badge-stock' : order.payment?.status === 'failed' ? 'badge-cancelled' : 'badge-pending'}`}>
                      {statusLabel(order.payment?.status ?? 'unpaid')}
                    </span>
                  </td>
                  <td><b>{money(order.totalCents, order.currency)}</b></td>
                  <td className="tiny muted">{dateTime(order.placedAt)}</td>
                  <td>
                    <button className="icon-btn" style={{ width: 30, height: 30 }} onClick={() => setExpanded(expanded === order.id ? null : order.id)} aria-label="Toggle details">
                      {expanded === order.id ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                    </button>
                  </td>
                </tr>
                {expanded === order.id ? (
                  <tr>
                    <td colSpan={7} style={{ background: '#fbfdfe' }}>
                      <div className="admin-grid-2 equal" style={{ gap: 18 }}>
                        <div>
                          <h4 style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '.08em', color: 'var(--muted)', marginBottom: 8 }}>Items</h4>
                          {order.items.map((item) => (
                            <div className="row between gap-12" key={item.id} style={{ padding: '6px 0', borderBottom: '1px solid var(--line)' }}>
                              <div className="row gap-8">
                                {item.image ? <img src={item.image} alt="" style={{ width: 34, height: 42, borderRadius: 6, objectFit: 'cover' }} /> : null}
                                <div>
                                  <b style={{ fontSize: 12 }}>{item.title}</b>
                                  <div className="tiny muted">{item.variantLabel} · ×{item.quantity}</div>
                                </div>
                              </div>
                              <b style={{ fontSize: 12 }}>{money(item.totalCents, order.currency)}</b>
                            </div>
                          ))}
                          <div className="row between" style={{ marginTop: 10 }}>
                            <span className="small muted">Ship to</span>
                            <span className="small" style={{ textAlign: 'right' }}>
                              {order.shippingAddress?.fullName}<br />
                              {order.shippingAddress?.line1}, {order.shippingAddress?.city} {order.shippingAddress?.postalCode}
                            </span>
                          </div>
                        </div>
                        <div>
                          <h4 style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '.08em', color: 'var(--muted)', marginBottom: 8 }}>Actions</h4>
                          <div className="row gap-8 wrap" style={{ marginBottom: 10 }}>
                            {(NEXT_ACTIONS[order.status] ?? []).map((action) => (
                              <button
                                key={action.status}
                                className={`btn btn-sm ${action.tone === 'danger' ? 'btn-danger' : 'btn-primary'}`}
                                disabled={busyId === order.id}
                                onClick={() => transition(order, action.status)}
                              >
                                {action.label}
                              </button>
                            ))}
                            {['paid', 'processing', 'shipped', 'delivered', 'returned'].includes(order.status) ? (
                              <button className="btn btn-secondary btn-sm" onClick={() => refund(order)}>
                                Refund
                              </button>
                            ) : null}
                            <Link to={`/track?order=${order.orderNumber}&email=${encodeURIComponent(order.email ?? '')}`} className="btn btn-ghost btn-sm">
                              Track
                            </Link>
                          </div>
                          <div className="tiny muted">Timeline</div>
                          <div className="stack gap-4" style={{ marginTop: 6 }}>
                            {order.timeline?.map((step) => (
                              <div className="row between" key={step.status} style={{ fontSize: 11.5 }}>
                                <span style={{ fontWeight: step.done ? 700 : 400, color: step.done ? 'var(--ink-2)' : 'var(--muted-2)' }}>{step.label}</span>
                                <span className="tiny muted">{step.at ? dateTime(step.at) : '—'}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            )) : (
              <tr><td colSpan={7} className="muted" style={{ padding: 30, textAlign: 'center' }}>No orders match those filters.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="pagination">
        <button className="page-btn" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>‹</button>
        <span className="small muted">Page {meta.page ?? 1} of {meta.pages ?? 1}</span>
        <button className="page-btn" disabled={page >= (meta.pages ?? 1)} onClick={() => setPage((current) => current + 1)}>›</button>
      </div>
    </div>
  );
}
