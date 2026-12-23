import type { InvitationDto } from '@todo/shared';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client';

/** How often pending invitations are checked while the page is open. */
const POLL_MS = 60_000;

/**
 * shared-lists: invitations waiting for me, in the sidebar. Hidden when there are none; checked on
 * load, when the window regains focus and every minute.
 */
export function Invitations({ onAccepted }: { onAccepted: (listId: string) => void }) {
  const { t } = useTranslation();
  const [items, setItems] = useState<InvitationDto[]>([]);
  const [error, setError] = useState(false);

  const load = useCallback(() => {
    api.invitations
      .list()
      .then(setItems)
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, POLL_MS);
    window.addEventListener('focus', load);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', load);
    };
  }, [load]);

  async function answer(invitation: InvitationDto, accept: boolean) {
    setError(false);
    try {
      if (accept) await api.invitations.accept(invitation.listId);
      else await api.invitations.decline(invitation.listId);
      setItems((prev) => prev.filter((i) => i.listId !== invitation.listId));
      if (accept) onAccepted(invitation.listId);
    } catch {
      setError(true);
      load();
    }
  }

  if (items.length === 0) return null;
  return (
    <section className="invitations" aria-label={t('sharing.invitations')}>
      <h2>
        {t('sharing.invitations')} <span className="badge">{items.length}</span>
      </h2>
      <ul>
        {items.map((invitation) => (
          <li key={invitation.listId}>
            <p>
              {t('sharing.invitationText', {
                name: invitation.invitedBy ?? t('sharing.someone'),
                list: invitation.listName,
              })}
            </p>
            <div className="invitation-actions">
              <button type="button" onClick={() => void answer(invitation, true)}>
                {t('sharing.accept')}
              </button>
              <button type="button" onClick={() => void answer(invitation, false)}>
                {t('sharing.decline')}
              </button>
            </div>
          </li>
        ))}
      </ul>
      {error && <p role="alert">{t('sharing.errors.generic')}</p>}
    </section>
  );
}
