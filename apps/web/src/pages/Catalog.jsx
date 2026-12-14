import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, SlidersHorizontal, X } from 'lucide-react';
import ProductCard from '../components/ProductCard';
import { ProductGridSkeleton } from '../components/Skeletons';
import { CatalogApi } from '../lib/api';
import { demoCategories, demoFacets, demoProducts } from '../lib/demo';

const SORT_OPTIONS = [
  ['featured', 'Featured'],
  ['newest', 'Newest'],
  ['popular', 'Best selling'],
  ['price_asc', 'Price: low to high'],
  ['price_desc', 'Price: high to low'],
  ['rating', 'Top rated'],
];

function toArray(value) {
  return value ? value.split(',').filter(Boolean) : [];
}

export default function Catalog() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [categories, setCategories] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [mobileFilters, setMobileFilters] = useState(false);
  const [minInput, setMinInput] = useState('');
  const [maxInput, setMaxInput] = useState('');

  const params = useMemo(() => {
    const raw = Object.fromEntries(searchParams.entries());
    return {
      q: raw.q ?? '',
      category: raw.category ?? '',
      sort: raw.sort ?? 'featured',
      page: Number(raw.page ?? 1) || 1,
      colors: toArray(raw.colors),
      sizes: toArray(raw.sizes),
      minPrice: raw.minPrice ?? '',
      maxPrice: raw.maxPrice ?? '',
      rating: raw.rating ?? '',
      inStock: raw.inStock === 'true',
      onSale: raw.onSale === 'true',
      featured: raw.featured === 'true',
    };
  }, [searchParams]);

  const update = useCallback(
    (patch, { resetPage = true } = {}) => {
      const next = new URLSearchParams(searchParams);
      for (const [key, value] of Object.entries(patch)) {
        if (value === '' || value === null || value === undefined || value === false) {
          next.delete(key);
        } else if (Array.isArray(value)) {
          if (value.length) next.set(key, value.join(','));
          else next.delete(key);
        } else {
          next.set(key, String(value));
        }
      }
      if (resetPage) next.delete('page');
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const toggleArray = (key, value) => {
    const current = params[key] ?? [];
    const next = current.includes(value)
      ? current.filter((item) => item !== value)
      : [...current, value];
    update({ [key]: next });
  };

  useEffect(() => {
    CatalogApi.categories()
      .then((items) => setCategories(Array.isArray(items) ? items : demoCategories))
      .catch(() => setCategories(demoCategories));
  }, []);

  useEffect(() => {
    setMinInput(params.minPrice ? String(Number(params.minPrice) / 100) : '');
    setMaxInput(params.maxPrice ? String(Number(params.maxPrice) / 100) : '');
  }, [params.minPrice, params.maxPrice]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    CatalogApi.list({
      page: params.page,
      limit: 24,
      sort: params.sort,
      q: params.q || undefined,
      category: params.category || undefined,
      colors: params.colors,
      sizes: params.sizes,
      minPrice: params.minPrice || undefined,
      maxPrice: params.maxPrice || undefined,
      rating: params.rating || undefined,
      inStock: params.inStock || undefined,
      onSale: params.onSale || undefined,
      featured: params.featured || undefined,
    })
      .then((result) => {
        if (active) setData(result);
      })
      .catch((err) => {
        if (!active) return;
        let items = demoProducts;
        if (params.q) {
          const term = params.q.toLowerCase();
          items = items.filter(
            (item) =>
              item.title.toLowerCase().includes(term) ||
              (item.brand ?? '').toLowerCase().includes(term),
          );
        }
        if (params.onSale) items = items.filter((item) => item.onSale);
        if (params.inStock) items = items.filter((item) => item.inStock);
        setData({
          items,
          meta: { total: items.length, page: 1, limit: 24, pages: 1 },
          facets: demoFacets,
        });
        setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [params]);

  const facets = data?.facets ?? demoFacets;
  const items = data?.items ?? [];
  const meta = data?.meta ?? { total: 0, page: 1, pages: 1 };
  const activeCategory = categories.find((category) => category.slug === params.category);

  const applyPrice = () => {
    update({
      minPrice: minInput ? String(Math.max(0, Math.round(Number(minInput) * 100))) : '',
      maxPrice: maxInput ? String(Math.max(0, Math.round(Number(maxInput) * 100))) : '',
    });
  };

  const clearAll = () => {
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  const chips = [];
  if (params.q) chips.push({ key: 'q', label: `Search: ${params.q}` });
  if (activeCategory) chips.push({ key: 'category', label: activeCategory.name });
  params.colors.forEach((value) => chips.push({ key: `colors:${value}`, label: value }));
  params.sizes.forEach((value) => chips.push({ key: `sizes:${value}`, label: `Size ${value}` }));
  if (params.rating) chips.push({ key: 'rating', label: `${params.rating}★ & up` });
  if (params.minPrice || params.maxPrice) {
    const min = params.minPrice ? `$${Number(params.minPrice) / 100}` : '$0';
    const max = params.maxPrice ? `$${Number(params.maxPrice) / 100}` : 'any';
    chips.push({ key: 'price', label: `Price ${min}–${max}` });
  }
  if (params.inStock) chips.push({ key: 'inStock', label: 'In stock' });
  if (params.onSale) chips.push({ key: 'onSale', label: 'On sale' });

  const removeChip = (chip) => {
    if (chip.key.startsWith('colors:')) toggleArray('colors', chip.key.split(':')[1]);
    else if (chip.key.startsWith('sizes:')) toggleArray('sizes', chip.key.split(':')[1]);
    else if (chip.key === 'price') update({ minPrice: '', maxPrice: '' });
    else update({ [chip.key]: '' });
  };

  const pages = [];
  const totalPages = meta.pages ?? 1;
  for (let index = 1; index <= totalPages; index += 1) {
    if (totalPages <= 7 || index === 1 || index === totalPages || Math.abs(index - params.page) <= 1) {
      pages.push(index);
    } else if (pages[pages.length - 1] !== '…') {
      pages.push('…');
    }
  }

  return (
    <div>
      <div className="page-head">
        <div className="container">
          <nav className="crumbs" aria-label="Breadcrumb">
            <Link to="/">Home</Link>
            <span>/</span>
            <Link to="/catalog">Shop</Link>
            {activeCategory ? (
              <>
                <span>/</span>
                <span>{activeCategory.name}</span>
              </>
            ) : null}
          </nav>
          <h1 className="page-title">
            {params.q
              ? `Results for “${params.q}”`
              : activeCategory?.name ?? 'The full collection'}
          </h1>
          <p className="section-sub" style={{ marginTop: 8 }}>
            {activeCategory?.description ??
              'Considered essentials across audio, wearables, workspace, home and accessories. Filter, sort and find your next everyday favourite.'}
          </p>
        </div>
      </div>

      <div className="container catalog-layout">
        {mobileFilters ? <div className="filter-backdrop" onClick={() => setMobileFilters(false)} /> : null}
        <aside className={`filters ${mobileFilters ? 'open' : ''}`} aria-label="Filters">
          <div className="row between" style={{ paddingTop: 14 }}>
            <strong style={{ fontFamily: 'var(--font-head)', fontSize: 14 }}>Filters</strong>
            <div className="row gap-8">
              <button type="button" className="text-link" style={{ background: 'none', border: 0, cursor: 'pointer' }} onClick={clearAll}>
                Clear all
              </button>
              <button type="button" className="icon-btn mobile-filter-btn" onClick={() => setMobileFilters(false)} aria-label="Close filters">
                <X size={18} />
              </button>
            </div>
          </div>

          <div className="filter-group">
            <div className="filter-title">Category</div>
            <label className="filter-option">
              <input
                type="radio"
                name="category"
                checked={!params.category}
                onChange={() => update({ category: '' })}
              />
              All products
            </label>
            {categories.map((category) => (
              <label className="filter-option" key={category.id}>
                <input
                  type="radio"
                  name="category"
                  checked={params.category === category.slug}
                  onChange={() => update({ category: category.slug })}
                />
                {category.name}
                <span className="count">{category.productCount ?? 0}</span>
              </label>
            ))}
          </div>

          <div className="filter-group">
            <div className="filter-title">Price</div>
            <div className="price-range">
              <input
                className="input"
                inputMode="decimal"
                placeholder="Min"
                value={minInput}
                onChange={(event) => setMinInput(event.target.value)}
                aria-label="Minimum price"
              />
              <span className="muted tiny">to</span>
              <input
                className="input"
                inputMode="decimal"
                placeholder="Max"
                value={maxInput}
                onChange={(event) => setMaxInput(event.target.value)}
                aria-label="Maximum price"
              />
            </div>
            <button type="button" className="btn btn-secondary btn-sm price-apply" onClick={applyPrice}>
              Apply price
            </button>
            <div className="helper" style={{ marginTop: 6 }}>
              Range in catalog: ${(facets.priceRange.minCents / 100).toFixed(0)} – $
              {(facets.priceRange.maxCents / 100).toFixed(0)}
            </div>
          </div>

          {facets.colors?.length ? (
            <div className="filter-group">
              <div className="filter-title">Colour</div>
              {facets.colors.map((color) => (
                <label className="filter-option" key={color.name}>
                  <input
                    type="checkbox"
                    checked={params.colors.includes(color.name)}
                    onChange={() => toggleArray('colors', color.name)}
                  />
                  <span className="filter-swatch" style={{ background: color.hex ?? '#ddd' }} />
                  {color.name}
                </label>
              ))}
            </div>
          ) : null}

          {facets.sizes?.length ? (
            <div className="filter-group">
              <div className="filter-title">Size</div>
              <div className="size-grid">
                {facets.sizes.map((size) => (
                  <button
                    key={size}
                    type="button"
                    className={`size-btn ${params.sizes.includes(size) ? 'active' : ''}`}
                    onClick={() => toggleArray('sizes', size)}
                  >
                    {size}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="filter-group">
            <div className="filter-title">Rating</div>
            {['4', '3'].map((rating) => (
              <label className="filter-option" key={rating}>
                <input
                  type="radio"
                  name="rating"
                  checked={params.rating === rating}
                  onChange={() => update({ rating })}
                />
                {rating}★ & up
              </label>
            ))}
            {params.rating ? (
              <button
                type="button"
                className="text-link"
                style={{ background: 'none', border: 0, cursor: 'pointer', fontSize: 12, marginTop: 6 }}
                onClick={() => update({ rating: '' })}
              >
                Reset rating
              </button>
            ) : null}
          </div>

          <div className="filter-group">
            <div className="filter-title">Availability</div>
            <label className="filter-option">
              <input
                type="checkbox"
                checked={params.inStock}
                onChange={() => update({ inStock: !params.inStock })}
              />
              In stock only
            </label>
            <label className="filter-option">
              <input
                type="checkbox"
                checked={params.onSale}
                onChange={() => update({ onSale: !params.onSale })}
              />
              On sale
            </label>
          </div>
        </aside>

        <div>
          <div className="catalog-toolbar">
            <div className="result-count">
              {loading ? 'Loading products…' : <><b>{meta.total}</b> products{activeCategory ? ` in ${activeCategory.name}` : ''}</>}
            </div>
            <div className="row gap-8">
              <button
                type="button"
                className="btn btn-secondary btn-sm mobile-filter-btn"
                onClick={() => setMobileFilters(true)}
              >
                <SlidersHorizontal size={14} /> Filters
              </button>
              <label className="row gap-8 small muted">
                Sort
                <select
                  className="sort-select"
                  value={params.sort}
                  onChange={(event) => update({ sort: event.target.value })}
                  aria-label="Sort products"
                >
                  {SORT_OPTIONS.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {chips.length ? (
            <div className="active-chips">
              {chips.map((chip) => (
                <span className="active-chip" key={chip.key}>
                  {chip.label}
                  <button type="button" onClick={() => removeChip(chip)} aria-label={`Remove ${chip.label}`}>
                    <X size={11} />
                  </button>
                </span>
              ))}
              <button type="button" className="text-link" style={{ background: 'none', border: 0, cursor: 'pointer', fontSize: 12 }} onClick={clearAll}>
                Clear all
              </button>
            </div>
          ) : null}

          {error ? (
            <div className="pill" style={{ marginBottom: 16, background: 'var(--amber-050)', borderColor: 'rgba(180,83,9,.2)', color: 'var(--amber)' }}>
              Showing a preview catalogue — {error}
            </div>
          ) : null}

          {loading ? (
            <ProductGridSkeleton count={9} />
          ) : items.length ? (
            <div className="grid-products">
              {items.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          ) : (
            <div className="empty-state">
              <h3>No products match those filters</h3>
              <p>Try removing a filter or searching for something broader.</p>
              <button className="btn btn-primary" type="button" onClick={clearAll}>
                Clear all filters
              </button>
            </div>
          )}

          {meta.pages > 1 ? (
            <nav className="pagination" aria-label="Pagination">
              <button
                type="button"
                className="page-btn"
                disabled={params.page <= 1}
                onClick={() => update({ page: params.page - 1 }, { resetPage: false })}
                aria-label="Previous page"
              >
                <ChevronLeft size={15} />
              </button>
              {pages.map((page, index) =>
                page === '…' ? (
                  <span key={`gap-${index}`} className="muted small" style={{ padding: '0 4px' }}>
                    …
                  </span>
                ) : (
                  <button
                    key={page}
                    type="button"
                    className={`page-btn ${page === params.page ? 'active' : ''}`}
                    onClick={() => update({ page }, { resetPage: false })}
                  >
                    {page}
                  </button>
                ),
              )}
              <button
                type="button"
                className="page-btn"
                disabled={params.page >= meta.pages}
                onClick={() => update({ page: params.page + 1 }, { resetPage: false })}
                aria-label="Next page"
              >
                <ChevronRight size={15} />
              </button>
            </nav>
          ) : null}
        </div>
      </div>
    </div>
  );
}

