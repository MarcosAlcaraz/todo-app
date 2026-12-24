import type { TaskViewKind } from '@todo/shared';
import type { IconName } from './icon';

/** Icon of each cross-list view (lists screen cards, empty screens). */
export const VIEW_ICONS: Record<TaskViewKind, IconName> = {
  today: 'sunny-outline',
  upcoming: 'calendar-outline',
  assigned: 'person-circle-outline',
  completed: 'checkmark-done-outline',
};
