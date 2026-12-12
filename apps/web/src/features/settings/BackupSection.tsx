import {
  exportFileName,
  localIsoDate,
  MAX_IMPORT_BYTES,
  type ExportFormat,
  type ImportResult,
} from '@todo/shared';
import { useId, useState, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { api, ApiError } from '../../api/client';

/** Export the account (JSON or CSV) and import a JSON backup (added to what is there). */
export function BackupSection() {
  const { t } = useTranslation();
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function download(format: ExportFormat) {
    setError(null);
    setBusy(true);
    try {
      const blob = await api.transfer.download(format);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = exportFileName(localIsoDate(), format);
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError(t('backup.exportError'));
    } finally {
      setBusy(false);
    }
  }

  async function upload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setResult(null);
    if (file.size > MAX_IMPORT_BYTES) return setError(t('backup.tooBig'));
    setBusy(true);
    try {
      let data: unknown;
      try {
        data = JSON.parse(await file.text());
      } catch {
        setError(t('backup.notJson'));
        return;
      }
      setResult(await api.transfer.import(data));
    } catch (err) {
      setError(
        err instanceof ApiError && err.code === 'quota_exceeded'
          ? t('backup.quota')
          : err instanceof ApiError && err.status === 422
            ? t('backup.invalid')
            : t('backup.importError'),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby={`${id}-title`} className="settings-page">
      <h3 id={`${id}-title`}>{t('backup.title')}</h3>
      <p className="hint">{t('backup.hint')}</p>
      <div className="focus-actions">
        <button type="button" disabled={busy} onClick={() => void download('json')}>
          {t('backup.exportJson')}
        </button>
        <button type="button" disabled={busy} onClick={() => void download('csv')}>
          {t('backup.exportCsv')}
        </button>
      </div>
      <label htmlFor={`${id}-file`}>{t('backup.import')}</label>
      <input
        id={`${id}-file`}
        type="file"
        accept="application/json,.json"
        disabled={busy}
        onChange={(e) => void upload(e)}
      />
      <p className="hint">{t('backup.importHint')}</p>
      {result && (
        <p role="status">
          {t('backup.imported', {
            lists: result.lists,
            tasks: result.tasks,
            tags: result.tags,
          })}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
