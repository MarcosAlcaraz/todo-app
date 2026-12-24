import { initialsOf, type TagDto, type TaskDto } from '@todo/shared';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { formatReminder } from '../lib/reminders';
import { Button, ErrorText } from './components';
import { ScheduleMeta } from './schedule';
import { font, radius, useTheme } from './theme';

/** Round check box; `label` is what a screen reader announces. */
export function CheckBox({
  checked,
  label,
  onPress,
}: {
  checked: boolean;
  label: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
      hitSlop={10}
      onPress={onPress}
      style={[
        styles.check,
        { borderColor: checked ? theme.accent : theme.text2 },
        checked && { backgroundColor: theme.accent },
      ]}
    >
      {checked && <Text style={[styles.checkMark, { color: theme.onAccent }]}>✓</Text>}
    </Pressable>
  );
}

export function StarButton({
  starred,
  label,
  onPress,
}: {
  starred: boolean;
  label: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: starred }}
      hitSlop={10}
      onPress={onPress}
    >
      <Text style={[styles.star, { color: starred ? theme.accent : theme.text2 }]}>
        {starred ? '★' : '☆'}
      </Text>
    </Pressable>
  );
}

export function TagChip({
  tag,
  selected = true,
  onPress,
  label,
}: {
  tag: TagDto;
  selected?: boolean;
  onPress?: () => void;
  label?: string;
}) {
  const theme = useTheme();
  const chip = (
    <View
      style={[
        styles.chip,
        { borderColor: tag.color },
        selected ? { backgroundColor: tag.color } : { backgroundColor: 'transparent' },
      ]}
    >
      <Text style={[styles.chipText, { color: selected ? '#ffffff' : theme.text }]}>
        {tag.name}
      </Text>
    </View>
  );
  if (!onPress) return chip;
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label ?? tag.name}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
    >
      {chip}
    </Pressable>
  );
}

/** Round badge with a person's initials (rows, people, assignment). */
export function Avatar({ name, size = 24 }: { name: string; size?: number }) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.avatar,
        { width: size, height: size, borderRadius: size / 2, borderColor: theme.accent },
      ]}
    >
      <Text style={[styles.avatarText, { color: theme.accent, fontSize: size * 0.42 }]}>
        {initialsOf(name)}
      </Text>
    </View>
  );
}

/** One task in a list: check box, title with stars/tags/subtask progress, and the star. */
export function TaskRow({
  task,
  onToggle,
  onStar,
  onOpen,
  listName,
}: {
  task: TaskDto;
  onToggle: () => void;
  onStar: () => void;
  onOpen: () => void;
  /** Shown in cross-list views (Today, Upcoming, Completed). */
  listName?: string;
}) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const reminder =
    task.reminder?.status === 'pending' && !task.completed ? task.reminder.remindAt : null;
  const hasMeta =
    Boolean(listName) ||
    task.tags.length > 0 ||
    task.subtaskTotal > 0 ||
    reminder !== null ||
    task.dueDate !== null ||
    task.priority > 0 ||
    task.someday ||
    task.startDate !== null ||
    task.assignee !== null;
  return (
    <View style={[styles.row, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <CheckBox
        checked={task.completed}
        label={t(task.completed ? 'tasks.uncomplete' : 'tasks.complete', { title: task.title })}
        onPress={onToggle}
      />
      <Pressable accessibilityRole="button" style={styles.rowMain} onPress={onOpen}>
        <Text
          style={[
            styles.rowTitle,
            { color: task.completed ? theme.text2 : theme.text },
            task.completed && styles.done,
          ]}
        >
          {task.title}
        </Text>
        {hasMeta && (
          <View style={styles.meta}>
            {listName ? (
              <Text style={[styles.metaText, { color: theme.text2 }]}>{listName}</Text>
            ) : null}
            <ScheduleMeta task={task} />
            {reminder && (
              <Text style={[styles.metaText, { color: theme.accent }]}>
                {t('reminders.badge', { when: formatReminder(reminder, i18n.language) })}
              </Text>
            )}
            {task.subtaskTotal > 0 && (
              <Text style={[styles.metaText, { color: theme.text2 }]}>
                {t('tasks.subtaskCount', { done: task.subtaskDone, total: task.subtaskTotal })}
              </Text>
            )}
            {task.tags.map((tag) => (
              <TagChip key={tag.id} tag={tag} />
            ))}
            {task.assignee && (
              <View
                accessible
                accessibilityLabel={t('assign.rowLabel', { name: task.assignee.username })}
              >
                <Avatar name={task.assignee.username} size={20} />
              </View>
            )}
          </View>
        )}
      </Pressable>
      <StarButton
        starred={task.starred}
        label={t(task.starred ? 'tasks.unstar' : 'tasks.star', { title: task.title })}
        onPress={onStar}
      />
    </View>
  );
}

/** Pressable row for menus and lists: text plus an optional trailing hint. */
export function ListRow({
  title,
  onPress,
  onLongPress,
  leading,
  trailing,
  indent = false,
  accessibilityHint,
  accessibilityLabel,
}: {
  title: string;
  onPress: () => void;
  onLongPress?: () => void;
  leading?: ReactNode;
  trailing?: ReactNode;
  /** Sub-list: shown indented under its parent. */
  indent?: boolean;
  accessibilityHint?: string;
  accessibilityLabel?: string;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={accessibilityHint}
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [
        styles.row,
        indent && styles.indent,
        { backgroundColor: theme.surface, borderColor: theme.border, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      {leading}
      <Text style={[styles.rowTitle, styles.rowMain, { color: theme.text }]}>{title}</Text>
      {trailing}
    </Pressable>
  );
}

/** Color dot of a list (hollow when it has none). */
export function ListDot({ color }: { color: string | null }) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.dot,
        color ? { backgroundColor: color } : { borderWidth: 1.5, borderColor: theme.border },
      ]}
    />
  );
}

