import { useTranslation } from 'react-i18next';
import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from './AuthContext';

/** Route guard: signed-out visitors go to /login; a pending forced change goes to /change-password. */
export function RequireAuth() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { pathname } = useLocation();
  if (user === undefined) return <p role="status">{t('auth.loading')}</p>;
  if (user === null) return <Navigate to="/login" replace />;
  if (user.mustChangePassword && pathname !== '/change-password') {
    return <Navigate to="/change-password" replace />;
  }
  return <Outlet />;
}
