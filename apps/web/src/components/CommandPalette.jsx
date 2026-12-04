import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Boxes,
  ExternalLink,
  LayoutDashboard,
  LifeBuoy,
  Package,
  Plus,
  Search,
  Settings,
  ShoppingBag,
} from 'lucide-react';
import { useLockBody } from '../hooks';

export default function CommandPalette({ open, onClose }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef(null);
  useLockBody(open);

  const commands = useMemo(
    () => [
      { group: 'Navigate', label: 'Overview dashboard', to: '/admin', icon: LayoutDashboard },
      { group: 'Navigate', label: 'Orders', to: '/admin/orders', icon: Package },
      { group: 'Navigate', label: 'Products', to: '/admin/products', icon: Boxes },
      { group: 'Navigate', label: 'Analytics & intelligence', to: '/admin/analytics', icon: BarChart3 },
      { group: 'Navigate', label: 'Support & refunds', to: '/admin/support', icon: LifeBuoy },
      { group: 'Navigate', label: 'Settings, queues & audit', to: '/admin/settings', icon: Settings },
      { group: 'Actions', label: 'Create a product', to: '/admin/products?new=1', icon: Plus },
      { group: 'Actions', label: 'Review pending refunds', to: '/admin/support?tab=refunds', icon: LifeBuoy },
      { group: 'Actions', label: 'View storefront', to: '/', icon: ShoppingBag, external: true },
      { group: 'Actions', label: 'Open API docs', href: '/api/docs', icon: ExternalLink },
    ],
    [],
  );

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return commands;
    return commands.filter((command) => command.label.toLowerCase().includes(term));
  }, [commands, query]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActive(0);
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const handler = (event) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActive((current) => Math.min(filtered.length - 1, current + 1));
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActive((current) => Math.max(0, current - 1));
      }
      if (event.key === 'Enter') {
        const command = filtered[active];
        if (!command) return;
        onClose();
        if (command.href) window.open(command.href, '_blank', 'noreferrer');
        else navigate(command.to);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, filtered, active, navigate, onClose]);

  if (!open) return null;

  let lastGroup = null;

  return (
    <div className="cmd-backdrop" onClick={onClose} role="presentation">
      <div className="cmd-palette" onClick={(event) => event.stopPropagation()} role="dialog" aria-label="Command palette">
        <div className="cmd-input-wrap">
          <Search size={17} />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            placeholder="Jump to a page or run an action…"
            aria-label="Command search"
          />
          <span className="kbd" style={{ position: 'static', transform: 'none' }}>ESC</span>
        </div>
        <div className="cmd-list">
          {filtered.length ? (
            filtered.map((command, index) => {
              const showGroup = command.group !== lastGroup;
              lastGroup = command.group;
              return (
                <div key={`${command.group}-${command.label}`}>
                  {showGroup ? <div className="cmd-group">{command.group}</div> : null}
                  <button
                    type="button"
                    className={`cmd-item ${index === active ? 'active' : ''}`}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => {
                      onClose();
                      if (command.href) window.open(command.href, '_blank', 'noreferrer');
                      else navigate(command.to);
                    }}
                  >
                    <command.icon size={16} />
                    {command.label}
                  </button>
                </div>
              );
            })
          ) : (
            <div className="search-empty">No commands match “{query}”.</div>
          )}
        </div>
      </div>
    </div>
  );
}
