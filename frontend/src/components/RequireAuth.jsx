import { Navigate, useLocation } from 'react-router';
import { useAuth } from '../hooks/useAuth';
import { homePathFor } from '../utils/routes';

/** Route guard: requires a logged-in user, optionally with a given role. */
export function RequireAuth({ role, children }) {
  const { user } = useAuth();
  const location = useLocation();

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  if (role && user.role !== role) {
    return <Navigate to={homePathFor(user)} replace />;
  }
  return children;
}
