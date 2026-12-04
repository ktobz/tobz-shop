import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { io } from 'socket.io-client';
import {
  AlertTriangle,
  ArrowUpRight,
  BellRing,
  Boxes,
  CircleDollarSign,
  Clock,
  Package,
  RefreshCcw,
  ShoppingBag,
  TrendingUp,
  Users,
} from 'lucide-react';
import AreaChart from '../../components/AreaChart';
import { AdminApi } from '../../lib/api';
import { compactMoney, dateTime, money, statusLabel, timeAgo } from '../../lib/format';

const RANGE = 30;

function Kpi({ label, value, delta, icon: Icon, tone = 'teal' }) {
  return (
    <div className="kpi-card">
      <span className="kpi-icon" style={tone === 'cobalt' ? { background: 'var(--cobalt-050)', color: 'var(--cobalt)' } : undefined}>
        <Icon size={17} />
      </span>
      <div className="label">{label}</div>
      <div className="value">{value}</div>
      {delta ? <div className={`delta ${delta.direction}`}>{delta.text}</div> : null}
    </div>
  );
}

export default function Dashboard() {
  const [overview, setOverview] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [activity, setActivity] = useState([]);
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = () => {
    setLoading(true);
    setError(null);
    Promise.all([AdminApi.overview(), AdminApi.analytics(`${RANGE}d`)])
      .then(([operational, intelligence]) => {
        setOverview(operational);
        setAnalytics(intelligence);
        setActivity(operational?.activity ?? intelligence?.activity ?? []);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    const socket = io('/admin', {
      path: '/socket.io',
      withCredentials: true,
      transports: ['websocket', 'polling'],
    });
    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    socket.on('activity:recent', (items) => setActivity(items ?? []));
    socket.on('activity', (item) => {
      setActivity((current) => [item, ...current].slice(0, 40));
    });
    socket.on('connect_error', () => setConnected(false));
    return () => socket.disconnect();
  }, []);

  if (loading) {
    return (
      <div>
        <div className="admin-page-head">
          <div>
            <div className="skeleton" style={{ height: 30, width: 220, marginBottom: 8 }} />
            <div className="skeleton" style={{ height: 14, width: 340 }} />
          </div>
        </div>
        <div className="kpi-grid">
          {Array.from({ length: 4 }).map((_, index) => (
            <div className="skeleton" key={index} style={{ height: 114, borderRadius: 16 }} />
          ))}
        </div>
        <div className="skeleton" style={{ height: 340, borderRadius: 16 }} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="empty-state">
        <h3>Could not load the dashboard</h3>
        <p>{error}</p>
        <button className="btn btn-primary" onClick={load}>Try again</button>
      </div>
    );
  }

  const kpis = analytics?.kpis ?? {};
  const series = (analytics?.revenueSeries ?? []).map((row) => ({
    date: row.date.slice(5),
    revenue: row.revenueCents / 100,
    orders: row.orders,
  }));
  const last = analytics?.revenueSeries?.slice(-7) ?? [];
  const previous = analytics?.revenueSeries?.slice(-14, -7) ?? [];
  const lastSum = last.reduce((sum, row) => sum + row.revenueCents, 0);
  const prevSum = previous.reduce((sum, row) => sum + row.revenueCents, 0);
  const change = prevSum ? Math.round(((lastSum - prevSum) / prevSum) * 100) : 0;

  return (
    <div>
      <div className="admin-page-head">
        <div>
          <h1>Good to see you, {overview?.today ? 'team' : 'team'}.</h1>
          <p>Live operating picture for tobzshop. Updated in real time.</p>
        </div>
        <div className="row gap-8">
          <span className="pill" style={{ background: connected ? 'var(--green-050)' : 'var(--amber-050)', color: connected ? 'var(--green)' : 'var(--amber)', borderColor: 'transparent' }}>
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: connected ? 'var(--green)' : 'var(--amber)' }} />
            {connected ? 'Live' : 'Reconnecting'}
          </span>
          <button className="btn btn-secondary btn-sm" onClick={load}>
            <RefreshCcw size={13} /> Refresh
          </button>
          <Link to="/admin/products?new=1" className="btn btn-primary btn-sm">
            <Boxes size={14} /> New product
          </Link>
        </div>
      </div>

      <div className="kpi-grid">
        <Kpi label={`Revenue · ${RANGE}d`} value={money(kpis.revenueCents ?? 0)} icon={CircleDollarSign} delta={{ direction: change >= 0 ? 'up' : 'down', text: `${change >= 0 ? '▲' : '▼'} ${Math.abs(change)}% vs prior 7d` }} />
        <Kpi label={`Orders · ${RANGE}d`} value={kpis.orders ?? 0} icon={ShoppingBag} tone="cobalt" />
        <Kpi label="Average order value" value={money(kpis.aovCents ?? 0)} icon={TrendingUp} />
        <Kpi label="Customers" value={kpis.totalCustomers ?? 0} icon={Users} tone="cobalt" delta={{ direction: 'up', text: `+${kpis.newCustomers ?? 0} this month` }} />
      </div>

      <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(4, minmax(0,1fr))' }}>
        <Kpi label="Today" value={money(overview?.today?.revenueCents ?? 0)} icon={CircleDollarSign} />
        <Kpi label="Pending orders" value={overview?.pendingOrders ?? 0} icon={Clock} tone="cobalt" />
        <Kpi label="Low stock SKUs" value={overview?.lowStockCount ?? 0} icon={AlertTriangle} />
        <Kpi label="Open tickets" value={overview?.openTickets ?? 0} icon={BellRing} />
      </div>

      <div className="admin-grid-2" style={{ marginBottom: 16 }}>
        <div className="chart-card">
          <div className="chart-card-head">
            <h3>Revenue & orders</h3>
            <span>Last {RANGE} days</span>
          </div>
          <AreaChart
            data={series}
            xKey="date"
            yKey="revenue"
            height={300}
            color="#0D9488"
            formatValue={(value) => money(value * 100)}
          />
        </div>

        <div className="chart-card">
          <div className="chart-card-head">
            <h3>Live activity</h3>
            <span>{connected ? 'Streaming' : 'Polling'}</span>
          </div>
          <div className="activity">
            {activity.length ? (
              activity.map((item) => (
                <div className="activity-item" key={`${item.id}-${item.at}`}>
                  <span className={`activity-dot ${item.severity}`} />
                  <div style={{ minWidth: 0 }}>
                    <b>{item.title}</b>
                    <span>{item.description}</span>
                  </div>
                  <time>{timeAgo(item.at)}</time>
                </div>
              ))
            ) : (
              <p className="small muted">No activity yet. Place an order or update inventory to see it stream in.</p>
            )}
          </div>
        </div>
      </div>

      {(analytics?.anomalies ?? []).length ? (
        <div className="chart-card" style={{ marginBottom: 16 }}>
          <div className="chart-card-head">
            <h3>Anomalies to review</h3>
            <span>{analytics.anomalies.length} detected</span>
          </div>
          {analytics.anomalies.map((anomaly, index) => (
            <div className={`anomaly ${anomaly.severity}`} key={`${anomaly.type}-${index}`}>
              <AlertTriangle size={16} style={{ marginTop: 2, color: anomaly.severity === 'critical' ? 'var(--rose)' : 'var(--amber)' }} />
              <div>
                <b>{anomaly.title}</b>
                <span>{anomaly.description}</span>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      <div className="admin-grid-2 equal" style={{ marginBottom: 16 }}>
        <div className="chart-card">
          <div className="chart-card-head">
            <h3>Top products</h3>
            <Link to="/admin/analytics" className="text-link" style={{ fontSize: 11 }}>
              Full analytics <ArrowUpRight size={12} />
            </Link>
          </div>
          {(analytics?.topProducts ?? []).length ? analytics.topProducts.map((product, index) => (
            <div className="row between" key={product.productId ?? index} style={{ padding: '9px 0', borderBottom: '1px solid var(--line)' }}>
              <div className="row gap-10">
                <span className="badge badge-new">{index + 1}</span>
                <div>
                  <b style={{ fontFamily: 'var(--font-head)', fontSize: 12.5 }}>{product.title}</b>
                  <div className="tiny muted">{product.quantity} sold</div>
                </div>
              </div>
              <b className="price" style={{ fontSize: 13 }}>{money(product.revenue)}</b>
            </div>
          )) : <p className="small muted">No sales in this window yet.</p>}
        </div>

        <div className="chart-card">
          <div className="chart-card-head">
            <h3>Queue depth</h3>
            <span>BullMQ</span>
          </div>
          {(overview?.queues ?? []).map((queue) => {
            const waiting = (queue.counts?.waiting ?? 0) + (queue.counts?.active ?? 0);
            return (
              <div className="row between" key={queue.name} style={{ padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
                <span className="small" style={{ fontWeight: 600 }}>{queue.name}</span>
                <span className="row gap-8">
                  <span className={`badge ${waiting > 10 ? 'badge-low' : 'badge-stock'}`}>{waiting} queued</span>
                  <span className="tiny muted">{queue.counts?.failed ?? 0} failed</span>
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="chart-card">
        <div className="chart-card-head">
          <h3>Recent orders</h3>
          <Link to="/admin/orders" className="text-link" style={{ fontSize: 11 }}>
            All orders <ArrowUpRight size={12} />
          </Link>
        </div>
        <div className="admin-table-wrap" style={{ border: 0 }}>
          <table className="admin-table">
            <thead>
              <tr>
                <th>Order</th>
                <th>Customer</th>
                <th>Status</th>
                <th>Total</th>
                <th>Placed</th>
              </tr>
            </thead>
            <tbody>
              {(analytics?.recentOrders ?? []).map((order) => (
                <tr key={order.id}>
                  <td><b style={{ fontFamily: 'var(--font-head)' }}>{order.orderNumber}</b></td>
                  <td className="muted">{order.email}</td>
                  <td><span className={`badge badge-${['paid', 'processing', 'shipped', 'delivered'].includes(order.status) ? 'paid' : order.status}`}>{statusLabel(order.status)}</span></td>
                  <td><b>{money(order.totalCents, order.currency)}</b></td>
                  <td className="muted tiny">{dateTime(order.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
