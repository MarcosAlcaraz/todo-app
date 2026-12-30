import { parentCandidates, TAG_COLORS, type ListDto, type UpdateListRequest } from '@todo/shared';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client';
import { SharePanel } from '../sharing/SharePanel';

interface ListSettingsProps {
  list: ListDto;
  lists: ListDto[];
  /** The list as the API returned it; `refetch` when other lists changed too (archiving children). */
  onChange: (list: ListDto, refetch?: boolean) => void;
  /** After a reset, so the open tasks reload. */
  onReset: () => void;
  /** shared-lists: someone joined or left; the caller reloads the lists. */
  onMembersChanged: () => void;
  /** shared-lists: I left this list. */
  onLeft: () => void;
  /** Panel already unfolded (opened from the list's context menu). */
  initialPanel?: 'share' | 'options';
}

/**
 * Color, parent, reusable, reset and archive of one list, and who it is shared with. On a list
 * shared with me only the archive (in my own sidebar) and the people are mine to see.
 */
export function ListSettings({
  list,
  lists,
  onChange,
  onReset,
  onMembersChanged,
  onLeft,
  initialPanel,
}: ListSettingsProps) {
  const { t } = useTranslation();
  const id = useId();
  const owner = list.role === 'owner';
  const [open, setOpen] = useState(initialPanel === 'options');
  const [sharing, setSharing] = useState(initialPanel === 'share');
  const [error, setError] = useState(false);
  const candidates = parentCandidates(list, lists);

  async function save(changes: UpdateListRequest, refetch = false) {
    try {
      onChange(await api.lists.update(list.id, changes), refetch);
      setError(false);
    } catch {
      setError(true);
    }
  }

  async function reset() {
    try {
      onChange(await api.lists.reset(list.id));
      onReset();
      setError(false);
    } catch {
      setError(true);
    }
  }

  return (
    <div className="list-settings">
      <div className="list-settings-bar">
        {!list.inbox && (
          <button
            type="button"
            aria-expanded={sharing}
            aria-controls={`${id}-share`}
            onClick={() => setSharing((v) => !v)}
          >
            {list.memberCount > 0 || !owner
              ? t('sharing.people', { count: list.memberCount + 1 })
              : t('sharing.share')}
          </button>
        )}
        {owner && list.reusable && (
          <button type="button" onClick={() => void reset()}>
            {t('lists.reset')}
          </button>
        )}
        <button
          type="button"
          aria-expanded={open}
          aria-controls={`${id}-panel`}
          onClick={() => setOpen((v) => !v)}
        >
          {t('lists.options')}
        </button>
      </div>
      {sharing && (
        <div id={`${id}-share`} className="list-settings-panel">
          <SharePanel list={list} onChanged={onMembersChanged} onLeft={onLeft} />
        </div>
      )}
      {open && !owner && (
        <div id={`${id}-panel`} className="list-settings-panel">
          <p className="hint">{t('sharing.sharedBy', { owner: list.ownerName ?? '' })}</p>
          <button type="button" onClick={() => void save({ archived: true }, true)}>
            {t('lists.archive')}
          </button>
        </div>
      )}
      {open && owner && (
        <div id={`${id}-panel`} className="list-settings-panel">
          <fieldset className="color-picker">
            <legend>{t('lists.color')}</legend>
            <label>
              <input
                type="radio"
                name={`${id}-color`}
                checked={list.color === null}
                onChange={() => void save({ color: null })}
              />
              {t('lists.noColor')}
            </label>
            {TAG_COLORS.map((c, i) => (
              <label key={c} className="swatch-option">
                <input
                  type="radio"
                  name={`${id}-color`}
                  checked={list.color === c}
                  aria-label={t('tasks.tagColorOption', { color: t(`tasks.tagColor${i}`) })}
                  onChange={() => void save({ color: c })}
                />
                <span className="swatch" style={{ background: c }} aria-hidden="true" />
              </label>
            ))}
          </fieldset>
          {!list.inbox && (candidates.length > 0 || list.parentId) && (
            <label>
              {t('lists.parent')}
              <select
                value={list.parentId ?? ''}
                onChange={(e) => void save({ parentId: e.target.value || null })}
              >
                <option value="">{t('lists.noParent')}</option>
                {candidates.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            <input
              type="checkbox"
              checked={list.reusable}
              onChange={(e) => void save({ reusable: e.target.checked })}
            />{' '}
            {t('lists.reusable')}
          </label>
          <p className="hint">{t('lists.reusableHint')}</p>
          {!list.inbox && (
            <button type="button" onClick={() => void save({ archived: true }, true)}>
              {t('lists.archive')}
            </button>
          )}
        </div>
      )}
      {error && <p role="alert">{t('lists.actionError')}</p>}
    </div>
  );
}
