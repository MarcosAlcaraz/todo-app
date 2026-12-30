import { parentCandidates, TAG_COLORS, type ListDto, type UpdateListRequest } from '@todo/shared';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../api/client';
import { Modal } from '../modal/Modal';
import { SharePanel } from '../sharing/SharePanel';

export type ListPanel = 'share' | 'options';

interface ListBarProps {
  list: ListDto;
  onChange: (list: ListDto) => void;
  /** After a reset, so the open tasks reload. */
  onReset: () => void;
  onOpen: (panel: ListPanel) => void;
}

/** Buttons over the open list: who it is shared with, reset and options (each in its modal). */
export function ListBar({ list, onChange, onReset, onOpen }: ListBarProps) {
  const { t } = useTranslation();
  const owner = list.role === 'owner';
  const [error, setError] = useState(false);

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
          <button type="button" aria-haspopup="dialog" onClick={() => onOpen('share')}>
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
        <button type="button" aria-haspopup="dialog" onClick={() => onOpen('options')}>
          {t('lists.options')}
        </button>
      </div>
      {error && <p role="alert">{t('lists.actionError')}</p>}
    </div>
  );
}

interface ListSettingsModalProps {
  panel: ListPanel;
  list: ListDto;
  lists: ListDto[];
  /** The list as the API returned it; `refetch` when other lists changed too (archiving children). */
  onChange: (list: ListDto, refetch?: boolean) => void;
  /** shared-lists: someone joined or left; the caller reloads the lists. */
  onMembersChanged: () => void;
  /** shared-lists: I left this list. */
  onLeft: () => void;
  onClose: () => void;
}

/** People of a list, or its options, in a modal. Every change is saved as it is made. */
export function ListSettingsModal({ panel, onClose, ...props }: ListSettingsModalProps) {
  const { t } = useTranslation();
  const { list, onMembersChanged, onLeft } = props;
  const heading = panel === 'share' ? list.name : t('lists.menu', { name: list.name });
  return (
    <Modal
      label={panel === 'share' ? `${t('sharing.title')}: ${list.name}` : heading}
      header={<h2 className="task-modal__heading">{heading}</h2>}
      onClose={onClose}
    >
      {(close) => (
        <>
          {panel === 'share' ? (
            <SharePanel list={list} onChanged={onMembersChanged} onLeft={onLeft} />
          ) : (
            <ListOptions {...props} />
          )}
          <div className="task-modal__footer">
            <button type="button" onClick={close}>
              {t('lists.close')}
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}

/**
 * Color, parent, reusable and archive of one list. On a list shared with me only the archive (in
 * my own sidebar) is mine.
 */
function ListOptions({
  list,
  lists,
  onChange,
}: Pick<ListSettingsModalProps, 'list' | 'lists' | 'onChange'>) {
  const { t } = useTranslation();
  const id = useId();
  const owner = list.role === 'owner';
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

  return (
    <div className="list-settings-panel">
      {owner ? (
        <>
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
        </>
      ) : (
        <>
          <p className="hint">{t('sharing.sharedBy', { owner: list.ownerName ?? '' })}</p>
          <button type="button" onClick={() => void save({ archived: true }, true)}>
            {t('lists.archive')}
          </button>
        </>
      )}
      {error && <p role="alert">{t('lists.actionError')}</p>}
    </div>
  );
}
