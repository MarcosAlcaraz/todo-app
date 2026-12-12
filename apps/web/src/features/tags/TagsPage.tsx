import { TAG_COLORS, TAG_NAME_MAX, type TagFullDto } from '@todo/shared';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { api } from '../../api/client';
import { ConfirmDialog } from '../lists/ConfirmDialog';

/** Manage tags: rename, recolor, reorder, merge and delete. */
export function TagsPage() {
  const { t } = useTranslation();
  const [tags, setTags] = useState<TagFullDto[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [deleting, setDeleting] = useState<TagFullDto | null>(null);
  const [merging, setMerging] = useState<{ from: TagFullDto; into: TagFullDto } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    api.tags
      .list()
      .then((r) => active && setTags(r))
      .catch(() => active && setMessage(t('tasks.tagsLoadError')));
    return () => {
      active = false;
    };
  }, [t]);

  const replace = (tag: TagFullDto) =>
    setTags((prev) => (prev ?? []).map((g) => (g.id === tag.id ? tag : g)));

  async function run(action: () => Promise<void>) {
    setMessage(null);
    setBusy(true);
    try {
      await action();
    } catch {
      setMessage(t('tasks.actionError'));
    } finally {
      setBusy(false);
    }
  }

  const rename = (e: FormEvent, tag: TagFullDto) => {
    e.preventDefault();
    const value = name.trim();
    if (!value) return;
    void run(async () => {
      replace(await api.tags.update(tag.id, { name: value }));
      setEditing(null);
    });
  };

  const move = (index: number, delta: number) => {
    const list = [...(tags ?? [])];
    const [moved] = list.splice(index, 1);
    list.splice(index + delta, 0, moved!);
    setTags(list);
    void run(async () => setTags(await api.tags.reorder(list.map((g) => g.id))));
  };

  return (
    <section className="tags-page" aria-labelledby="tags-title">
      <Link to="/">{t('tagsPage.back')}</Link>
      <h2 id="tags-title">{t('tagsPage.title')}</h2>
      {tags && tags.length === 0 && <p>{t('tagsPage.empty')}</p>}
      <ul className="tags-admin">
        {(tags ?? []).map((tag, i) => (
          <li key={tag.id}>
            <span className="swatch" style={{ background: tag.color }} aria-hidden="true" />
            {editing === tag.id ? (
              <form onSubmit={(e) => rename(e, tag)}>
                <input
                  aria-label={t('tagsPage.nameLabel')}
                  value={name}
                  maxLength={TAG_NAME_MAX}
                  autoFocus
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setEditing(null);
                  }}
                />
                <button type="submit">{t('lists.save')}</button>
              </form>
            ) : (
              <span className="tag-name">
                {tag.name}{' '}
                <span className="hint">{t('tagsPage.count', { count: tag.taskCount })}</span>
              </span>
            )}
            <div className="tag-actions">
              <button
                type="button"
                aria-label={t('tagsPage.up', { name: tag.name })}
                disabled={busy || i === 0}
                onClick={() => move(i, -1)}
              >
                ↑
              </button>
              <button
                type="button"
                aria-label={t('tagsPage.down', { name: tag.name })}
                disabled={busy || i === (tags?.length ?? 0) - 1}
                onClick={() => move(i, 1)}
              >
                ↓
              </button>
              <button
                type="button"
                aria-label={`${t('lists.rename')}: ${tag.name}`}
                onClick={() => {
                  setEditing(tag.id);
                  setName(tag.name);
                }}
              >
                {t('lists.rename')}
              </button>
              <select
                aria-label={t('tagsPage.colorOf', { name: tag.name })}
                value={tag.color}
                onChange={(e) =>
                  void run(async () =>
                    replace(await api.tags.update(tag.id, { color: e.target.value })),
                  )
                }
              >
                {TAG_COLORS.includes(tag.color as (typeof TAG_COLORS)[number]) ? null : (
                  <option value={tag.color}>{tag.color}</option>
                )}
                {TAG_COLORS.map((c, n) => (
                  <option key={c} value={c}>
                    {t(`tasks.tagColor${n}`)}
                  </option>
                ))}
              </select>
              {(tags?.length ?? 0) > 1 && (
                <select
                  aria-label={t('tagsPage.mergeInto', { name: tag.name })}
                  value=""
                  onChange={(e) => {
                    const into = tags?.find((g) => g.id === e.target.value);
                    if (into) setMerging({ from: tag, into });
                  }}
                >
                  <option value="">{t('tagsPage.merge')}</option>
                  {(tags ?? [])
                    .filter((g) => g.id !== tag.id)
                    .map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                </select>
              )}
              <button
                type="button"
                aria-label={`${t('lists.delete')}: ${tag.name}`}
                onClick={() => setDeleting(tag)}
              >
                {t('lists.delete')}
              </button>
            </div>
          </li>
        ))}
      </ul>
      {message && <p role="alert">{message}</p>}
      {merging && (
        <ConfirmDialog
          title={t('tagsPage.mergeTitle')}
          body={t('tagsPage.mergeBody', { from: merging.from.name, into: merging.into.name })}
          confirmLabel={t('tagsPage.mergeConfirm')}
          cancelLabel={t('lists.cancel')}
          busy={busy}
          onConfirm={() =>
            void run(async () => {
              const merged = await api.tags.merge(merging.from.id, merging.into.id);
              setTags((prev) =>
                (prev ?? [])
                  .filter((g) => g.id !== merging.from.id)
                  .map((g) => (g.id === merged.id ? merged : g)),
              );
              setMerging(null);
            })
          }
          onCancel={() => setMerging(null)}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title={t('tagsPage.deleteTitle')}
          body={t('tagsPage.deleteBody', { name: deleting.name })}
          confirmLabel={t('lists.deleteConfirm')}
          cancelLabel={t('lists.cancel')}
          busy={busy}
          onConfirm={() =>
            void run(async () => {
              await api.tags.remove(deleting.id);
              setTags((prev) => (prev ?? []).filter((g) => g.id !== deleting.id));
              setDeleting(null);
            })
          }
          onCancel={() => setDeleting(null)}
        />
      )}
    </section>
  );
}
