import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import i18n from '../../i18n';
import { installFakeApi, makeTask } from '../../test/fakeApi';

const subscription = {
  endpoint: 'https://push.example.test/abc',
  keys: { p256dh: 'BPk', auth: 'au' },
};

/** Installs doubles for `Notification` and the Service Worker push manager. */
function installPushDoubles(permission: NotificationPermission) {
  const fake = { permission, requestPermission: vi.fn() };
  const requestPermission = fake.requestPermission.mockImplementation(() => {
    fake.permission = 'granted';
    return Promise.resolve('granted' as NotificationPermission);
  });
  const subscribe = vi.fn(() =>
    Promise.resolve({
      toJSON: () => ({ endpoint: subscription.endpoint, keys: subscription.keys }),
    }),
  );

  vi.stubGlobal('Notification', fake);
  vi.stubGlobal('PushManager', class {});
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: {
      ready: Promise.resolve({
        pushManager: { getSubscription: () => Promise.resolve(null), subscribe },
      }),
    },
  });
  return { requestPermission, subscribe };
}

function renderList(path = '/lists/l1') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

const callsTo = (
  fetchMock: ReturnType<typeof installFakeApi>['fetchMock'],
  path: string,
  method: string,
) =>
  fetchMock.mock.calls.filter(
    ([url, init]) =>
      String(url).endsWith(path) && ((init as RequestInit)?.method ?? 'GET') === method,
  );

async function openDetailAndSave() {
  await userEvent.click(await screen.findByRole('button', { name: 'Editar «Llamar»' }));
  const form = await screen.findByRole('form', { name: 'Recordatorio' });
  await userEvent.type(form.querySelector('input')!, '2099-01-01T09:30');
  await userEvent.click(screen.getByRole('button', { name: 'Guardar recordatorio' }));
}

describe('reminders', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, 'serviceWorker');
  });

  it('opening the app and the task detail never asks for notification permission', async () => {
    const { requestPermission } = installPushDoubles('default');
    installFakeApi({ tasks: [makeTask('t1', 'Llamar', 'a000')] });
    renderList();
    await userEvent.click(await screen.findByRole('button', { name: 'Editar «Llamar»' }));
    await screen.findByRole('form', { name: 'Recordatorio' });
    expect(requestPermission).not.toHaveBeenCalled();
  });

  it('saving the first reminder with permission "default" asks once and subscribes', async () => {
    const { requestPermission, subscribe } = installPushDoubles('default');
    const { fetchMock } = installFakeApi({ tasks: [makeTask('t1', 'Llamar', 'a000')] });
    renderList();
    await openDetailAndSave();

    await screen.findByLabelText(/Recordatorio:/);
    expect(requestPermission).toHaveBeenCalledTimes(1);
    expect(subscribe).toHaveBeenCalledTimes(1);
    expect(callsTo(fetchMock, '/push/subscriptions', 'POST')).toHaveLength(1);
  });

  it('with permission granted it subscribes and sends the subscription to the API once', async () => {
    const { requestPermission, subscribe } = installPushDoubles('granted');
    const { fetchMock } = installFakeApi({ tasks: [makeTask('t1', 'Llamar', 'a000')] });
    renderList();
    await openDetailAndSave();

    await screen.findByLabelText(/Recordatorio:/);
    expect(requestPermission).not.toHaveBeenCalled();
    expect(subscribe).toHaveBeenCalledTimes(1);
    const posts = callsTo(fetchMock, '/push/subscriptions', 'POST');
    expect(posts).toHaveLength(1);
    expect(JSON.parse((posts[0]![1] as RequestInit).body as string)).toEqual(subscription);
  });

  it('with permission denied it saves the reminder, does not subscribe and warns', async () => {
    const { subscribe } = installPushDoubles('denied');
    const { fetchMock } = installFakeApi({ tasks: [makeTask('t1', 'Llamar', 'a000')] });
    renderList();
    await openDetailAndSave();

    expect(await screen.findByRole('alert')).toHaveTextContent('no recibirás notificaciones');
    expect(callsTo(fetchMock, '/tasks/t1/reminder', 'PUT')).toHaveLength(1);
    expect(subscribe).not.toHaveBeenCalled();
    expect(callsTo(fetchMock, '/push/subscriptions', 'POST')).toHaveLength(0);
  });

  it('removing the reminder calls the API', async () => {
    installPushDoubles('granted');
    const task = {
      ...makeTask('t1', 'Llamar', 'a000'),
      reminder: {
        remindAt: '2099-01-01T15:30:00.000Z',
        timeZone: 'UTC',
        status: 'pending' as const,
        beforeDue: null,
      },
    };
    const { fetchMock } = installFakeApi({ tasks: [task] });
    renderList();
    await userEvent.click(await screen.findByRole('button', { name: 'Editar «Llamar»' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Quitar recordatorio' }));

    await vi.waitFor(() =>
      expect(callsTo(fetchMock, '/tasks/t1/reminder', 'DELETE')).toHaveLength(1),
    );
    await vi.waitFor(() =>
      expect(screen.queryByLabelText(/Recordatorio:/)).not.toBeInTheDocument(),
    );
  });

  it('opens the detail of the task named by ?task=', async () => {
    installPushDoubles('granted');
    installFakeApi({ tasks: [makeTask('t1', 'Llamar', 'a000'), makeTask('t2', 'Pagar', 'a001')] });
    renderList('/lists/l1?task=t2');
    expect(await screen.findByRole('form', { name: 'Detalle de la tarea' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Editar «Pagar»' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('relative shortcuts set a reminder that follows the date', async () => {
    const task = { ...makeTask('t1', 'Dentista', 'a001'), dueDate: '2030-05-10' };
    const { tasks } = installFakeApi({ tasks: [task] });
    renderList();
    await userEvent.click(await screen.findByRole('button', { name: 'Editar «Dentista»' }));
    await userEvent.click(screen.getByRole('button', { name: '1 h antes' }));
    await vi.waitFor(() => expect(tasks[0]!.reminder?.beforeDue).toBe(60));
    expect(await screen.findByText('Se mueve con la fecha (1 h antes).')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '1 h antes' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
});
