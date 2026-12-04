import { useEffect, useState } from 'react';
import { Activity, AlertTriangle, Database, ExternalLink, Gauge, RefreshCcw, ShieldCheck } from 'lucide-react';
import { AdminApi } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { dateTime } from '../../lib/format';

export default function AdminSettings() {
  const { toast } = useToast();
  const [queues, setQueues] = useState([]);
  const [reconcile, setReconcile] = useState(null);
  const [audit, setAudit] = useState([]);
  const [loading, setLoading] = useState(true);
  const [store, setStore] = useState({
    name: 'tobzshop',
    supportEmail: 'support@tobzshop.test',
    currency: 'USD',
    freeShipping: '75',
    taxRate: '7.5',
  });

  const load = () => {
    setLoading(true);
    Promise.allSettled([
      AdminApi.queues().then(setQueues),
      AdminApi.reconcile().then(setReconcile),
      AdminApi.audit({ limit: 20 }).then((data) => setAudit(data?.items ?? [])),
    ]).finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = (event) => {
    event.preventDefault();
    toast({ title: 'Settings saved', description: 'These values are stored in environment config in production.', status: 'success' });
  };

  return (
    <div>
      <div className="admin-page-head">
        <div>
          <h1>Settings & observability</h1>
          <p>Store rules, queue health, reconciliation and the before/after audit trail.</p>
        </div>
        <button className="btn btn-secondary btn-sm" onClick={load}><RefreshCcw size={13} /> Refresh</button>
      </div>

      <div className="admin-grid-2 equal" style={{ marginBottom: 16 }}>
        <div className="chart-card">
          <div className="chart-card-head"><h3>Store settings</h3><span>environment-backed</span></div>
          <form className="form-grid" onSubmit={save}>
            <div className="field"><label className="label">Store name</label><input className="input" value={store.name} onChange={(event) => setStore((current) => ({ ...current, name: event.target.value }))} /></div>
            <div className="field"><label className="label">Support email</label><input className="input" value={store.supportEmail} onChange={(event) => setStore((current) => ({ ...current, supportEmail: event.target.value }))} /></div>
            <div className="form-grid form-grid-2">
              <div className="field"><label className="label">Currency</label><input className="input" value={store.currency} onChange={(event) => setStore((current) => ({ ...current, currency: event.target.value }))} /></div>
              <div className="field"><label className="label">Free shipping threshold ($)</label><input className="input" value={store.freeShipping} onChange={(event) => setStore((current) => ({ ...current, freeShipping: event.target.value }))} /></div>
            </div>
            <div className="field"><label className="label">Tax rate (%)</label><input className="input" value={store.taxRate} onChange={(event) => setStore((current) => ({ ...current, taxRate: event.target.value }))} /></div>
            <button className="btn btn-primary btn-sm" type="submit">Save settings</button>
          </form>
        </div>

        <div className="chart-card">
          <div className="chart-card-head"><h3>Queue health</h3><span>BullMQ · Redis</span></div>
          {loading ? <p className="small muted">Loading queues…</p> : queues.map((queue) => (
            <div key={queue.name} style={{ padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
              <div className="row between">
                <b style={{ fontFamily: 'var(--font-head)', fontSize: 12.5 }}>{queue.name}</b>
                <span className="row gap-6">
                  <span className="badge badge-stock">{queue.counts?.active ?? 0} active</span>
                  <span className="badge">{queue.counts?.waiting ?? 0} waiting</span>
                  <span className={`badge ${queue.counts?.failed ? 'badge-cancelled' : ''}`}>{queue.counts?.failed ?? 0} failed</span>
                </span>
              </div>
            </div>
          ))}
          <div className="row gap-8" style={{ marginTop: 12 }}>
            <a className="btn btn-secondary btn-sm" href="/api/metrics" target="_blank" rel="noreferrer"><Gauge size={13} /> Metrics JSON</a>
            <a className="btn btn-ghost btn-sm" href="/api/health" target="_blank" rel="noreferrer"><Activity size={13} /> Health</a>
            <a className="btn btn-ghost btn-sm" href="/api/docs" target="_blank" rel="noreferrer"><ExternalLink size={13} /> API docs</a>
          </div>
        </div>
      </div>

      <div className="chart-card" style={{ marginBottom: 16 }}>
        <div className="chart-card-head"><h3>Payment reconciliation</h3><span>automated checks</span></div>
        {loading ? <p className="small muted">Running reconciliation…</p> : (
          <div className="grid-3">
            <div className="kpi-card" style={{ boxShadow: 'none' }}>
              <span className="kpi-icon"><AlertTriangle size={16} /></span>
              <div className="label">Stalled intents</div>
              <div className="value">{reconcile?.stalledIntents?.length ?? 0}</div>
            </div>
            <div className="kpi-card" style={{ boxShadow: 'none' }}>
              <span className="kpi-icon"><Database size={16} /></span>
              <div className="label">Paid without payment</div>
              <div className="value">{reconcile?.paidOrdersWithoutPayment?.length ?? 0}</div>
            </div>
            <div className="kpi-card" style={{ boxShadow: 'none' }}>
              <span className="kpi-icon"><ShieldCheck size={16} /></span>
              <div className="label">Failed webhooks</div>
              <div className="value">{reconcile?.failedWebhooks?.length ?? 0}</div>
            </div>
          </div>
        )}
      </div>

      <div className="chart-card">
        <div className="chart-card-head"><h3>Audit trail</h3><span>before / after</span></div>
        <div className="admin-table-wrap" style={{ border: 0 }}>
          <table className="admin-table">
            <thead><tr><th>When</th><th>Action</th><th>Entity</th><th>Actor</th><th>Changes</th></tr></thead>
            <tbody>
              {audit.length ? audit.map((entry) => (
                <tr key={entry.id}>
                  <td className="tiny muted">{dateTime(entry.createdAt)}</td>
                  <td><span className="badge badge-new">{entry.action}</span></td>
                  <td className="small">{entry.entityType}{entry.entityId ? ` · ${entry.entityId.slice(0, 8)}` : ''}</td>
                  <td className="tiny muted">{entry.actorEmail ?? entry.actorId?.slice(0, 8) ?? 'system'}</td>
                  <td className="tiny muted" style={{ maxWidth: 280 }}>
                    {entry.before || entry.after
                      ? `${entry.before ? 'before ' : ''}${entry.after ? '→ after' : ''}`
                      : '—'}
                  </td>
                </tr>
              )) : <tr><td colSpan={5} className="muted" style={{ padding: 24, textAlign: 'center' }}>No audit entries yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
