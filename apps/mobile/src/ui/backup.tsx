import { exportFileName, localIsoDate, MAX_IMPORT_BYTES, type ImportResult } from '@todo/shared';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { dataErrorKey } from '../i18n/errors';
import { ApiError } from '../lib/api';
import { requestSync } from '../notifications';
import { todo } from '../session-context';
import { Body, Button, ErrorText } from './components';

/** Account backup: share a JSON export, or import one (added to what is there). */
export function BackupSettings() {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function exportBackup() {
    setError(null);
    setBusy(true);
    try {
      const data = await todo.transfer.export();
      const file = new File(Paths.cache, exportFileName(localIsoDate(), 'json'));
      if (file.exists) file.delete();
      file.create();
      await file.write(JSON.stringify(data));
      await Sharing.shareAsync(file.uri, {
        mimeType: 'application/json',
        dialogTitle: t('backup.exportJson'),
      });
    } catch (e) {
      setError(e instanceof ApiError ? dataErrorKey(e) : 'backup.exportError');
    } finally {
      setBusy(false);
    }
  }

  async function importBackup() {
    setError(null);
    setResult(null);
    // Some file managers label JSON as plain text or binary: accept any file and check it.
    const picked = await DocumentPicker.getDocumentAsync({
      type: '*/*',
      copyToCacheDirectory: true,
    });
    const asset = picked.canceled ? null : picked.assets[0];
    if (!asset) return;
    if ((asset.size ?? 0) > MAX_IMPORT_BYTES) return setError('backup.tooBig');
    setBusy(true);
    try {
      let data: unknown;
      try {
        data = JSON.parse(await new File(asset.uri).text());
      } catch {
        setError('backup.notJson');
        return;
      }
      setResult(await todo.transfer.import(data));
      requestSync(todo);
    } catch (e) {
      setError(
        e instanceof ApiError && e.code === 'quota_exceeded'
          ? 'backup.quota'
          : e instanceof ApiError && e.status === 422
            ? 'backup.invalid'
            : dataErrorKey(e),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: 8 }}>
      <Body muted>{t('backup.hint')}</Body>
      <Button
        title={t('backup.exportJson')}
        variant="plain"
        busy={busy}
        onPress={() => void exportBackup()}
      />
      <Button
        title={t('backup.import')}
        variant="plain"
        busy={busy}
        onPress={() => void importBackup()}
      />
      <Body muted>{t('backup.importHint')}</Body>
      {result && (
        <Body>
          {t('backup.imported', { lists: result.lists, tasks: result.tasks, tags: result.tags })}
        </Body>
      )}
      {error && <ErrorText>{t(error)}</ErrorText>}
    </View>
  );
}