export function SectionTitle({ children, onPress }: { children: ReactNode; onPress?: () => void }) {
  const theme = useTheme();
  return (
    <Text
      accessibilityRole={onPress ? 'button' : 'header'}
      onPress={onPress}
      style={[styles.section, { color: theme.text2 }]}
    >
      {children}
    </Text>
  );
}

/** Single-line input that submits with the keyboard's send key and clears itself on success. */
export function AddField({
  label,
  onSubmit,
}: {
  label: string;
  onSubmit: (text: string) => Promise<boolean>;
}) {
  const theme = useTheme();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit() {
    const value = text.trim();
    if (!value || busy) return;
    setBusy(true);
    if (await onSubmit(value)) setText('');
    setBusy(false);
  }
  return (
    <TextInput
      accessibilityLabel={label}
      placeholder={`+ ${label}`}
      placeholderTextColor={theme.text2}
      value={text}
      onChangeText={setText}
      onSubmitEditing={submit}
      submitBehavior="submit"
      returnKeyType="done"
      editable={!busy}
      style={[
        styles.input,
        { color: theme.text, backgroundColor: theme.surface, borderColor: theme.border },
      ]}
    />
  );
}

/** Text input that saves when it loses focus (only if the value changed). */
export function InlineEdit({
  label,
  value,
  onSave,
  multiline,
  placeholder,
  large,
}: {
  label: string;
  value: string;
  onSave: (text: string) => void;
  multiline?: boolean;
  placeholder?: string;
  large?: boolean;
}) {
  const theme = useTheme();
  const [draft, setDraft] = useState(value);
  const [seen, setSeen] = useState(value);
  // A new value from the server replaces the draft (the user is not typing at that moment).
  if (value !== seen) {
    setSeen(value);
    setDraft(value);
  }
  return (
    <TextInput
      accessibilityLabel={label}
      placeholder={placeholder}
      placeholderTextColor={theme.text2}
      value={draft}
      onChangeText={setDraft}
      onEndEditing={() => {
        if (draft !== value) onSave(draft);
      }}
      multiline={multiline}
      style={[
        styles.input,
        large && styles.large,
        multiline && styles.multiline,
        { color: theme.text, backgroundColor: theme.surface, borderColor: theme.border },
      ]}
    />
  );
}

function Sheet({
  visible,
  title,
  onClose,
  children,
  top = false,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Sheets with a text field sit high, where the keyboard never covers them. */
  top?: boolean;
}) {
  const theme = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.backdrop, top && styles.backdropTop]}>
        <View style={[styles.sheet, { backgroundColor: theme.surface }]}>
          <Text accessibilityRole="header" style={[styles.sheetTitle, { color: theme.text }]}>
            {title}
          </Text>
          {children}
        </View>
      </View>
    </Modal>
  );
}

