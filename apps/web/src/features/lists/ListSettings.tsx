import { parentCandidates, TAG_COLORS, type ListDto, type UpdateListRequest } from '@todo/shared';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client';

interface ListSettingsProps {
  list: ListDto;
  lists: ListDto[];
  /** The list as the API returned it; `refetch` when other lists changed too (archiving children). */
  onChange: (list: ListDto, refetch?: boolean) => void;
  /** After a reset, so the open tasks reload. */
  onReset: () => void;
}

/** Color, parent, reusable, reset and archive of one list. */
export function ListSettings({ list, lists, onChange, onReset }: ListSettingsProps) {
  const { t } = useTranslation();
  const id = useId();
  const [open, setOpen] = useState(false);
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
        {list.reusable && (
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
      {open && (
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
