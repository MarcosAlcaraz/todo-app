import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

/** Shown when a valid account without the admin role tries to enter the panel. */
export function DeniedPage() {
  const { t } = useTranslation();
  return (
    <section data-testid="access-denied" aria-labelledby="denied-title" className="card">
      <h2 id="denied-title">{t('auth.denied.title')}</h2>
      <p>{t('auth.denied.message')}</p>
      <Link to="/login">{t('auth.denied.back')}</Link>
    </section>
  );
}
