import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Navigate, NavLink, Outlet } from 'react-router';
import { api } from '../../api/client';

export const SESSION_KEY = ['admin-session'] as const;

/** Current admin session; `data` is `null` when signed out. */
export function useSession() {
  return useQuery({
    queryKey: SESSION_KEY,
    queryFn: api.session,
    // A network or server failure is treated as signed out (see RequireAdmin).
    retry: false,
  });
}

/** Route guard: signed-out visitors go to /login. */
export function RequireAdmin() {
  const { t } = useTranslation();
  const session = useSession();
  if (session.isPending) return <p role="status">{t('auth.loading')}</p>;
  if (session.isError || !session.data) return <Navigate to="/login" replace />;
  return (
    <>
      <nav aria-label={t('nav.label')} className="admin-nav">
        <NavLink to="/" end>
          {t('nav.users')}
        </NavLink>
        <NavLink to="/backups">{t('nav.backups')}</NavLink>
      </nav>
      <Outlet />
    </>
  );
}
