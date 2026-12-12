import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client';
import { useAuth } from '../auth/AuthContext';

export const REPO_URL = 'https://github.com/MarcosAlcaraz/todo-app';

/** One-time welcome shown until the user presses Continue (state lives in the user record). */
export function Welcome() {
  const { t } = useTranslation();
  const { setUser } = useAuth();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function onContinue() {
    setBusy(true);
    setFailed(false);
    try {
      setUser(await api.dismissWelcome());
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <section data-testid="welcome" aria-labelledby="welcome-title" className="card welcome">
      <h2 id="welcome-title">{t('welcome.title')}</h2>
      <p>{t('welcome.body')}</p>
      <p>
        <a href={REPO_URL} target="_blank" rel="noopener noreferrer">
          {t('welcome.repoLink')}
        </a>
      </p>
      {failed && <p role="alert">{t('welcome.error')}</p>}
      <button type="button" onClick={onContinue} disabled={busy}>
        {t('welcome.continue')}
      </button>
    </section>
  );
}
