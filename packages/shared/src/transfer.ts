/**
 * import-export: the account backup format. Self-contained (no server ids): lists refer to their
 * parent by index and tasks to tags by name, so a file imports into any account or server.
 */
import type { Recurrence } from './recurrence.js';

export const EXPORT_FORMAT = 'its-done-export';
export const EXPORT_VERSION = 1;
/** Largest import body the API accepts. */
export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;

export interface ExportTag {
  name: string;
  color: string;
}

export interface ExportSubtask {
  title: string;
  completed: boolean;
}

export interface ExportReminder {
  remindAt: string;
  timeZone: string;
  beforeDue: number | null;
}

export interface ExportTask {
  title: string;
  notes: string | null;
  completed: boolean;
  completedAt: string | null;
  starred: boolean;
  dueDate: string | null;
  dueTime: string | null;
  startDate: string | null;
  someday: boolean;
  priority: number;
  recurrence: Recurrence | null;
  tags: string[];
  subtasks: ExportSubtask[];
  reminder: ExportReminder | null;
}

export interface ExportList {
  name: string;
  color: string | null;
  archived: boolean;
  reusable: boolean;
  inbox: boolean;
  /** Index of the parent in `lists`, or null. */
  parent: number | null;
  tasks: ExportTask[];
}

export interface ExportFile {
  format: typeof EXPORT_FORMAT;
  version: number;
  exportedAt: string;
  lists: ExportList[];
  tags: ExportTag[];
}

export interface ImportResult {
  lists: number;
  tasks: number;
  subtasks: number;
  /** Tags created (tags with an existing name are reused). */
  tags: number;
  reminders: number;
}

export type ExportFormat = 'json' | 'csv';

/** Suggested file name, e.g. `its-done-2026-12-12.json`. */
export function exportFileName(day: string, format: ExportFormat): string {
  return `its-done-${day}.${format}`;
}
