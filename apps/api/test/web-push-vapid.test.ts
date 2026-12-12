import { createECDH, randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { generateRequestDetails, generateVAPIDKeys } from 'web-push';

describe('Web Push VAPID signing (AC-60.3.3)', () => {
  it('signs with VAPID and encrypts the payload with aes128gcm', async () => {
    const vapid = generateVAPIDKeys();
    const browser = createECDH('prime256v1');
    browser.generateKeys();
    const subscription = {
      endpoint: 'https://push.example.test/send/abc',
      keys: {
        p256dh: browser.getPublicKey().toString('base64url'),
        auth: randomBytes(16).toString('base64url'),
      },
    };
    const title = 'Título secreto del recordatorio';

    const details = generateRequestDetails(
      subscription,
      JSON.stringify({ title, taskId: 't', url: '/x' }),
      {
        vapidDetails: {
          subject: 'mailto:ops@example.test',
          publicKey: vapid.publicKey,
          privateKey: vapid.privateKey,
        },
        TTL: 86400,
      },
    );

    const headers = details.headers as Record<string, string>;
    expect(headers.Authorization).toMatch(/^vapid t=/);
    expect(headers.Authorization).toContain(`k=${vapid.publicKey}`);
    expect(headers['Content-Encoding']).toBe('aes128gcm');
    expect(Number(headers.TTL)).toBe(86400);
    expect(Buffer.isBuffer(details.body)).toBe(true);
    expect((details.body as Buffer).toString('utf8')).not.toContain(title);
  });
});
