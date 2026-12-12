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
      data: { url: payload.url ?? '/' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = (event.notification.data as { url?: string } | null)?.url ?? '/';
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
