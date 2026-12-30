import * as SecureStore from 'expo-secure-store';

const KEY = 'todo.showSubtasks';

/** Whether lists show the subtasks under their task (on by default, kept on this device). */
export const readShowSubtasks = () =>
  SecureStore.getItemAsync(KEY).then(
    (value) => value !== 'false',
    () => true,
  );

export const saveShowSubtasks = (show: boolean) =>
  SecureStore.setItemAsync(KEY, show ? 'true' : 'false');
