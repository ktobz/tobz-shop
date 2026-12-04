import { Link } from 'react-router-dom';

export default function BrandMark({ light = false, to = '/' }) {
  return (
    <Link to={to} className="brand" aria-label="tobzshop home">
      <span className="brand-mark" aria-hidden="true">
        t
      </span>
      <span className="brand-word" style={light ? { color: '#fff' } : undefined}>
        tobz<span style={light ? { color: '#5eead4' } : undefined}>shop</span>
      </span>
    </Link>
  );
}
