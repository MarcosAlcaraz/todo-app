import { localIsoDate, SNOOZE_MINUTES } from '@todo/shared';
import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import i18n from './i18n';
import * as SecureStore from 'expo-secure-store';
import {
  desiredReminders,
  deviceTimeZone,
  fetchEverything,
  planSync,
  REMINDER_PREFIX,
  todayCount,
} from './lib/reminders';
import type { TodoApi } from './lib/todo-api';

/** Android channel of task reminders (users can tune it in the system settings). */
const CHANNEL = 'reminders';
const BACKGROUND_TASK = 'todo.reminders.sync';
/** Minutes between background syncs; Android treats it as a minimum and may wait longer. */
const BACKGROUND_INTERVAL_MIN = 60;

// Show reminders even with the app open.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/** Category of reminder notifications: carries the «Snooze» button (reminders-plus). */
const CATEGORY = 'reminder';
export const SNOOZE_ACTION = 'snooze';
/** Minutes of the notification's «Snooze» button. */
export const NOTIFICATION_SNOOZE = SNOOZE_MINUTES[0]!;

let channelReady: Promise<unknown> | null = null;
const ensureChannel = () =>
  (channelReady ??= Promise.all([
    Notifications.setNotificationChannelAsync(CHANNEL, {
      name: i18n.t('reminders.channel'),
      importance: Notifications.AndroidImportance.HIGH,
    }),
    Notifications.setNotificationCategoryAsync(CATEGORY, [
      {
        identifier: SNOOZE_ACTION,
        buttonTitle: i18n.t('reminders.snooze', { count: NOTIFICATION_SNOOZE }),
        options: { opensAppToForeground: false },
      },
    ]),
  ]));

const BADGE_KEY = 'todo.badge';
/** Whether the launcher icon shows today's count (on by default). */
export async function badgeEnabled() {
  return (await SecureStore.getItemAsync(BADGE_KEY)) !== 'off';
}
export async function setBadgeEnabled(on: boolean) {
  await SecureStore.setItemAsync(BADGE_KEY, on ? 'on' : 'off');
  if (!on) await Notifications.setBadgeCountAsync(0).catch(() => false);
}

export async function notificationsAllowed() {
  return (await Notifications.getPermissionsAsync()).granted;
}

