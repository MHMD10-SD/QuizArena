import { Navigate, useLocation } from 'react-router';
import { useAuth } from '../hooks/useAuth';
import { homePathFor, loginState } from '../utils/routes';

/** Route guard: requires a logged-in user, optionally with a given role (or one of several). */
export function RequireAuth({ role, children }) {
  const { user, endedSession } = useAuth();
  const location = useLocation();

  if (!user) {
    return <Navigate to="/login" replace state={loginState(location.pathname, endedSession)} />;
  }
  // Temporary password set by an administrator: it must be replaced before anything else.
  if (user.must_change_password && location.pathname !== '/profile') {
    return <Navigate to="/profile" replace />;
  }
  if (role && ![role].flat().includes(user.role)) {
    return <Navigate to={homePathFor(user)} replace />;
  }
  return children;
}
