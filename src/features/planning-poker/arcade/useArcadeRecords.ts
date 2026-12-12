import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ArcadeSession, arcadeApi, type ArcadeBoard, type ArcadeProfile, type ProfileAction, type Replay } from '../api/arcadeApi';
import { PokerError } from '../api/pokerApi';
import type { ArcadeGame } from '../model/pokerArcade';

export const arcadeError = (reason: unknown) =>
  reason instanceof PokerError ? reason.message : 'Could not reach the leaderboard. Try again.';

export const useArcadeRecords = (game: ArcadeGame | null, standings: boolean, matchResult?: string | null) => {
  const session = useContext(ArcadeSession);
  const api = useMemo(() => session ? arcadeApi(session) : null, [session]);
  const [profile, setProfile] = useState<ArcadeProfile>();
  const [board, setBoard] = useState<{ game: ArcadeGame; data: ArcadeBoard }>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [unsaved, setUnsaved] = useState(false);
  const [generation, resetRuns] = useState(0);
  const [revision, refresh] = useState(0);
  const reload = () => refresh(value => value + 1);
  const pending = useRef(new Map<Replay['game'], Replay>());
  const current = useRef<ArcadeProfile | undefined>(undefined);
  const saving = useRef<Promise<void> | null>(null);
  const timer = useRef<number | undefined>(undefined);

  // Only submit a new best. Coalesce consecutive hard drops and flush before
  // reading standings, leaving the arcade or hiding the page.
  const flush = useCallback(async () => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    if (!api || !current.current) return;
    if (saving.current) return saving.current;
    const profileKey = current.current.key;
    const send = async () => {
      while (pending.current.size && current.current?.key === profileKey) {
        const run = pending.current.values().next().value!;
        try {
          await api.save(profileKey, run);
          if (pending.current.get(run.game) === run) pending.current.delete(run.game);
          setUnsaved(false);
        } catch {
          setUnsaved(true);
          break;
        }
      }
    };
    saving.current = send().finally(() => { saving.current = null; });
    return saving.current;
  }, [api]);

  const record = useCallback((run: Replay) => {
    if (!api || (current.current?.[run.game] ?? 0) >= run.score ||
        (pending.current.get(run.game)?.score ?? 0) >= run.score) return;
    pending.current.set(run.game, run);
    if (current.current) {
      current.current = { ...current.current, [run.game]: run.score };
      setProfile(current.current);
    }
    timer.current ??= window.setTimeout(flush, 650);
  }, [api, flush]);

  useEffect(() => {
    const save = () => { void flush(); };
    window.addEventListener('pagehide', save);
    window.addEventListener('online', save);
    return () => {
      window.removeEventListener('pagehide', save);
      window.removeEventListener('online', save);
      save();
    };
  }, [flush]);

  useEffect(() => {
    if (!api) return;
    const controller = new AbortController();
    const { signal } = controller;
    const load = async () => {
      if (game) { setLoading(true); setError(''); }
      await flush();
      if (!game || signal.aborted) return;
      try {
        const data = await api.board(game, signal);
        if (signal.aborted) return;
        const next = data.profile;
        if (current.current && current.current.key !== next.key) {
          pending.current.clear();
          setUnsaved(false);
          resetRuns(value => value + 1);
        }
        // A fast player can score while the initial request is still in flight.
        for (const [id, run] of pending.current) next[id] = Math.max(run.score, next[id]);
        current.current = next;
        setProfile(next);
        setBoard({ game, data });
        if (pending.current.size) void flush();
      } catch (reason) {
        if (!signal.aborted) setError(arcadeError(reason));
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    };
    void load();
    return () => controller.abort();
  }, [api, game, standings, matchResult, revision, flush]);

  const update = async (action: ProfileAction) => {
    if (!api || !profile) throw new Error('No arcade profile');
    await flush();
    if ('code' in action && pending.current.size)
      throw new PokerError(409, 'Wait for your scores to sync before switching profiles.');
    const result = await api.update(profile.key, action);
    if ('code' in action) setBoard(undefined);
    reload();
    return result;
  };

  return {
    enabled: !!api, data: board?.game === game ? board?.data : undefined,
    loading, error, profile, unsaved, record, generation, update, reload,
  };
};
