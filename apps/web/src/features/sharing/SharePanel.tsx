import { EMAIL_MAX, initialsOf, type ListDto, type ListMemberDto } from '@todo/shared';
import { useCallback, useEffect, useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { api, ApiError } from '../../api/client';
import { useAuth } from '../auth/AuthContext';
import { ConfirmDialog } from '../lists/ConfirmDialog';

interface SharePanelProps {
  list: ListDto;
  /** Members changed: the caller reloads the lists (member counts). */
  onChanged: () => void;
  /** I left the list: the caller drops it and navigates away. */
  onLeft: () => void;
}

const INVITE_ERRORS: Record<string, string> = {
  user_not_found: 'sharing.errors.userNotFound',
  already_member: 'sharing.errors.alreadyMember',
  cannot_invite_self: 'sharing.errors.self',
  members_limit: 'sharing.errors.limit',
  rate_limited: 'sharing.errors.rateLimited',
  inbox_not_shareable: 'sharing.errors.inbox',
};

/**
 * shared-lists: people of a list. The owner invites by exact email or username and removes people
 * or cancels invitations; a member sees who is in and can leave.
 */
export function SharePanel({ list, onChanged, onLeft }: SharePanelProps) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const id = useId();
  const owner = list.role === 'owner';
  const [members, setMembers] = useState<ListMemberDto[] | null>(null);
  const [identifier, setIdentifier] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const load = useCallback(
    () =>
      api.lists
        .members(list.id)
        .then(setMembers)
        .catch(() => setError(t('sharing.errors.load'))),
    [list.id, t],
  );
  useEffect(() => {
    void load();
  }, [load]);

  async function invite(e: FormEvent) {
    e.preventDefault();
    const value = identifier.trim();
    if (!value) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const member = await api.lists.invite(list.id, value);
      setMembers((prev) => [...(prev ?? []), member]);
      setIdentifier('');
      setNotice(t('sharing.invited', { name: member.username }));
    } catch (err) {
      const key = err instanceof ApiError ? INVITE_ERRORS[err.code] : undefined;
      setError(t(key ?? 'sharing.errors.generic'));
    } finally {
      setBusy(false);
    }
  }

  async function removeMember(member: ListMemberDto) {
    setError(null);
    try {
      await api.lists.removeMember(list.id, member.userId);
      setMembers((prev) => (prev ?? []).filter((m) => m.userId !== member.userId));
      if (member.status === 'accepted') onChanged();
    } catch {
      setError(t('sharing.errors.generic'));
    }
  }

  async function leave() {
    if (!user) return;
    setBusy(true);
    try {
      await api.lists.removeMember(list.id, user.id);
      setLeaving(false);
      onLeft();
    } catch {
      setLeaving(false);
      setError(t('sharing.errors.generic'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="share-panel" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>{t('sharing.title')}</h3>
      {owner ? (
        <form onSubmit={(e) => void invite(e)} className="share-invite">
          <label htmlFor={`${id}-who`}>{t('sharing.inviteLabel')}</label>
          <input
            id={`${id}-who`}
            value={identifier}
            maxLength={EMAIL_MAX}
            autoComplete="off"
            placeholder={t('sharing.invitePlaceholder')}
            onChange={(e) => setIdentifier(e.target.value)}
          />
          <button type="submit" disabled={busy || identifier.trim() === ''}>
            {t('sharing.invite')}
          </button>
          <p className="hint">{t('sharing.inviteHint')}</p>
        </form>
      ) : (
        <p className="hint">{t('sharing.memberHint', { owner: list.ownerName ?? '' })}</p>
      )}
      {members && (
        <ul className="share-members" aria-label={t('sharing.members')}>
          {members.map((member) => (
            <li key={member.userId}>
              <span className="avatar" aria-hidden="true">
                {initialsOf(member.username)}
              </span>
              <span className="share-member-name">
                {member.username}
                {member.email && <span className="hint"> · {member.email}</span>}
              </span>
              <span className="share-member-role">
                {member.role === 'owner'
                  ? t('sharing.owner')
                  : member.status === 'pending'
                    ? t('sharing.pending')
                    : t('sharing.member')}
              </span>
              {owner && member.role !== 'owner' && (
                <button
                  type="button"
                  aria-label={t(
                    member.status === 'pending' ? 'sharing.cancelInvite' : 'sharing.remove',
                    { name: member.username },
                  )}
                  onClick={() => void removeMember(member)}
                >
                  {member.status === 'pending' ? t('sharing.cancel') : t('sharing.removeShort')}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {!owner && (
        <button type="button" onClick={() => setLeaving(true)}>
          {t('sharing.leave')}
        </button>
      )}
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
      {leaving && (
        <ConfirmDialog
          title={t('sharing.leaveTitle')}
          body={t('sharing.leaveBody', { name: list.name })}
          confirmLabel={t('sharing.leave')}
          cancelLabel={t('lists.cancel')}
          busy={busy}
          onConfirm={() => void leave()}
          onCancel={() => setLeaving(false)}
        />
      )}
    </section>
  );
}