/** Asks once (Android 13+ shows the system dialog); returns whether reminders can be shown. */
export async function askNotificationPermission() {
  await ensureChannel();
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

async function scheduledReminders() {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  return all
    .filter((n) => n.identifier.startsWith(REMINDER_PREFIX))
    .map((n) => {
      const at = n.content.data?.at;
      return {
        id: n.identifier,
        at: typeof at === 'number' ? at : null,
        title: n.content.title ?? undefined,
      };
    });
}

let running: Promise<void> | null = null;

/**
 * Makes the phone's scheduled notifications match the pending reminders on the server. One run at
 * a time; network errors leave what is scheduled untouched.
 */
export function syncReminders(todo: Pick<TodoApi, 'lists' | 'tasks'>): Promise<void> {
  running ??= (async () => {
    try {
      if (!(await notificationsAllowed())) return;
      await ensureChannel();
      const everything = await fetchEverything(todo);
      if (await badgeEnabled()) {
        await Notifications.setBadgeCountAsync(todayCount(everything, localIsoDate())).catch(
          () => false,
        );
      }
      const desired = desiredReminders(everything, Date.now());
      const { cancel, schedule } = planSync(await scheduledReminders(), desired);
      for (const id of cancel) await Notifications.cancelScheduledNotificationAsync(id);
      for (const reminder of schedule) {
        await Notifications.scheduleNotificationAsync({
          identifier: reminder.id,
          content: {
            title: reminder.title,
            body: reminder.listName,
            data: { taskId: reminder.taskId, at: reminder.at },
            categoryIdentifier: CATEGORY,
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: reminder.at,
            channelId: CHANNEL,
          },
        });
      }
    } finally {
      running = null;
    }
  })();
  return running;
}

let pending: ReturnType<typeof setTimeout> | null = null;
/** Sync a moment after the last change (several quick edits cause one sync). */
export function requestSync(todo: Pick<TodoApi, 'lists' | 'tasks'>) {
  if (pending) clearTimeout(pending);
  pending = setTimeout(() => {
    pending = null;
    syncReminders(todo).catch(() => undefined);
  }, 1500);
}

/**
 * «Snooze» from a notification: asks the server to move the reminder (so the web gets it too) and,
 * whatever happens there, schedules the local one again `NOTIFICATION_SNOOZE` minutes from now.
 */
export async function snoozeFromNotification(
  todo: Pick<TodoApi, 'lists' | 'tasks' | 'reminders'>,
  response: Notifications.NotificationResponse,
) {
  const request = response.notification.request;
  const taskId = taskIdOf(response);
  if (!taskId) return;
  await Notifications.dismissNotificationAsync(request.identifier).catch(() => undefined);
  const at = Date.now() + NOTIFICATION_SNOOZE * 60_000;
  await ensureChannel();
  await Notifications.scheduleNotificationAsync({
    identifier: request.identifier,
    content: {
      title: request.content.title ?? undefined,
      body: request.content.body ?? undefined,
      data: { ...request.content.data, at },
      categoryIdentifier: CATEGORY,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: at,
      channelId: CHANNEL,
    },
  }).catch(() => undefined);
  try {
    await todo.reminders.snooze(taskId, NOTIFICATION_SNOOZE, deviceTimeZone());
  } catch {
    // Offline: the local notification above still fires; the next sync settles it.
  }
}

/** Removes every reminder this app scheduled (logout, change of server). */
export async function clearReminders() {
  for (const { id } of await scheduledReminders()) {
    await Notifications.cancelScheduledNotificationAsync(id);
  }
}

/**
 * Background sync so reminders set from the web reach the phone without opening the app. The
 * executor is provided by the session module (it needs the saved server and tokens).
 */
export function defineBackgroundSync(run: () => Promise<void>) {
  TaskManager.defineTask(BACKGROUND_TASK, async () => {
    try {
      await run();
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch {
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
}

export async function startBackgroundSync() {
  if ((await BackgroundTask.getStatusAsync()) !== BackgroundTask.BackgroundTaskStatus.Available)
    return;
  if (await TaskManager.isTaskRegisteredAsync(BACKGROUND_TASK)) return;
  await BackgroundTask.registerTaskAsync(BACKGROUND_TASK, {
    minimumInterval: BACKGROUND_INTERVAL_MIN,
  });
}

export async function stopBackgroundSync() {
  if (await TaskManager.isTaskRegisteredAsync(BACKGROUND_TASK)) {
    await BackgroundTask.unregisterTaskAsync(BACKGROUND_TASK);
  }
}

/** Task id carried by a tapped reminder, if any. */
export function taskIdOf(response: Notifications.NotificationResponse | null | undefined) {
  const taskId = response?.notification.request.content.data?.taskId;
  return typeof response?.notification.request.identifier === 'string' &&
    response.notification.request.identifier.startsWith(REMINDER_PREFIX) &&
    typeof taskId === 'string'
    ? taskId
    : null;
}

export const useLastNotificationResponse = Notifications.useLastNotificationResponse;

/** focus-timer: one local notification at the end of the running phase. */
const FOCUS_NOTIFICATION = 'focus-end';

export async function scheduleFocusEnd(at: number, title: string) {
  await cancelFocusEnd();
  if (!(await notificationsAllowed())) return;
  await ensureChannel();
  await Notifications.scheduleNotificationAsync({
    identifier: FOCUS_NOTIFICATION,
    content: { title, data: { focus: true } },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: at,
      channelId: CHANNEL,
    },
  }).catch(() => undefined);
}

export async function cancelFocusEnd() {
  await Notifications.cancelScheduledNotificationAsync(FOCUS_NOTIFICATION).catch(() => undefined);
}
