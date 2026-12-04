import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, Pencil, Plus, Search, Trash2, Undo2, X } from 'lucide-react';
import { AdminApi, CatalogApi } from '../../lib/api';
import { useToast } from '../../context/ToastContext';
import { useDebounced } from '../../hooks';
import { money } from '../../lib/format';

const STATUSES = ['draft', 'active', 'archived'];

export default function AdminProducts() {
  const { toast } = useToast();
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState({ items: [], meta: { total: 0, pages: 1, page: 1 } });
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounced(search, 320);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState([]);
  const [bulkPrice, setBulkPrice] = useState('');
  const [bulkStatus, setBulkStatus] = useState('');
  const [preview, setPreview] = useState(null);
  const [auditId, setAuditId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(params.get('new') === '1');
  const [form, setForm] = useState({
    title: '',
    brand: '',
    description: '',
    price: '',
    compareAt: '',
    categoryId: '',
    status: 'active',
    quantity: '10',
    imageUrl: '',
    isFeatured: false,
  });

  const load = () => {
    setLoading(true);
    AdminApi.products({ page, limit: 20, q: debouncedSearch || undefined })
      .then((result) => setData(result ?? { items: [], meta: {} }))
      .catch((error) => toast({ title: 'Could not load products', description: error.message, status: 'error' }))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, debouncedSearch]);

  useEffect(() => {
    CatalogApi.categories()
      .then((items) => setCategories(items ?? []))
      .catch(() => setCategories([]));
  }, []);

  useEffect(() => {
    if (params.get('new') === '1') setCreating(true);
  }, [params]);

  const toggle = (id) => {
    setSelected((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  };

  const allSelected = data.items.length > 0 && selected.length === data.items.length;

  const buildBulkItems = () =>
    selected.map((id) => ({
      id,
      ...(bulkPrice ? { priceCents: Math.round(Number(bulkPrice) * 100) } : {}),
      ...(bulkStatus ? { status: bulkStatus } : {}),
    }));

  const previewBulk = async () => {
    if (!selected.length) return;
    setBusy(true);
    try {
      const result = await AdminApi.bulkProducts({ mode: 'preview', items: buildBulkItems() });
      setPreview(result.changes ?? []);
    } catch (error) {
      toast({ title: 'Preview failed', description: error.message, status: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const applyBulk = async () => {
    if (!selected.length) return;
    setBusy(true);
    try {
      const result = await AdminApi.bulkProducts({ mode: 'apply', items: buildBulkItems() });
      setAuditId(result.auditId);
      setPreview(null);
      setSelected([]);
      setBulkPrice('');
      setBulkStatus('');
      toast({
        title: 'Bulk update applied',
        description: `${result.changes?.length ?? 0} products updated. Undo is available for this session.`,
        status: 'success',
      });
      load();
    } catch (error) {
      toast({ title: 'Bulk update failed', description: error.message, status: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const undo = async () => {
    if (!auditId) return;
    setBusy(true);
    try {
      await AdminApi.undoBulk(auditId);
      setAuditId(null);
      toast({ title: 'Bulk update undone', status: 'info' });
      load();
    } catch (error) {
      toast({ title: 'Undo failed', description: error.message, status: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (product) => {
    if (!window.confirm(`Delete “${product.title}”? This cannot be undone.`)) return;
    try {
      await AdminApi.deleteProduct(product.id);
      toast({ title: 'Product deleted', status: 'info' });
      load();
    } catch (error) {
      toast({ title: 'Delete failed', description: error.message, status: 'error' });
    }
  };

  const create = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      await AdminApi.createProduct({
        title: form.title,
        brand: form.brand || undefined,
        description: form.description,
        priceCents: Math.round(Number(form.price) * 100),
        compareAtPriceCents: form.compareAt ? Math.round(Number(form.compareAt) * 100) : undefined,
        categoryId: form.categoryId || undefined,
        status: form.status,
        isFeatured: form.isFeatured,
        currency: 'USD',
        images: form.imageUrl ? [{ url: form.imageUrl, alt: form.title, isPrimary: true }] : [],
        variants: [
          {
            sku: `TBZ-${Date.now().toString(36).toUpperCase()}`,
            title: 'Default',
            quantity: Math.max(0, Number(form.quantity) || 0),
            lowStockThreshold: 5,
            isActive: true,
          },
        ],
      });
      toast({ title: 'Product created', status: 'success' });
      setCreating(false);
      setParams({}, { replace: true });
      setForm({ title: '', brand: '', description: '', price: '', compareAt: '', categoryId: '', status: 'active', quantity: '10', imageUrl: '', isFeatured: false });
      load();
    } catch (error) {
      toast({ title: 'Could not create product', description: error.message, status: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const meta = data.meta ?? {};
  const pages = meta.pages ?? 1;

  const totalStock = useMemo(
    () => data.items.reduce((sum, product) => sum + (product.available ?? 0), 0),
    [data.items],
  );

  return (
    <div>
      <div className="admin-page-head">
        <div>
          <h1>Products</h1>
          <p>{meta.total ?? 0} products · {totalStock} units available across this page.</p>
        </div>
        <div className="row gap-8">
          {auditId ? (
            <button className="btn btn-secondary btn-sm" onClick={undo} disabled={busy}>
              <Undo2 size={13} /> Undo last bulk update
            </button>
          ) : null}
          <button className="btn btn-primary btn-sm" onClick={() => setCreating(true)}>
            <Plus size={14} /> New product
          </button>
        </div>
      </div>

      <div className="admin-toolbar">
        <div className="row gap-8" style={{ position: 'relative' }}>
          <Search size={15} style={{ position: 'absolute', left: 10, color: 'var(--muted)' }} />
          <input
            className="input"
            style={{ paddingLeft: 32 }}
            placeholder="Search products or SKU…"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </div>
        <div className="spacer" />
        <span className="tiny muted">Page {meta.page ?? 1} of {pages}</span>
      </div>

      {selected.length ? (
        <div className="bulk-bar">
          <b>{selected.length} selected</b>
          <input
            className="inline-price"
            placeholder="New price"
            inputMode="decimal"
            value={bulkPrice}
            onChange={(event) => setBulkPrice(event.target.value)}
          />
          <select className="status-select" value={bulkStatus} onChange={(event) => setBulkStatus(event.target.value)}>
            <option value="">Keep status</option>
            {STATUSES.map((status) => (
              <option key={status} value={status}>{status}</option>
            ))}
          </select>
          <button className="btn btn-secondary btn-sm" onClick={previewBulk} disabled={busy}>
            Preview
          </button>
          <button className="btn btn-primary btn-sm" onClick={applyBulk} disabled={busy || (!bulkPrice && !bulkStatus)}>
            Apply
          </button>
          <button className="btn btn-ghost btn-sm" style={{ color: '#cbd5e1' }} onClick={() => setSelected([])}>
            Clear
          </button>
        </div>
      ) : null}

      {preview ? (
        <div className="chart-card" style={{ marginBottom: 14 }}>
          <div className="chart-card-head">
            <h3>Preview changes</h3>
            <button className="icon-btn" onClick={() => setPreview(null)} aria-label="Close preview"><X size={16} /></button>
          </div>
          <div className="admin-table-wrap" style={{ border: 0 }}>
            <table className="admin-table">
              <thead>
                <tr><th>Product</th><th>Price before</th><th>Price after</th><th>Status before</th><th>Status after</th></tr>
              </thead>
              <tbody>
                {preview.map((row) => (
                  <tr key={row.id}>
                    <td><b style={{ fontFamily: 'var(--font-head)' }}>{row.title ?? row.id.slice(0, 8)}</b></td>
                    <td className="muted">{row.before ? money(row.before.priceCents) : '—'}</td>
                    <td><b>{row.after ? money(row.after.priceCents) : '—'}</b></td>
                    <td className="muted">{row.before?.status ?? '—'}</td>
                    <td>{row.after?.status ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th style={{ width: 36 }}>
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={() => setSelected(allSelected ? [] : data.items.map((item) => item.id))}
                  aria-label="Select all"
                />
              </th>
              <th>Product</th>
              <th>Status</th>
              <th>Price</th>
              <th>Stock</th>
              <th>Rating</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7} className="muted" style={{ padding: 30, textAlign: 'center' }}>Loading products…</td></tr>
            ) : data.items.length ? data.items.map((product) => (
              <tr key={product.id}>
                <td>
                  <input
                    type="checkbox"
                    checked={selected.includes(product.id)}
                    onChange={() => toggle(product.id)}
                    aria-label={`Select ${product.title}`}
                  />
                </td>
                <td>
                  <div className="product-cell">
                    {product.images?.[0]?.url ? <img src={product.images[0].url} alt="" /> : null}
                    <div>
                      <b>{product.title}</b>
                      <span>{product.brand ?? '—'} · {product.variants?.[0]?.sku ?? product.slug}</span>
                    </div>
                  </div>
                </td>
                <td>
                  <span className={`badge ${product.badges?.includes('SALE') ? 'badge-sale' : 'badge-stock'}`}>
                    {product.status ?? (product.inStock ? 'active' : 'out of stock')}
                  </span>
                </td>
                <td><b>{money(product.priceCents, product.currency)}</b></td>
                <td>
                  <span className={`badge ${product.available === 0 ? 'badge-out' : product.lowStock ? 'badge-low' : 'badge-stock'}`}>
                    {product.available ?? 0} left
                  </span>
                </td>
                <td className="muted">{Number(product.ratingAvg ?? 0).toFixed(1)} ({product.ratingCount ?? 0})</td>
                <td>
                  <div className="row gap-4">
                    <a className="icon-btn" style={{ width: 30, height: 30 }} href={`/product/${product.slug}`} target="_blank" rel="noreferrer" aria-label="View product">
                      <Pencil size={14} />
                    </a>
                    <button className="icon-btn" style={{ width: 30, height: 30, color: 'var(--rose)' }} onClick={() => remove(product)} aria-label="Delete product">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </td>
              </tr>
            )) : (
              <tr><td colSpan={7} className="muted" style={{ padding: 30, textAlign: 'center' }}>No products match that search.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="pagination">
        <button className="page-btn" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>‹</button>
        <span className="small muted">Page {meta.page ?? 1} of {pages}</span>
        <button className="page-btn" disabled={page >= pages} onClick={() => setPage((current) => current + 1)}>›</button>
      </div>

      {creating ? (
        <div className="modal-backdrop" onClick={() => setCreating(false)} role="presentation">
          <div className="modal" style={{ width: 'min(720px, 100%)', padding: 28 }} onClick={(event) => event.stopPropagation()} role="dialog" aria-label="Create product">
            <div className="row between" style={{ marginBottom: 16 }}>
              <div>
                <span className="eyebrow">Catalog</span>
                <h2 style={{ fontSize: 24, marginTop: 4 }}>Create a product</h2>
              </div>
              <button className="icon-btn" onClick={() => setCreating(false)} aria-label="Close"><X size={18} /></button>
            </div>
            <form className="form-grid" onSubmit={create}>
              <div className="form-grid form-grid-2">
                <div className="field">
                  <label className="label">Title</label>
                  <input className="input" value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} required />
                </div>
                <div className="field">
                  <label className="label">Brand</label>
                  <input className="input" value={form.brand} onChange={(event) => setForm((current) => ({ ...current, brand: event.target.value }))} />
                </div>
              </div>
              <div className="form-grid form-grid-2">
                <div className="field">
                  <label className="label">Price (USD)</label>
                  <input className="input" inputMode="decimal" value={form.price} onChange={(event) => setForm((current) => ({ ...current, price: event.target.value }))} required />
                </div>
                <div className="field">
                  <label className="label">Compare at (optional)</label>
                  <input className="input" inputMode="decimal" value={form.compareAt} onChange={(event) => setForm((current) => ({ ...current, compareAt: event.target.value }))} />
                </div>
              </div>
              <div className="form-grid form-grid-2">
                <div className="field">
                  <label className="label">Category</label>
                  <select className="select" value={form.categoryId} onChange={(event) => setForm((current) => ({ ...current, categoryId: event.target.value }))}>
                    <option value="">Uncategorised</option>
                    {categories.map((category) => (
                      <option key={category.id} value={category.id}>{category.name}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label className="label">Status</label>
                  <select className="select" value={form.status} onChange={(event) => setForm((current) => ({ ...current, status: event.target.value }))}>
                    {STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}
                  </select>
                </div>
              </div>
              <div className="field">
                <label className="label">Description</label>
                <textarea className="textarea" value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} />
              </div>
              <div className="form-grid form-grid-2">
                <div className="field">
                  <label className="label">Image URL</label>
                  <input className="input" value={form.imageUrl} onChange={(event) => setForm((current) => ({ ...current, imageUrl: event.target.value }))} placeholder="https://…" />
                </div>
                <div className="field">
                  <label className="label">Opening stock</label>
                  <input className="input" inputMode="numeric" value={form.quantity} onChange={(event) => setForm((current) => ({ ...current, quantity: event.target.value }))} />
                </div>
              </div>
              <label className="check">
                <input type="checkbox" checked={form.isFeatured} onChange={(event) => setForm((current) => ({ ...current, isFeatured: event.target.checked }))} />
                Feature this product on the homepage
              </label>
              <div className="row gap-8" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setCreating(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  <Check size={15} /> {busy ? 'Creating…' : 'Create product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
