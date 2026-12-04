export function ProductGridSkeleton({ count = 8 }) {
  return (
    <div className="grid-products" aria-hidden="true">
      {Array.from({ length: count }).map((_, index) => (
        <div className="skeleton-card" key={index}>
          <div className="skeleton" />
          <div className="skeleton" style={{ height: 12, width: '40%' }} />
          <div className="skeleton" style={{ height: 16, width: '85%' }} />
          <div className="skeleton" style={{ height: 14, width: '55%' }} />
        </div>
      ))}
    </div>
  );
}

export function LineSkeleton({ height = 14, width = '100%' }) {
  return <div className="skeleton" style={{ height, width }} />;
}

export function PageLoader({ label = 'Loading' }) {
  return (
    <div className="container" style={{ padding: '80px 24px', textAlign: 'center' }}>
      <div className="skeleton" style={{ width: 44, height: 44, borderRadius: '50%', margin: '0 auto 14px' }} />
      <p className="muted small">{label}…</p>
    </div>
  );
}
