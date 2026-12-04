import { Truck, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function AnnouncementBar() {
  return (
    <div className="announcement">
      <div className="announcement-inner">
        <span>
          <Truck size={13} style={{ verticalAlign: '-2px', marginRight: 6 }} />
          Free shipping over <b>$75</b>
        </span>
        <span className="announcement-dot hide-sm" aria-hidden="true" />
        <span className="hide-sm">
          New here? Take <b>10% off</b> with code <span className="code">WELCOME10</span>
        </span>
        <span className="announcement-dot hide-sm" aria-hidden="true" />
        <Link to="/returns" className="hide-sm" style={{ textDecoration: 'underline' }}>
          <Sparkles size={12} style={{ verticalAlign: '-1px', marginRight: 4 }} />
          30-day easy returns
        </Link>
      </div>
    </div>
  );
}
