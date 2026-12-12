import { api } from '../../api/client';

/** Outcome of `ensurePushSubscription`; anything but `subscribed` means no push will arrive. */
export type PushOutcome = 'subscribed' | 'denied' | 'unsupported' | 'error';

const supportsPush = () =>
  typeof Notification !== 'undefined' &&
  'serviceWorker' in navigator &&
  typeof PushManager !== 'undefined';

/** base64url (VAPID public key) to the bytes `pushManager.subscribe` expects. */
function keyToBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const padded = base64Url + '='.repeat((4 - (base64Url.length % 4)) % 4);
  const raw = atob(padded.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

/**
 * Asks for notification permission (only while it is still `default`) and registers the
 * browser's Web Push subscription with the API. Call it only right after the user saves a
 * reminder (AC-60.3.1), never on load or when opening a task. It never throws: a push
 * failure must not undo the reminder.
 */
export async function ensurePushSubscription(): Promise<PushOutcome> {
  try {
    if (!supportsPush()) return 'unsupported';
    let permission = Notification.permission;
    if (permission === 'default') permission = await Notification.requestPermission();
    if (permission !== 'granted') return 'denied';

    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      const publicKey = await api.push.publicKey();
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyToBytes(publicKey),
      });
    }
    const json = subscription.toJSON();
    if (!json.endpoint || !json.keys?.p256dh || !json.keys.auth) return 'error';
    await api.push.subscribe({
      endpoint: json.endpoint,
      keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
    });
    return 'subscribed';
  } catch {
    return 'error';
  }
}
