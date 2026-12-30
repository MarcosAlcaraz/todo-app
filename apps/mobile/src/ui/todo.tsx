import { initialsOf, type SubtaskDto, type TagDto, type TaskDto } from '@todo/shared';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Modal, Pressable, StyleSheet, Text, Vibration, View } from 'react-native';
import { uses24h } from '../clock';
import { formatReminder } from '../lib/reminders';
import { Button } from './components';
import { TextField } from './field';
import { Icon, type IconName } from './icon';
import { ScheduleMeta } from './schedule';
import { LIFT_MS } from './row-drag';
import { SwipeRow, type SwipeAction } from './swipe';
import { font, radius, useTheme } from './theme';

/** Round check box; `label` is what a screen reader announces. Checking it pops and vibrates. */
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
  const [scale] = useState(() => new Animated.Value(1));
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
      hitSlop={12}
      onPress={() => {
        if (!checked) {
          Vibration.vibrate(12);
          Animated.sequence([
            Animated.timing(scale, { toValue: 1.25, duration: 90, useNativeDriver: true }),
            Animated.spring(scale, { toValue: 1, bounciness: 14, useNativeDriver: true }),
          ]).start();
        }
        onPress();
      }}
    >
      <Animated.View
        style={[
          styles.check,
          { borderColor: checked ? theme.accent : theme.text2, transform: [{ scale }] },
          checked && { backgroundColor: theme.accent },
        ]}
      >
        {checked && <Icon name="checkmark" size={16} color={theme.onAccent} />}
      </Animated.View>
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

/** What a row of a list that can be reordered adds: the long press, and the same without dragging. */
export interface RowMoves {
  onLift: () => void;
  onLetGo: () => void;
  /** Extra actions for screen readers («Subir», «Convertir en subtarea»…). */
  steps: { name: string; label: string; onPress: () => void }[];
}

/** Press props of a row that can be lifted (none when it cannot). */
const liftProps = (moves?: RowMoves) =>
  moves && { onLongPress: moves.onLift, delayLongPress: LIFT_MS, onPressOut: moves.onLetGo };

/**
 * One task in a list: check box, title with its details, and the gestures: swipe right to complete,
 * left for «Mañana» and «Borrar». The star is only shown when set (it is changed in the task).
 */
