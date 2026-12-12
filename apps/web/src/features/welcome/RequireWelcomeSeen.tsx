import { Outlet } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { Welcome } from './Welcome';

/** Layout route under `RequireAuth`: shows the welcome until the user has dismissed it. */
export function RequireWelcomeSeen() {
  const { user } = useAuth();
  if (user && !user.welcomeDismissed) return <Welcome />;
  return <Outlet />;
}
