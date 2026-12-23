import { ADMIN_USERS_DEFAULT_PAGE_SIZE, type AdminUser } from '@todo/shared';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { api } from '../../api/client';
import { SESSION_KEY, useSession } from '../auth/session';
import { UserActions } from './UserActions';

function useDateFormat() {
  const { i18n } = useTranslation();
  const formatter = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  return (iso: string) => formatter.format(new Date(iso));
}

/** Paginated, searchable account list with per-row actions (US-50.1, US-50.2). */
export function UsersPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const session = useSession();
  const searchId = useId();
  const [page, setPage] = useState(1);
  const [draft, setDraft] = useState('');
  const [q, setQ] = useState('');
  const formatDate = useDateFormat();
  const pageSize = ADMIN_USERS_DEFAULT_PAGE_SIZE;

  const users = useQuery({
    queryKey: ['admin-users', page, pageSize, q],
    queryFn: () => api.listUsers({ page, pageSize, q }),
    placeholderData: keepPreviousData,
  });

  function onSearch(event: FormEvent) {
    event.preventDefault();
    setQ(draft.trim());
    setPage(1);
  }

  async function onLogout() {
    try {
      await api.logout();
    } finally {
      queryClient.clear();
      queryClient.setQueryData(SESSION_KEY, null);
      void navigate('/login', { replace: true });
    }
  }

  const data = users.data;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['admin-users'] });

  return (
    <section aria-labelledby="users-title" className="users-page">
      <div className="users-header">
        <h2 id="users-title">{t('users.title')}</h2>
        <span>{t('users.signedInAs', { username: session.data?.username })}</span>{' '}
        <button type="button" onClick={() => void onLogout()}>
          {t('auth.logout')}
        </button>
      </div>

      <form role="search" className="users-search" onSubmit={onSearch}>
        <label htmlFor={searchId}>{t('users.search.label')}</label>{' '}
        <input
          id={searchId}
          type="search"
          autoComplete="off"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />{' '}
        <button type="submit">{t('users.search.submit')}</button>
      </form>

      {users.isPending && <p role="status">{t('users.loading')}</p>}
      {users.isError && <p role="alert">{t('users.error')}</p>}
      {data && data.items.length === 0 && <p role="status">{t('users.empty')}</p>}
      {data && data.items.length > 0 && (
        <div className="table-wrap">
          <table className="users-table">
            <caption>{t('users.caption')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('users.columns.username')}</th>
                <th scope="col">{t('users.columns.email')}</th>
                <th scope="col">{t('users.columns.role')}</th>
                <th scope="col">{t('users.columns.status')}</th>
                <th scope="col">{t('users.columns.createdAt')}</th>
                <th scope="col">{t('users.columns.lastAccessAt')}</th>
                <th scope="col">{t('users.columns.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((u: AdminUser) => (
                <tr key={u.id}>
                  <th scope="row">{u.username}</th>
                  <td>{u.email ?? '—'}</td>
                  <td>{t(`users.roles.${u.role}`)}</td>
                  <td>{t(`users.statuses.${u.status}`)}</td>
                  <td>{formatDate(u.createdAt)}</td>
                  <td>{u.lastAccessAt ? formatDate(u.lastAccessAt) : t('users.never')}</td>
                  <td>
                    <UserActions user={u} isSelf={u.id === session.data?.id} onChanged={refresh} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data && (
        <nav aria-label={t('users.pagination.label')} className="users-pagination">
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            {t('users.pagination.previous')}
          </button>{' '}
          <span>
            {t('users.pagination.summary', {
              page: data.page,
              pages: totalPages,
              total: data.total,
            })}
          </span>{' '}
          <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
            {t('users.pagination.next')}
          </button>
        </nav>
      )}
    </section>
  );
}
