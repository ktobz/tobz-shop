import { useEffect, useState } from 'react';
import { AlertTriangle, RefreshCcw, Search } from 'lucide-react';
import AreaChart from '../../components/AreaChart';
import { AdminApi } from '../../lib/api';
import { money } from '../../lib/format';

const RANGES = [
  ['7d', '7 days'],
  ['30d', '30 days'],
  ['90d', '90 days'],
];

export default function AdminAnalytics() {
  const [range, setRange] = useState('30d');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = () => {
    setLoading(true);
    setError(null);
    AdminApi.analytics(range)
      .then(setData)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range]);

  if (loading) {
    return (
      <div>
        <div className="skeleton" style={{ height: 32, width: 240, marginBottom: 18 }} />
        <div className="kpi-grid">
          {Array.from({ length: 4 }).map((_, index) => <div className="skeleton" key={index} style={{ height: 110, borderRadius: 16 }} />)}
        </div>
        <div className="skeleton" style={{ height: 340, borderRadius: 16 }} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="empty-state">
        <h3>Analytics unavailable</h3>
        <p>{error}</p>
        <button className="btn btn-primary" onClick={load}>Retry</button>
      </div>
    );
  }

  const kpis = data?.kpis ?? {};
  const series = (data?.revenueSeries ?? []).map((row) => ({ date: row.date.slice(5), revenue: row.revenueCents / 100, orders: row.orders }));
  const funnel = data?.funnel ?? {};
  const funnelMax = Math.max(funnel.carts ?? 0, 1);
  const funnelSteps = [
    ['Carts', funnel.carts ?? 0],
    ['Orders', funnel.orders ?? 0],
    ['Paid', funnel.paid ?? 0],
    ['Shipped', funnel.shipped ?? 0],
    ['Delivered', funnel.delivered ?? 0],
  ];

  return (
    <div>
      <div className="admin-page-head">
        <div>
          <h1>Analytics & intelligence</h1>
          <p>Funnel, cohorts, forecasting and anomaly detection.</p>
        </div>
        <div className="row gap-8">
          <div className="row gap-4">
            {RANGES.map(([value, label]) => (
              <button
                key={value}
                className={`btn btn-sm ${range === value ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setRange(value)}
              >
                {label}
              </button>
            ))}
          </div>
          <button className="btn btn-secondary btn-sm" onClick={load}><RefreshCcw size={13} /> Refresh</button>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card"><div className="label">Revenue</div><div className="value">{money(kpis.revenueCents ?? 0)}</div></div>
        <div className="kpi-card"><div className="label">Orders</div><div className="value">{kpis.orders ?? 0}</div></div>
        <div className="kpi-card"><div className="label">AOV</div><div className="value">{money(kpis.aovCents ?? 0)}</div></div>
        <div className="kpi-card"><div className="label">Payment success</div><div className="value">{kpis.paymentSuccessRate ?? 0}%</div></div>
      </div>

      <div className="chart-card" style={{ marginBottom: 16 }}>
        <div className="chart-card-head">
          <h3>Revenue trend</h3>
          <span>{range}</span>
        </div>
        <AreaChart
          data={series}
          xKey="date"
          yKey="revenue"
          height={320}
          color="#1D4ED8"
          formatValue={(value) => money(value * 100)}
        />
      </div>

      <div className="admin-grid-2 equal" style={{ marginBottom: 16 }}>
        <div className="chart-card">
          <div className="chart-card-head"><h3>Conversion funnel</h3><span>{range}</span></div>
          {funnelSteps.map(([label, value]) => (
            <div className="funnel-row" key={label}>
              <span className="funnel-label">{label}</span>
              <span className="funnel-track"><span style={{ width: `${Math.min(100, (value / funnelMax) * 100)}%` }} /></span>
              <span className="funnel-value">{value}</span>
            </div>
          ))}
          <p className="tiny muted" style={{ marginTop: 8 }}>
            Cart→order {funnel.carts ? Math.round(((funnel.orders ?? 0) / funnel.carts) * 100) : 0}% · Order→paid {funnel.orders ? Math.round(((funnel.paid ?? 0) / funnel.orders) * 100) : 0}%
          </p>
        </div>

        <div className="chart-card">
          <div className="chart-card-head"><h3>Anomaly detection</h3><span>rolling 7d</span></div>
          {(data?.anomalies ?? []).length ? data.anomalies.map((anomaly, index) => (
            <div className={`anomaly ${anomaly.severity}`} key={`${anomaly.type}-${index}`}>
              <AlertTriangle size={16} style={{ marginTop: 2, color: anomaly.severity === 'critical' ? 'var(--rose)' : 'var(--amber)' }} />
              <div><b>{anomaly.title}</b><span>{anomaly.description}</span></div>
            </div>
          )) : <p className="small muted">No anomalies detected in this window.</p>}
        </div>
      </div>

      <div className="admin-grid-2 equal" style={{ marginBottom: 16 }}>
        <div className="chart-card">
          <div className="chart-card-head"><h3>Top products</h3><span>by revenue</span></div>
          <table className="admin-table" style={{ minWidth: 0 }}>
            <thead><tr><th>Product</th><th>Units</th><th>Revenue</th></tr></thead>
            <tbody>
              {(data?.topProducts ?? []).map((product, index) => (
                <tr key={product.productId ?? index}>
                  <td>{product.title}</td>
                  <td>{product.quantity}</td>
                  <td><b>{money(product.revenue)}</b></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="chart-card">
          <div className="chart-card-head"><h3>Demand forecast</h3><span>next 7 days</span></div>
          <AreaChart
            data={(data?.forecast ?? []).map((row) => ({ date: row.date.slice(5), revenue: row.revenueCents / 100 }))}
            xKey="date"
            yKey="revenue"
            height={220}
            color="#0D9488"
            formatValue={(value) => money(value * 100)}
          />
        </div>
      </div>

      <div className="admin-grid-2 equal">
        <div className="chart-card">
          <div className="chart-card-head"><h3>Monthly cohorts</h3><span>last 6 months</span></div>
          <table className="cohort-table">
            <thead><tr><th>Cohort</th><th>Customers</th><th>Orders</th><th>Revenue</th></tr></thead>
            <tbody>
              {(data?.cohorts ?? []).map((cohort) => (
                <tr key={cohort.cohort}>
                  <td>{cohort.cohort}</td>
                  <td>{cohort.customers}</td>
                  <td>{cohort.orders}</td>
                  <td>{money(cohort.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="chart-card">
          <div className="chart-card-head"><h3>Zero-result searches</h3><span>demand signals</span></div>
          {(data?.search?.zeroResults ?? []).length ? data.search.zeroResults.map((term) => (
            <div className="row between" key={term.term} style={{ padding: '7px 0', borderBottom: '1px solid var(--line)' }}>
              <span className="row gap-8 small"><Search size={13} /> “{term.term}”</span>
              <span className="badge badge-low">{term.count}×</span>
            </div>
          )) : <p className="small muted">No zero-result searches yet. Good sign.</p>}
        </div>
      </div>
    </div>
  );
}
