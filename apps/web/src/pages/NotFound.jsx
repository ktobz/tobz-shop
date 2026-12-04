import { Link } from 'react-router-dom';
import { ArrowRight, Compass } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="container" style={{ padding: '90px 24px', textAlign: 'center' }}>
      <div className="empty-state" style={{ maxWidth: 620, margin: '0 auto' }}>
        <Compass size={32} color="var(--teal-700)" style={{ marginBottom: 10 }} />
        <h3 style={{ fontSize: 30 }}>This page wandered off</h3>
        <p>The link may be old, or the page may have moved. Let’s get you back to something good.</p>
        <div className="row gap-12" style={{ justifyContent: 'center' }}>
          <Link to="/" className="btn btn-primary">Back home</Link>
          <Link to="/catalog" className="btn btn-secondary">
            Browse the collection <ArrowRight size={14} />
          </Link>
        </div>
      </div>
    </div>
  );
}
