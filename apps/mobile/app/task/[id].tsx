import {
  MAX_TAGS_PER_TASK,
  TAG_COLORS,
  type ListDto,
  type SubtaskDto,
  type TagFullDto,
  type TaskDto,
  type UpdateTaskRequest,
} from '@todo/shared';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiError } from '../../src/lib/api';
import { dataErrorKey } from '../../src/i18n/errors';
import { byPosition, replaceById } from '../../src/lib/tasks';
import { undoQueue } from '../../src/lib/undo';
import { requestSync } from '../../src/notifications';
import { todo } from '../../src/session-context';
import { KeyboardAwareScrollView } from '../../src/ui/keyboard';
import { ReminderSection } from '../../src/ui/reminder';
import { RepeatEditor } from '../../src/ui/repeat';
import { ScheduleEditor } from '../../src/ui/schedule';
import { AssignSection } from '../../src/ui/sharing';
import { Body, Button, ErrorText, Loading } from '../../src/ui/components';
import { font, radius, useTheme } from '../../src/ui/theme';
import {
  AddField,
  CheckBox,
  ChoiceDialog,
  InlineEdit,
  PromptDialog,
  SectionTitle,
  StarButton,
  TagChip,
} from '../../src/ui/todo';

export default function TaskScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const theme = useTheme();
  const [task, setTask] = useState<TaskDto | null>(null);
  const [subtasks, setSubtasks] = useState<SubtaskDto[]>([]);
  const [tags, setTags] = useState<TagFullDto[]>([]);
  const [lists, setLists] = useState<ListDto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const [moving, setMoving] = useState(false);
  const [creatingTag, setCreatingTag] = useState(false);
  const [color, setColor] = useState<string>(TAG_COLORS[5]);

  const load = useCallback(() => {
    Promise.all([todo.tasks.get(id), todo.subtasks.of(id), todo.tags.all(), todo.lists.all()])
      .then(([loadedTask, loadedSubtasks, loadedTags, loadedLists]) => {
        setTask(loadedTask);
        setSubtasks(loadedSubtasks);
        setTags(loadedTags);
        setLists([...loadedLists].sort(byPosition));
        setError(null);
      })
      .catch((e: unknown) => {
        if (e instanceof ApiError && e.code === 'not_found') setGone(true);
        else setError(dataErrorKey(e));
      });
  }, [id]);

  useFocusEffect(load);

  /** Runs a call and shows its error; returns whether it worked. */
  async function attempt(action: () => Promise<void>) {
    try {
      await action();
      setError(null);
      return true;
    } catch (e) {
      setError(dataErrorKey(e));
      return false;
    }
  }

  // Completing, renaming or moving a task changes what the phone must remind.
  const update = (changes: UpdateTaskRequest) =>
    attempt(async () => {
      setTask(await todo.tasks.update(id, changes));
      requestSync(todo);
    });

  if (gone) {
    return (
      <SafeAreaView
        edges={['bottom']}
        style={[styles.fill, styles.pad, { backgroundColor: theme.bg }]}
      >
        <Body>{t('task.gone')}</Body>
        <Button title={t('common.cancel')} variant="plain" onPress={() => router.back()} />
      </SafeAreaView>
    );
  }
  if (!task) return error ? <ErrorText>{t(error)}</ErrorText> : <Loading />;

  const assigned = new Set(task.tags.map((tag) => tag.id));
  const taskList = lists.find((list) => list.id === task.listId);
  const listName = taskList?.name ?? '';

  function toggleTag(tagId: string) {
    if (!task) return;
    const next = assigned.has(tagId)
      ? task.tags.map((tag) => tag.id).filter((x) => x !== tagId)
      : [...task.tags.map((tag) => tag.id), tagId];
    void attempt(async () => setTask(await todo.tasks.setTags(id, next)));
  }

  function setSubtask(subtaskId: string, next: SubtaskDto | null) {
    setSubtasks((prev) => replaceById(prev, subtaskId, next));
  }

  /** Leaves at once; the list keeps the task hidden behind «Deshacer» until the delete commits. */
  function remove() {
    if (!task) return;
    undoQueue.offer(t('undo.deleted', { title: task.title }), () => undefined, {
      hiddenTaskId: task.id,
      commit: () => {
        todo.tasks
          .remove(task.id)
          .then(() => requestSync(todo))
          .catch(() => undefined);
      },
    });
    router.back();
  }

  return (
    <SafeAreaView edges={['bottom']} style={[styles.fill, { backgroundColor: theme.bg }]}>
      <KeyboardAwareScrollView contentContainerStyle={styles.content}>
        {error && <ErrorText>{t(error)}</ErrorText>}
        <View style={styles.titleRow}>
          <CheckBox
            checked={task.completed}
            label={t(task.completed ? 'tasks.uncomplete' : 'tasks.complete', { title: task.title })}
            onPress={() => void update({ completed: !task.completed })}
          />
          <View style={styles.fill}>
            <InlineEdit
              label={t('task.title')}
              value={task.title}
              large
              onSave={(title) => void update({ title: title.trim() })}
            />
          </View>
          <StarButton
            starred={task.starred}
            label={t(task.starred ? 'tasks.unstar' : 'tasks.star', { title: task.title })}
            onPress={() => void update({ starred: !task.starred })}
          />
        </View>
        {listName !== '' && <Body muted>{t('task.list', { name: listName })}</Body>}

        <AssignSection task={task} list={taskList} onChange={setTask} />

        <SectionTitle>{t('schedule.title')}</SectionTitle>
        <ScheduleEditor task={task} onSave={(changes) => void update(changes)} />
        <RepeatEditor task={task} onSave={(recurrence) => void update({ recurrence })} />

        <SectionTitle>{t('reminders.title')}</SectionTitle>
        <ReminderSection task={task} onChange={setTask} />
        {!task.completed && (
          <Button
            title={t('focus.onThisTask')}
            variant="plain"
            onPress={() => router.push({ pathname: '/focus', params: { task: task.id } })}
          />
        )}

        <SectionTitle>{t('task.subtasks')}</SectionTitle>
        {[...subtasks].sort(byPosition).map((subtask) => (
          <View
            key={subtask.id}
            style={[styles.subtask, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <CheckBox
              checked={subtask.completed}
              label={t(subtask.completed ? 'tasks.uncomplete' : 'tasks.complete', {
                title: subtask.title,
              })}
              onPress={() =>
                void attempt(async () =>
                  setSubtask(
                    subtask.id,
                    await todo.subtasks.update(subtask.id, { completed: !subtask.completed }),
                  ),
                )
              }
            />
            <Text
              style={[
                styles.fill,
                styles.subtaskText,
                { color: subtask.completed ? theme.text2 : theme.text },
                subtask.completed && styles.done,
              ]}
            >
              {subtask.title}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('task.subtaskDelete', { title: subtask.title })}
              hitSlop={10}
              onPress={() =>
                void attempt(async () => {
                  await todo.subtasks.remove(subtask.id);
                  setSubtask(subtask.id, null);
                })
              }
            >
              <Text style={[styles.remove, { color: theme.text2 }]}>×</Text>
            </Pressable>
          </View>
        ))}
        <AddField
          label={t('task.subtaskAdd')}
          onSubmit={(title) =>
            attempt(async () => {
              const created = await todo.subtasks.create(id, title);
              setSubtasks((prev) => [...prev, created]);
            })
          }
        />

        <SectionTitle>{t('task.tags')}</SectionTitle>
        {tags.length === 0 && <Body muted>{t('task.noTags')}</Body>}
        <View style={styles.chips}>
          {tags.map((tag) => (
            <TagChip
              key={tag.id}
              tag={tag}
              selected={assigned.has(tag.id)}
              onPress={() => toggleTag(tag.id)}
            />
          ))}
        </View>
        <Button
          title={`+ ${t('task.tagNew')}`}
          variant="plain"
          onPress={() => setCreatingTag(true)}
        />

        <SectionTitle>{t('task.notes')}</SectionTitle>
        <InlineEdit
          label={t('task.notes')}
          placeholder={t('task.notesPlaceholder')}
          value={task.notes ?? ''}
          multiline
          onSave={(notes) => void update({ notes: notes.trim() ? notes : null })}
        />

        <Button title={t('task.move')} variant="plain" onPress={() => setMoving(true)} />
        <Button title={t('task.delete')} variant="plain" onPress={remove} />
      </KeyboardAwareScrollView>

      <ChoiceDialog
        visible={moving}
        title={t('task.moveTitle')}
        options={lists
          .filter((list) => list.id !== task.listId)
          .map((list) => ({ key: list.id, label: list.name }))}
        onPick={(listId) => void update({ listId })}
        onClose={() => setMoving(false)}
      />
      <PromptDialog
        visible={creatingTag}
        title={t('task.tagNew')}
        label={t('task.tagName')}
        confirm={t('common.create')}
        onClose={() => setCreatingTag(false)}
        onSubmit={async (name) => {
          try {
            const created = await todo.tags.create({ name, color });
            setTags((prev) => [...prev, created]);
            if (task.tags.length < MAX_TAGS_PER_TASK) {
              setTask(
                await todo.tasks.setTags(id, [...task.tags.map((tag) => tag.id), created.id]),
              );
            }
            return null;
          } catch (e) {
            return t(dataErrorKey(e));
          }
        }}
      >
        <View style={styles.palette} accessibilityRole="radiogroup">
          {TAG_COLORS.map((option, index) => (
            <Pressable
              key={option}
              accessibilityRole="radio"
              accessibilityLabel={t('task.tagColor', { color: t(`colors.${index}`) })}
              accessibilityState={{ checked: color === option }}
              onPress={() => setColor(option)}
              style={[
                styles.swatch,
                { backgroundColor: option },
                color === option && { borderColor: theme.text, borderWidth: 3 },
              ]}
            />
          ))}
        </View>
      </PromptDialog>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  pad: { padding: 24, gap: 16 },
  content: { padding: 16, gap: 10, paddingBottom: 40 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  subtask: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  subtaskText: { fontFamily: font.regular, fontSize: 16 },
  done: { textDecorationLine: 'line-through' },
  remove: { fontFamily: font.regular, fontSize: 22, paddingHorizontal: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  palette: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  swatch: { width: 32, height: 32, borderRadius: 16 },
});
