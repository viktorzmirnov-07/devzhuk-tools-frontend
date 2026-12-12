import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { ArcadeSession, type ArcadeProfile, type Replay } from '../api/arcadeApi';
import ArcadeIdentity from './ArcadeIdentity';
import { useArcadeRecords } from './useArcadeRecords';

const session = { code: 'AA12345678', token: 'A'.repeat(64) };
const wrapper = ({ children }: { children: ReactNode }) =>
  <ArcadeSession.Provider value={session}>{children}</ArcadeSession.Provider>;
const profile: ArcadeProfile = { alias: null, key: 'local', hasCode: false,
  snake: 0, blocks: 0, wins: 0, losses: 0, draws: 0 };
const button = (name: string) => screen.getByRole('button', { name });
const run: Replay = { game: 'blocks', score: 3, seed: 1, moves: 'x' };

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('combines consecutive improvements and saves the best replay before showing the standings', async () => {
  let best = 0;
  const saves: Replay[] = [];
  vi.stubGlobal('fetch', vi.fn(async (_url: string, options: RequestInit) => {
    if (options.method === 'PUT') {
      expect(new Headers(options.headers).get('Authorization')).toBe('Bearer ' + session.token);
      expect(options.keepalive).toBe(true);
      const replay = JSON.parse(String(options.body));
      saves.push(replay);
      best = replay.score;
      return new Response(null, { status: 204 });
    }
    return Response.json({ profile: { ...profile, blocks: best }, mine: { score: best }, leaders: [] });
  }));
  const hook = renderHook((open: boolean) => useArcadeRecords('blocks', open), { wrapper, initialProps: false });
  await waitFor(() => expect(hook.result.current.profile).toEqual(profile));
  const high = { ...run, moves: 'xx', score: 5 };
  act(() => {
    for (const replay of [run, high, run]) hook.result.current.record(replay);
  });
  hook.rerender(true);
  await waitFor(() => expect(hook.result.current.data?.mine.score).toBe(5));
  expect(saves).toEqual([{ ...high, key: 'local' }]);
});

it('retains a failed save for retry and never submits it under a different profile', async () => {
  let offline = true;
  let key = 'local';
  const saves: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (_url: string, options: RequestInit) => {
    if (options.method === 'PUT') {
      saves.push(JSON.parse(String(options.body)).key);
      if (offline) throw new Error('offline');
      return new Response(null, { status: 204 });
    }
    return Response.json({ profile: { ...profile, key }, mine: { score: 0 }, leaders: [] });
  }));
  const hook = renderHook(() => useArcadeRecords('blocks', false), { wrapper });
  await waitFor(() => expect(hook.result.current.profile).toBeDefined());
  act(() => {
    hook.result.current.record(run);
    window.dispatchEvent(new Event('pagehide'));
  });
  await waitFor(() => expect(hook.result.current.unsaved).toBe(true));
  offline = false;
  act(() => { window.dispatchEvent(new Event('online')); });
  await waitFor(() => expect(hook.result.current.unsaved).toBe(false));
  key = 'linked';
  act(() => hook.result.current.reload());
  await waitFor(() => expect(hook.result.current.generation).toBe(1));
  expect(saves).toEqual(['local', 'local']);
  expect(hook.result.current.profile?.blocks).toBe(0);
});

it('requires explicit publication and protects a record before switching to another device code', async () => {
  const update = vi.fn().mockResolvedValueOnce({ code: 'test-secret' }).mockResolvedValue(undefined);
  const onBack = vi.fn();
  const view = render(<ArcadeIdentity profile={{ ...profile, snake: 10 }} update={update} onBack={onBack} />);
  expect(screen.getByLabelText('Public alias')).toHaveValue('');
  fireEvent.click(button('Use a code'));
  expect(screen.queryByLabelText('Enter private code')).toBeNull();
  expect(update).not.toHaveBeenCalled();
  fireEvent.click(button('Create code'));
  expect(await screen.findByText('test-secret')).toBeVisible();
  expect(update).toHaveBeenCalledWith({ createCode: true });
  fireEvent.click(button('Use a code'));
  const field = screen.getByLabelText('Enter private code');
  expect(field).toHaveAttribute('type', 'password');
  fireEvent.change(field, { target: { value: 'second-code' } });
  fireEvent.click(button('Switch profile'));
  await waitFor(() => expect(onBack).toHaveBeenCalledOnce());
  expect(update).toHaveBeenLastCalledWith({ code: 'second-code' });
  view.unmount();
  expect(JSON.stringify([localStorage, sessionStorage])).not.toContain('test-secret');
});

it('can unpublish without losing a record and requires confirmation before retiring a code', async () => {
  const update = vi.fn().mockResolvedValue(undefined);
  const onBack = vi.fn();
  render(<ArcadeIdentity profile={{ ...profile, alias: 'Ace', hasCode: true }} update={update} onBack={onBack} />);
  fireEvent.click(button('Replace code'));
  expect(button('Replace now')).toBeEnabled();
  fireEvent.click(button('Cancel'));
  expect(update).not.toHaveBeenCalled();
  fireEvent.click(button('Go private'));
  await waitFor(() => expect(update).toHaveBeenCalledExactlyOnceWith({ alias: null }));
});
