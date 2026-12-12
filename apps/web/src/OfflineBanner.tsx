import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

/** Notice shown while the browser has no connection (AC-60.2.2); nothing renders when online. */
export function OfflineBanner() {
  const { t } = useTranslation();
  const [online, setOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);

  if (online) return null;
  return (
    <div role="status" className="offline-banner">
      {t('offline.banner')}
    </div>
  );
}
