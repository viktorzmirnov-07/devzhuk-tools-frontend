import { afterEach, expect, test, vi } from 'vitest';
import { enterRoom } from './pokerApi';

const originalLocks = navigator.locks;
afterEach(() => {
  Object.defineProperty(navigator, 'locks', { configurable: true, value: originalLocks });
  vi.unstubAllGlobals();
});

test('room entry waits for the shared browser lock before sending a join', async () => {
  let begin: (() => Promise<unknown>) | undefined;
  const locks = { request: vi.fn((_name: string, load: () => Promise<unknown>) => {
    begin = load;
    return new Promise(resolve => { release = () => load().then(resolve); });
  }) };
  let release: () => Promise<unknown>;
  Object.defineProperty(navigator, 'locks', { configurable: true, value: locks });
  const fetchMock = vi.fn(async () => Response.json({ code: '012345ABCD', token: 'A'.repeat(64), room: { players: [] } }));
  vi.stubGlobal('fetch', fetchMock);
  const joined = enterRoom('Alex', '012345ABCD');
  expect(locks.request).toHaveBeenCalledWith('planning-poker-entry', expect.any(Function));
  expect(begin).toBeDefined();
  expect(fetchMock).not.toHaveBeenCalled();
  await release!();
  expect((await joined).code).toBe('012345ABCD');
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
