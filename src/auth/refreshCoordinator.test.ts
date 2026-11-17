/// <reference types="jest" />

import { createRefreshCoordinator, type RefreshCoordinatorDeps } from './refreshCoordinator';

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function makeDeps(overrides: Partial<RefreshCoordinatorDeps> = {}): RefreshCoordinatorDeps {
  return {
    getRefreshToken: async () => 'refresh-old',
    getDeviceId: async () => 'device-1',
    requestRefresh: async () => ({ access_token: 'access-1', refresh_token: 'refresh-1' }),
    persist: async () => {},
    ...overrides,
  };
}

test('dua pemanggil berbagi satu request refresh', async () => {
  const gate = deferred();
  let calls = 0;
  const persist = jest.fn(async () => {});

  const coordinator = createRefreshCoordinator(
    makeDeps({
      requestRefresh: async () => {
        calls += 1;
        await gate.promise;
        return { access_token: 'access-1', refresh_token: 'refresh-1' };
      },
      persist,
    }),
  );

  const first = coordinator.refresh();
  const second = coordinator.refresh();
  gate.resolve();

  await expect(Promise.all([first, second])).resolves.toEqual(['access-1', 'access-1']);
  expect(calls).toBe(1);
  expect(persist).toHaveBeenCalledTimes(1);
  expect(persist).toHaveBeenCalledWith('access-1', 'refresh-1');
});

test('hasil refresh dibuang bila logout terjadi saat request berjalan', async () => {
  const gate = deferred();
  const persist = jest.fn(async () => {});

  const coordinator = createRefreshCoordinator(
    makeDeps({
      requestRefresh: async () => {
        await gate.promise;
        return { access_token: 'access-new', refresh_token: 'refresh-new' };
      },
      persist,
    }),
  );

  const pending = coordinator.refresh();
  coordinator.cancel();
  gate.resolve();

  await expect(pending).resolves.toBeNull();
  expect(persist).not.toHaveBeenCalled();
});

test('kegagalan membersihkan in-flight sehingga panggilan berikutnya mencoba lagi', async () => {
  const requestRefresh = jest
    .fn()
    .mockRejectedValueOnce(new Error('network down'))
    .mockResolvedValueOnce({ access_token: 'access-2', refresh_token: 'refresh-2' });

  const coordinator = createRefreshCoordinator(makeDeps({ requestRefresh }));

  await expect(coordinator.refresh()).rejects.toThrow('network down');
  await expect(coordinator.refresh()).resolves.toBe('access-2');
  expect(requestRefresh).toHaveBeenCalledTimes(2);
});

test('tanpa refresh token tidak ada request jaringan', async () => {
  const requestRefresh = jest.fn();

  const coordinator = createRefreshCoordinator(
    makeDeps({ getRefreshToken: async () => null, requestRefresh }),
  );

  await expect(coordinator.refresh()).resolves.toBeNull();
  expect(requestRefresh).not.toHaveBeenCalled();
});