/**
 * Asks for a name (Android has no Alert.prompt). `onSubmit` returns an error message to show,
 * or null when done.
 */
export function PromptDialog({
  visible,
  title,
  label,
  initial = '',
  confirm,
  onSubmit,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  label: string;
  initial?: string;
  confirm: string;
  onSubmit: (text: string) => Promise<string | null>;
  onClose: () => void;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [text, setText] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setText(initial);
      setError(null);
      setBusy(false);
    }
  }
  async function submit() {
    if (busy) return;
    setBusy(true);
    const message = await onSubmit(text.trim());
    setBusy(false);
    if (message) setError(message);
    else onClose();
  }
  return (
    <Sheet visible={visible} title={title} onClose={onClose} top>
      <TextInput
        accessibilityLabel={label}
        placeholder={label}
        placeholderTextColor={theme.text2}
        value={text}
        onChangeText={setText}
        onSubmitEditing={submit}
        autoFocus
        style={[
          styles.input,
          { color: theme.text, backgroundColor: theme.bg, borderColor: theme.border },
        ]}
      />
      {children}
      {error && <ErrorText>{error}</ErrorText>}
      <Button title={confirm} onPress={submit} busy={busy} />
      <Button title={t('common.cancel')} onPress={onClose} variant="plain" />
    </Sheet>
  );
}

/** Pick one option from a short list. */
export function ChoiceDialog({
  visible,
  title,
  options,
  onPick,
  onClose,
}: {
  visible: boolean;
  title: string;
  options: { key: string; label: string }[];
  onPick: (key: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Sheet visible={visible} title={title} onClose={onClose}>
      {options.map((option) => (
        <ListRow
          key={option.key}
          title={option.label}
          onPress={() => {
            onClose();
            onPick(option.key);
          }}
        />
      ))}
      <Button title={t('common.cancel')} onPress={onClose} variant="plain" />
    </Sheet>
  );
}

/** Small text button for headers (⋯, Cuenta). */
export function HeaderButton({
  title,
  label,
  onPress,
}: {
  title: string;
  label: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={12} onPress={onPress}>
      <Text style={[styles.headerButton, { color: theme.accent }]}>{title}</Text>
    </Pressable>
  );
}

/** Small header icon shown while a newer version exists: an arrow with an accent dot. */
export function UpdateButton({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={label}
      hitSlop={12}
      onPress={onPress}
      style={[styles.updateButton, { borderColor: theme.accent }]}
    >
      <Text style={[styles.updateArrow, { color: theme.accent }]}>↓</Text>
      <View style={[styles.updateDot, { backgroundColor: theme.accent, borderColor: theme.bg }]} />
    </Pressable>
  );
}

export const listStyles = StyleSheet.create({
  content: { padding: 16, gap: 8, paddingBottom: 32 },
  footer: { padding: 16, gap: 8 },
});

const styles = StyleSheet.create({
  avatar: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  avatarText: { fontFamily: font.semibold },
  indent: { marginLeft: 24 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMark: { fontSize: 14, fontFamily: font.bold, lineHeight: 16 },
  star: { fontFamily: font.regular, fontSize: 22 },
  chip: { borderWidth: 1, borderRadius: radius.lg, paddingHorizontal: 8, paddingVertical: 2 },
  chipText: { fontSize: 12, fontFamily: font.semibold },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 52,
  },
  rowMain: { flex: 1, gap: 4 },
  rowTitle: { fontFamily: font.regular, fontSize: 16 },
  done: { textDecorationLine: 'line-through' },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  metaText: { fontFamily: font.regular, fontSize: 12 },
  section: { fontSize: 14, fontFamily: font.semibold, marginTop: 12, marginBottom: 2 },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: font.regular,
    fontSize: 16,
  },
  large: { fontSize: 20, fontFamily: font.semibold },
  multiline: { minHeight: 96, textAlignVertical: 'top' },
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  backdropTop: { justifyContent: 'flex-start', paddingTop: 72 },
  sheet: { borderRadius: radius.lg, padding: 20, gap: 12 },
  sheetTitle: { fontSize: 20, fontFamily: font.bold },
  headerButton: { fontSize: 16, fontFamily: font.semibold, paddingHorizontal: 4 },
  updateButton: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  updateArrow: { fontSize: 14, fontFamily: font.semibold, lineHeight: 16 },
  updateDot: {
    position: 'absolute',
    top: -3,
    right: -3,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
  },
});
