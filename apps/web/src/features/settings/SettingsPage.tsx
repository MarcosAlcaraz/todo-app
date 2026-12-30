import { EMAIL_MAX, REMINDER_OFFSETS, type Preferences } from '@todo/shared';
import { useEffect, useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { api, ApiError } from '../../api/client';
import { offsetLabel } from '../tasks/ReminderSection';
import { BackupSection } from './BackupSection';
import { UsernameForm } from './UsernameForm';
import { SessionsSection } from './SessionsSection';
import { badgeEnabled, badgeSupported, setBadgeEnabled } from './badge';

/** Account data (username, email, password), default reminder, icon badge, backup and sessions. */
export function SettingsPage() {
  const { t } = useTranslation();
  const id = useId();
  const [prefs, setPrefs] = useState<Preferences | null>(null);
  const [badge, setBadge] = useState(badgeEnabled);
  const [message, setMessage] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [emailNote, setEmailNote] = useState<{ kind: 'status' | 'alert'; text: string } | null>(
    null,
  );

  useEffect(() => {
    let active = true;
    api.preferences
      .get()
      .then((p) => {
        if (!active) return;
        setPrefs(p);
        setEmail(p.email ?? '');
      })
      .catch(() => active && setMessage(t('settings.loadError')));
    return () => {
      active = false;
    };
  }, [t]);

  async function saveDefault(value: string) {
    setMessage(null);
    try {
      setPrefs(
        await api.preferences.update({
          defaultReminderMinutes: value === '' ? null : Number(value),
          // Default reminders use this device's zone.
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        }),
      );
    } catch {
      setMessage(t('settings.saveError'));
    }
  }

  /** shared-lists: optional email others can invite me by (empty clears it). */
  async function saveEmail(e: FormEvent) {
    e.preventDefault();
    setEmailNote(null);
    try {
      const saved = await api.preferences.update({ email: email.trim() || null });
      setPrefs(saved);
      setEmail(saved.email ?? '');
      setEmailNote({ kind: 'status', text: t('settings.emailSaved') });
    } catch (error) {
      const code = error instanceof ApiError ? error.code : '';
      setEmailNote({
        kind: 'alert',
        text: t(
          code === 'email_taken'
            ? 'settings.emailTaken'
            : code === 'email_invalid'
              ? 'settings.emailInvalid'
              : 'settings.saveError',
        ),
      });
    }
  }

  return (
    <section className="settings-page" aria-labelledby={`${id}-title`}>
      <Link to="/">{t('tagsPage.back')}</Link>
      <h2 id={`${id}-title`}>{t('settings.title')}</h2>
      <h3>{t('settings.account')}</h3>
      <UsernameForm />
      <form onSubmit={(e) => void saveEmail(e)} className="settings-email">
        <label htmlFor={`${id}-email`}>{t('settings.email')}</label>
        <input
          id={`${id}-email`}
          type="email"
          autoComplete="email"
          maxLength={EMAIL_MAX}
          value={email}
          disabled={!prefs}
          onChange={(e) => setEmail(e.target.value)}
        />
        <button type="submit" disabled={!prefs || email.trim() === (prefs.email ?? '')}>
          {t('lists.save')}
        </button>
        <p className="hint">{t('settings.emailHint')}</p>
        {emailNote && <p role={emailNote.kind}>{emailNote.text}</p>}
      </form>
      <p>
        <Link to="/change-password">{t('auth.changePassword.title')}</Link>
      </p>
      <h3>{t('settings.preferences')}</h3>
      <label htmlFor={`${id}-default`}>{t('settings.defaultReminder')}</label>
      <select
        id={`${id}-default`}
        value={prefs?.defaultReminderMinutes ?? ''}
        disabled={!prefs}
        onChange={(e) => void saveDefault(e.target.value)}
      >
        <option value="">{t('settings.noDefault')}</option>
        {REMINDER_OFFSETS.map((m) => (
          <option key={m} value={m}>
            {offsetLabel(t, m)}
          </option>
        ))}
      </select>
      <p className="hint">{t('settings.defaultReminderHint')}</p>
      {badgeSupported() && (
        <label>
          <input
            type="checkbox"
            checked={badge}
            onChange={(e) => {
              setBadge(e.target.checked);
              setBadgeEnabled(e.target.checked);
            }}
          />{' '}
          {t('settings.badge')}
        </label>
      )}
      <BackupSection />
      <SessionsSection />
      {message && <p role="alert">{message}</p>}
    </section>
  );
}
