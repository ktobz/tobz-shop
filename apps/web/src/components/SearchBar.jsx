import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Clock, Search, TrendingUp, X } from 'lucide-react';
import { CatalogApi } from '../lib/api';
import { useDebounced } from '../hooks';
import { money } from '../lib/format';

const RECENT_KEY = 'tobz:recent-searches';

function readRecent() {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]').slice(0, 5);
  } catch {
    return [];
  }
}

export default function SearchBar({ compact = false }) {
  const navigate = useNavigate();
  const inputRef = useRef(null);
  const wrapRef = useRef(null);
  const [term, setTerm] = useState('');
  const [open, setOpen] = useState(false);
  const [suggestions, setSuggestions] = useState(null);
  const [recent, setRecent] = useState(readRecent);
  const [popular, setPopular] = useState([]);
  const debounced = useDebounced(term, 240);

  useEffect(() => {
    CatalogApi.popular()
      .then((data) => setPopular(Array.isArray(data?.popular) ? data.popular : []))
      .catch(() => setPopular([]));
  }, []);

  useEffect(() => {
    const handler = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  useEffect(() => {
    let active = true;
    if (debounced.trim().length < 1) {
      setSuggestions(null);
      return undefined;
    }
    CatalogApi.suggestions(debounced.trim())
      .then((data) => {
        if (active) setSuggestions(data);
      })
      .catch(() => {
        if (active) setSuggestions({ products: [], categories: [], popular: [] });
      });
    return () => {
      active = false;
    };
  }, [debounced]);

  useEffect(() => {
    const handleClick = (event) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const remember = useCallback((value) => {
    const next = [value, ...readRecent().filter((item) => item !== value)].slice(0, 5);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    setRecent(next);
  }, []);

  const go = useCallback(
    (value) => {
      const query = value.trim();
      if (!query) return;
      remember(query);
      setOpen(false);
      inputRef.current?.blur();
      navigate(`/catalog?q=${encodeURIComponent(query)}`);
    },
    [navigate, remember],
  );

  const openProduct = (product) => {
    setOpen(false);
    navigate(`/product/${product.slug}`);
  };

  const openCategory = (category) => {
    setOpen(false);
    navigate(`/catalog?category=${encodeURIComponent(category.slug)}`);
  };

  const showPanel = open;

  return (
    <div className={`search ${compact ? 'compact' : ''}`} ref={wrapRef}>
      <form
        className="search-input-wrap"
        onSubmit={(event) => {
          event.preventDefault();
          go(term);
        }}
        role="search"
      >
        <Search size={16} aria-hidden="true" />
        <input
          ref={inputRef}
          className="search-input"
          placeholder="Search products, brands and categories"
          value={term}
          onChange={(event) => {
            setTerm(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          aria-label="Search products"
        />
        {term ? (
          <button
            type="button"
            className="icon-btn"
            style={{ position: 'absolute', right: 62, width: 30, height: 30 }}
            onClick={() => {
              setTerm('');
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
          >
            <X size={14} />
          </button>
        ) : (
          <span className="kbd" aria-hidden="true">
            ⌘K
          </span>
        )}
        <button type="submit" className="search-submit">
          Search
        </button>
      </form>

      {showPanel ? (
        <div className="search-panel">
          {suggestions?.products?.length ? (
            <div className="search-section">
              <div className="search-label">Products</div>
              {suggestions.products.map((product) => (
                <button
                  type="button"
                  key={product.id}
                  className="search-item"
                  onClick={() => openProduct(product)}
                >
                  {product.image ? (
                    <img className="search-thumb" src={product.image} alt="" />
                  ) : (
                    <span className="search-thumb" />
                  )}
                  <span>
                    <span className="search-item-title">{product.title}</span>
                    <span className="search-item-sub">
                      {product.currency} · {money(product.priceCents, product.currency)}
                    </span>
                  </span>
                  <span className="search-item-price">{money(product.priceCents, product.currency)}</span>
                </button>
              ))}
            </div>
          ) : null}

          {suggestions?.categories?.length ? (
            <div className="search-section">
              <div className="search-label">Categories</div>
              <div className="chip-row">
                {suggestions.categories.map((category) => (
                  <button
                    type="button"
                    key={category.id}
                    className="chip"
                    onClick={() => openCategory(category)}
                  >
                    {category.name}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {!suggestions?.products?.length && term.trim().length > 1 ? (
            <div className="search-empty">
              No matches for “{term}”. Try “headphones”, “chair” or “teal”.
            </div>
          ) : null}

          {!term ? (
            <>
              {recent.length ? (
                <div className="search-section">
                  <div className="search-label">
                    <Clock size={11} style={{ verticalAlign: '-1px', marginRight: 4 }} /> Recent
                  </div>
                  <div className="chip-row">
                    {recent.map((item) => (
                      <button type="button" key={item} className="chip" onClick={() => go(item)}>
                        {item}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
              <div className="search-section">
                <div className="search-label">
                  <TrendingUp size={11} style={{ verticalAlign: '-1px', marginRight: 4 }} /> Popular
                </div>
                <div className="chip-row">
                  {(popular.length ? popular : ['headphones', 'workspace', 'teal', 'sale']).map(
                    (item) => (
                      <button type="button" key={item} className="chip" onClick={() => go(item)}>
                        {item}
                      </button>
                    ),
                  )}
                </div>
              </div>
              <div className="search-section">
                <button type="button" className="search-item" onClick={() => navigate('/catalog')}>
                  <span className="search-thumb" style={{ display: 'grid', placeItems: 'center' }}>
                    <ArrowRight size={16} />
                  </span>
                  <span>
                    <span className="search-item-title">Browse everything</span>
                    <span className="search-item-sub">All products · new arrivals · deals</span>
                  </span>
                </button>
              </div>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