export function TaskRow({
  task,
  onToggle,
  onOpen,
  onTomorrow,
  onDelete,
  listName,
  moves,
}: {
  task: TaskDto;
  onToggle: () => void;
  onOpen: () => void;
  /** Swipe left: move the due date to tomorrow. */
  onTomorrow?: () => void;
  /** Swipe left: delete (the screen offers «Deshacer»). */
  onDelete?: () => void;
  /** Shown in cross-list views (Today, Upcoming, Completed). */
  listName?: string;
  /** Only where the tasks can be reordered. */
  moves?: RowMoves;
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

  const actions: SwipeAction[] = [
    ...(onTomorrow && !task.completed
      ? [
          {
            key: 'tomorrow',
            label: t('tasks.swipeTomorrow'),
            icon: 'sunny-outline' as const,
            color: theme.star,
            onPress: onTomorrow,
          },
        ]
      : []),
    ...(onDelete
      ? [
          {
            key: 'delete',
            label: t('common.delete'),
            icon: 'trash-outline' as const,
            color: theme.danger,
            onPress: onDelete,
          },
        ]
      : []),
  ];
  const a11yActions = [
    { name: 'toggle', label: t(task.completed ? 'tasks.uncompleteShort' : 'tasks.completeShort') },
    ...actions.map((action) => ({ name: action.key, label: action.label })),
    ...(moves?.steps ?? []).map(({ name, label }) => ({ name, label })),
  ];

  const row = (
    <View style={[styles.row, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <CheckBox
        checked={task.completed}
        label={t(task.completed ? 'tasks.uncomplete' : 'tasks.complete', { title: task.title })}
        onPress={onToggle}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityHint={t('tasks.rowHint')}
        accessibilityActions={a11yActions}
        onAccessibilityAction={(e) => {
          const name = e.nativeEvent.actionName;
          if (name === 'toggle') onToggle();
          actions.find((action) => action.key === name)?.onPress();
          moves?.steps.find((step) => step.name === name)?.onPress();
        }}
        style={styles.rowMain}
        onPress={onOpen}
        {...liftProps(moves)}
      >
        <Text
          style={[
            styles.rowTitle,
            { color: task.completed ? theme.text2 : theme.text },
            task.completed && styles.done,
          ]}
        >
          {task.starred && (
            <Text style={{ color: theme.star }} accessibilityLabel={t('task.starred')}>
              {'★ '}
            </Text>
          )}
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
                {t('reminders.badge', {
                  when: formatReminder(reminder, i18n.language, uses24h()),
                })}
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
      <Icon name="chevron-forward" size={18} color={theme.border} />
    </View>
  );
  return (
    <SwipeRow
      onSwipeRight={onToggle}
      rightLabel={t(task.completed ? 'tasks.uncompleteShort' : 'tasks.completeShort')}
      actions={actions}
    >
      {row}
    </SwipeRow>
  );
}

/**
 * A subtask under its task: check box and title. Swiping right completes it and tapping opens the
 * task, where it is renamed or deleted.
 */
export function SubtaskRow({
  subtask,
  taskTitle,
  onToggle,
  onOpen,
  moves,
}: {
  subtask: SubtaskDto;
  taskTitle: string;
  onToggle: () => void;
  onOpen: () => void;
  moves?: RowMoves;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { title, completed } = subtask;
  const toggleLabel = t(completed ? 'tasks.uncompleteShort' : 'tasks.completeShort');
  return (
    <View style={styles.subtaskIndent}>
      <SwipeRow onSwipeRight={onToggle} rightLabel={toggleLabel}>
        <View
          style={[
            styles.row,
            styles.subtaskRow,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <CheckBox
            checked={completed}
            label={t(completed ? 'tasks.uncomplete' : 'tasks.complete', { title })}
            onPress={onToggle}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('tasks.subtaskOpen', { title, task: taskTitle })}
            accessibilityActions={[
              { name: 'toggle', label: toggleLabel },
              ...(moves?.steps ?? []).map(({ name, label }) => ({ name, label })),
            ]}
            onAccessibilityAction={(e) => {
              const name = e.nativeEvent.actionName;
              if (name === 'toggle') onToggle();
              moves?.steps.find((step) => step.name === name)?.onPress();
            }}
            style={styles.rowMain}
            onPress={onOpen}
            {...liftProps(moves)}
          >
            <Text
              style={[
                styles.subtaskTitle,
                { color: completed ? theme.text2 : theme.text },
                completed && styles.done,
              ]}
            >
              {title}
            </Text>
          </Pressable>
        </View>
      </SwipeRow>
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
  onMore,
  moreLabel,
}: {
  title: string;
  onPress: () => void;
  onLongPress?: () => void;
  leading?: ReactNode;
  trailing?: ReactNode;
  /** Visible «⋮» button with the item's options (same as the long press). */
  onMore?: () => void;
  moreLabel?: string;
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
      {onMore && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={moreLabel}
          hitSlop={10}
          onPress={onMore}
          style={styles.more}
        >
          <Icon name="ellipsis-vertical" size={18} color={theme.text2} />
        </Pressable>
      )}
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
  hint,
  placeholder,
  onSubmit,
}: {
  label: string;
  hint?: string;
  placeholder?: string;
  onSubmit: (text: string) => Promise<boolean>;
}) {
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
    <TextField
      grow
      accessibleName={label}
      icon="add-circle-outline"
      placeholder={placeholder ?? label}
      hint={hint}
      value={text}
      onChangeText={setText}
      onSubmitEditing={submit}
      submitBehavior="submit"
      returnKeyType="done"
      editable={!busy}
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
  hint,
  showLabel = false,
  icon,
}: {
  label: string;
  value: string;
  onSave: (text: string) => void;
  multiline?: boolean;
  placeholder?: string;
  large?: boolean;
  hint?: string;
  showLabel?: boolean;
  icon?: IconName;
}) {
  const [draft, setDraft] = useState(value);
  const [seen, setSeen] = useState(value);
  // A new value from the server replaces the draft (the user is not typing at that moment).
  if (value !== seen) {
    setSeen(value);
    setDraft(value);
  }
  return (
    <TextField
      label={showLabel ? label : undefined}
      accessibleName={label}
      hint={hint}
      icon={icon}
      placeholder={placeholder}
      value={draft}
      onChangeText={setDraft}
      onEndEditing={() => {
        if (draft !== value) onSave(draft);
      }}
      multiline={multiline}
      grow={!multiline}
      returnKeyType={multiline ? undefined : 'done'}
      large={large}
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
  placeholder,
  hint,
}: {
  visible: boolean;
  title: string;
  label: string;
  /** An example of what to write. */
  placeholder?: string;
  /** What the text is for or what happens next. */
  hint?: string;
  initial?: string;
  confirm: string;
  onSubmit: (text: string) => Promise<string | null>;
  onClose: () => void;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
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
      <TextField
        label={label}
        placeholder={placeholder ?? label}
        hint={hint}
        error={error}
        value={text}
        onChangeText={setText}
        onSubmitEditing={submit}
        autoFocus
      />
      {children}
      <Button title={confirm} onPress={submit} busy={busy} />
      <Button title={t('common.cancel')} onPress={onClose} variant="plain" />
    </Sheet>
  );
}

export interface Choice {
  key: string;
  label: string;
  /** One line under the label: what the option does. */
  hint?: string;
  icon?: IconName;
  /** Shown in red (delete, leave…). */
  destructive?: boolean;
  /** The current value (✓). */
  selected?: boolean;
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
  options: Choice[];
  onPick: (key: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <Sheet visible={visible} title={title} onClose={onClose}>
      {options.map((option) => {
        const color = option.destructive ? theme.danger : theme.text;
        return (
          <Pressable
            key={option.key}
            accessibilityRole="button"
            accessibilityLabel={option.label}
            accessibilityHint={option.hint}
            accessibilityState={{ selected: option.selected }}
            onPress={() => {
              onClose();
              onPick(option.key);
            }}
            style={({ pressed }) => [
              styles.choice,
              { borderColor: theme.border, opacity: pressed ? 0.7 : 1 },
            ]}
          >
            {option.icon && (
              <Icon
                name={option.icon}
                size={20}
                color={option.destructive ? theme.danger : theme.text2}
              />
            )}
            <View style={styles.rowMain}>
              <Text style={[styles.rowTitle, { color }]}>{option.label}</Text>
              {option.hint && (
                <Text style={[styles.metaText, styles.choiceHint, { color: theme.text2 }]}>
                  {option.hint}
                </Text>
              )}
            </View>
            {option.selected && <Icon name="checkmark" size={20} color={theme.accent} />}
          </Pressable>
        );
      })}
      <Button title={t('common.cancel')} onPress={onClose} variant="plain" />
    </Sheet>
  );
}

/** Friendly empty screen: what goes here and how to start. */
export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: IconName;
  title: string;
  body: string;
  action?: { label: string; onPress: () => void };
}) {
  const theme = useTheme();
  return (
    <View style={styles.empty}>
      <View
        style={[styles.emptyIcon, { backgroundColor: theme.surface, borderColor: theme.border }]}
      >
        <Icon name={icon} size={30} color={theme.accent} />
      </View>
      <Text accessibilityRole="header" style={[styles.emptyTitle, { color: theme.text }]}>
        {title}
      </Text>
      <Text style={[styles.emptyBody, { color: theme.text2 }]}>{body}</Text>
      {action && <Button title={action.label} variant="plain" onPress={action.onPress} />}
    </View>
  );
}

/** Small text button for headers (⋯, Cuenta). */
export function HeaderButton({
  title,
  icon,
  label,
  onPress,
}: {
  title?: string;
  /** An icon instead of the text (search, options…). */
  icon?: IconName;
  label: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={12}
      onPress={onPress}
      style={styles.headerIcon}
    >
      {icon ? (
        <Icon name={icon} size={24} color={theme.accent} />
      ) : (
        <Text style={[styles.headerButton, { color: theme.accent }]}>{title}</Text>
      )}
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
  subtaskIndent: { marginLeft: 40 },
  subtaskRow: { minHeight: 44, paddingVertical: 8 },
  subtaskTitle: { fontFamily: font.regular, fontSize: 15 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  more: { paddingHorizontal: 4, paddingVertical: 4 },

  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  choiceHint: { fontSize: 13, lineHeight: 18 },
  headerIcon: { padding: 2 },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 40, paddingHorizontal: 24 },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: { fontFamily: font.semibold, fontSize: 18, textAlign: 'center' },
  emptyBody: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, textAlign: 'center' },
  check: {
    width: 26,
    height: 26,
    borderRadius: 13,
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
