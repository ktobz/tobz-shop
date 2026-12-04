import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { PageLoader } from './Skeletons';

export default function AdminGuard({ children }) {
  const { user, loading, isStaff } = useAuth();
  const location = useLocation();

  if (loading) return <PageLoader label="Checking your access" />;
  if (!user) {
    return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  }
  if (!isStaff) {
    return (
      <div className="container" style={{ padding: '80px 24px' }}>
        <div className="empty-state">
          <h3>You do not have access</h3>
          <p>This area is for tobzshop staff. If you think this is a mistake, contact an owner.</p>
        </div>
      </div>
    );
  }
  return children;
}
