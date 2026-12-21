import { useTranslation } from 'react-i18next';
import { Route, Routes } from 'react-router';
import { AppearanceSelector } from './AppearanceSelector';
import { BrandMark } from './BrandMark';
import { LanguageSelector } from './LanguageSelector';
import { OfflineBanner } from './OfflineBanner';
import { AuthForm } from './features/auth/AuthForm';
import { ChangePassword } from './features/auth/ChangePassword';
import { AuthProvider } from './features/auth/AuthContext';
import { RequireAuth } from './features/auth/RequireAuth';
import { ListsPage } from './features/lists/ListsPage';
import { PomodoroPage } from './features/pomodoro/PomodoroPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { TagsPage } from './features/tags/TagsPage';
import { RequireWelcomeSeen } from './features/welcome/RequireWelcomeSeen';

/** Root of the user web app. The router is provided by `main.tsx` (or by tests). */
export function App() {
  const { t } = useTranslation();
  return (
    <AuthProvider>
      <main>
        <OfflineBanner />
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
            <Route path="/register" element={<AuthForm mode="register" />} />
            <Route path="/login" element={<AuthForm mode="login" />} />
            <Route element={<RequireAuth />}>
              <Route element={<RequireWelcomeSeen />}>
                <Route path="/" element={<ListsPage />} />
                <Route path="/lists/:listId" element={<ListsPage />} />
                <Route path="/tags" element={<TagsPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/focus" element={<PomodoroPage />} />
                <Route path="/views/:kind" element={<ListsPage />} />
                <Route path="/inbox/process" element={<ListsPage process />} />
              </Route>
              <Route path="/change-password" element={<ChangePassword />} />
            </Route>
          </Routes>
        </div>
      </main>
    </AuthProvider>
  );
}
