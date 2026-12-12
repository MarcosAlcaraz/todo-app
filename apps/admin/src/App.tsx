import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, Route, Routes } from 'react-router';
import { AppearanceSelector } from './AppearanceSelector';
import { BrandMark } from './BrandMark';
import { LanguageSelector } from './LanguageSelector';
import { DeniedPage } from './features/auth/DeniedPage';
import { LoginPage } from './features/auth/LoginPage';
import { RequireAdmin } from './features/auth/session';
import { BackupsPage } from './features/backups/BackupsPage';
import { UsersPage } from './features/users/UsersPage';

/** Root of the admin panel. The router is provided by `main.tsx` (or by tests). */
export function App() {
  const { t } = useTranslation();
  // One client per mounted app: data reloads on focus and on open (D-016).
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: true } } }),
  );
  return (
    <QueryClientProvider client={queryClient}>
      <main>
        <header className="app-header">
          <h1 className="brand">
            <BrandMark />
            {t('app.title')}
          </h1>
          <div className="header-tools">
            <AppearanceSelector />
            <LanguageSelector />
          </div>
        </header>
        <div className="app-body">
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/denied" element={<DeniedPage />} />
            <Route element={<RequireAdmin />}>
              <Route path="/" element={<UsersPage />} />
              <Route path="/backups" element={<BackupsPage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </main>
    </QueryClientProvider>
  );
}
