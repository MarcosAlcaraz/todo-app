/// <reference lib="webworker" />
import { createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

declare const self: ServiceWorkerGlobalScope;

// App shell only: no data is cached offline, and nothing under /api is ever cached.
precacheAndRoute(self.__WB_MANIFEST);

registerRoute(
  new NavigationRoute(createHandlerBoundToURL('index.html'), { denylist: [/^\/api\//] }),
);

// `registerType: 'autoUpdate'`: activate a new worker as soon as it is installed.
self.addEventListener('install', () => void self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

interface PushPayload {
  title: string;
  taskId?: string;
  url?: string;
}

/** Parses the push payload; anything that is not JSON with a string `title` is ignored. */
function parsePayload(event: PushEvent): PushPayload | null {
  try {
    const data: unknown = event.data?.json();
    if (data && typeof data === 'object' && typeof (data as PushPayload).title === 'string') {
      return data as PushPayload;
    }
  } catch {
    // Not JSON: ignore the event.
  }
  return null;
}

self.addEventListener('push', (event) => {
  const payload = parsePayload(event);
  if (!payload) return;
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      icon: '/icons/icon-192.png',
      tag: payload.taskId,
      data: { url: payload.url ?? '/', taskId: payload.taskId },
      // reminders-plus: «Snooze» without opening the app (not every browser shows actions).
      actions: [{ action: SNOOZE_ACTION, title: snoozeTitle() }],
    } as NotificationOptions),
  );
});

const SNOOZE_ACTION = 'snooze';
const SNOOZE_MINUTES = 10;

/** The worker has no i18n: Spanish or English after the browser language. */
const snoozeTitle = () =>
  self.navigator.language.toLowerCase().startsWith('es')
    ? `Posponer ${SNOOZE_MINUTES} min`
    : `Snooze ${SNOOZE_MINUTES} min`;

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data as { url?: string; taskId?: string } | null;
  if (event.action === SNOOZE_ACTION && data?.taskId) {
    // The session cookie goes along (same origin); the server sends the reminder again later.
    event.waitUntil(
      fetch(`/api/v1/tasks/${encodeURIComponent(data.taskId)}/reminder/snooze`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          minutes: SNOOZE_MINUTES,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        }),
      }).then(
        () => undefined,
        () => undefined,
      ),
    );
    return;
  }
  const target = data?.url ?? '/';
  const url = new URL(target, self.location.origin);
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const open = windows.find((w) => new URL(w.url).origin === url.origin);
      if (open) {
        await open.focus();
        // Same-origin navigation lets the SPA open the task from `?task=<id>`.
        await open.navigate(url.href);
      } else {
        await self.clients.openWindow(url.href);
      }
    })(),
  );
});
