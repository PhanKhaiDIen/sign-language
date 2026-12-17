import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ children }) {
  const { user, token } = useAuth();
  const location = useLocation();

  if (!user || !token) {
    const from = `${location.pathname}${location.search}`;
    return <Navigate to="/login" replace state={{ from, reason: 'authRequired' }} />;
  }

  return children;
}
