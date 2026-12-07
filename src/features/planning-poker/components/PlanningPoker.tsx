import { Alert, Avatar, Button, Stack, TextField } from '@mui/material';
import ArrowForward from '@mui/icons-material/ArrowForward';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { createRoom, disconnectRoom, enterRoom, getRoom, leaveRoom, PokerError, updateRoom } from '../api/pokerApi';
import type { JoinedRoom, RoomSession, RoomState, TableAction } from '../api/pokerApi';
import type { PreviewAppearance } from '../model/pokerPreviewAppearance';
import CreateGame from './CreateGame';
import PokerTable from './PokerTable';
import './PlanningPoker.css';

const NAME_KEY = 'planning-poker.name';
const SESSION_KEY = 'planning-poker.session';
const roomCode = () => new URLSearchParams(location.search).get('room')?.trim().toUpperCase() || '';
const validCode = (code: string) => /^[A-F0-9]{10}$/.test(code);

const savedName = () => {
  try {
    return localStorage.getItem(NAME_KEY)?.trim().slice(0, 40) || '';
  } catch {
    return '';
  }
};

const savedSession = (): RoomSession | null => {
  try {
    const session = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
    if (session?.code === roomCode() && validCode(session.code) && /^[A-F0-9]{64}$/.test(session.token)) {
      return session;
    }
  } catch {
    // Browser storage may be unavailable or contain an old session.
  }
  return null;
};

const saveSession = (session: RoomSession | null) => {
  try {
    if (session) sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // The room still works until the page reloads.
  }
};

const showRoomInUrl = (code?: string) => {
  const url = new URL(location.href);
  if (code) url.searchParams.set('room', code);
  else url.searchParams.delete('room');
  history.replaceState(null, '', url);
};

const errorMessage = (error: unknown) => {
  return error instanceof PokerError ? error.message : 'Could not reach the poker server. Try again.';
};

const PlanningPoker = ({ renderToolbar }: { renderToolbar?: (profile: ReactNode) => ReactNode }) => {
  const [name, setName] = useState(savedName);
  const [draftName, setDraftName] = useState(name);
  const [editingName, setEditingName] = useState(false);
  const [code, setCode] = useState(roomCode);
  const [creating, setCreating] = useState(false);
  const [session, setSession] = useState(savedSession);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [reconnecting, setReconnecting] = useState(false);
  const tossInFlight = useRef(false);
  const lastToss = useRef(-Infinity);

  useEffect(() => {
    if (!session) return;

    let controller = new AbortController();
    let timer: number;
    const poll = async () => {
      const { signal } = controller;
      try {
        const next = await getRoom(session, signal);
        if (signal.aborted) return;
        // A poll started before a write can finish after the write.
        setRoom(current => !current || current.version < next.version ? next : current);
        setReconnecting(false);
      } catch (failure) {
        if (signal.aborted) return;
        if (failure instanceof PokerError && [401, 404].includes(failure.status)) {
          saveSession(null);
          setSession(null);
          setRoom(null);
          setReconnecting(false);
          setError(errorMessage(failure));
          return;
        }
        setReconnecting(true);
      }
      timer = window.setTimeout(poll, 1000);
    };

    const stopPolling = () => {
      controller.abort();
      window.clearTimeout(timer);
    };
    const onPageHide = () => {
      stopPolling();
      disconnectRoom(session);
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted || !controller.signal.aborted) return;

      controller = new AbortController();
      void poll();
    };

    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onPageShow);
    void poll();
    return () => {
      if (location.hash !== '#poker' && !controller.signal.aborted) disconnectRoom(session);
      stopPolling();
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, [session]);

  const run = async (action: () => Promise<void>) => {
    if (pending) return;
    setPending(true);
    setError('');
    try {
      await action();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setPending(false);
    }
  };

  const submitName = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next = draftName.trim();
    if (!next) {
      setError('Please enter your name to take a seat.');
      return;
    }

    await run(async () => {
      if (session) {
        const updated = await updateRoom(session, 'name', { name: next });
        setRoom(current => !current || current.version <= updated.version ? updated : current);
      }
      try {
        localStorage.setItem(NAME_KEY, next);
      } catch {
        // Use the name for this visit.
      }
      setName(next);
      setEditingName(false);
    });
  };

  const openRoom = (load: () => Promise<JoinedRoom>) => {
    void run(async () => {
      const joined = await load();
      const next = { code: joined.code, token: joined.token };
      saveSession(next);
      showRoomInUrl(next.code);
      setCode(next.code);
      setRoom(joined.room);
      setSession(next);
      setCreating(false);
    });
  };

  const submitCode = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formatted = code.trim().toUpperCase();
    if (!validCode(formatted)) {
      setError('Enter the 10-character room code.');
      return;
    }
    openRoom(() => enterRoom(name, formatted));
  };

  const exitRoom = () => {
    if (!session) return;
    void run(async () => {
      try {
        await leaveRoom(session);
      } catch (failure) {
        if (!(failure instanceof PokerError && [401, 404].includes(failure.status))) throw failure;
      }
      saveSession(null);
      showRoomInUrl();
      setSession(null);
      setRoom(null);
      setCode('');
      setReconnecting(false);
    });
  };

  const changeAppearance = async (appearance: PreviewAppearance) => {
    if (!session || !room) throw new Error('Your seat is unavailable.');
    const updated = await updateRoom(session, 'appearance', { appearance });
    setRoom(current => current?.code === updated.code && current.playerId === updated.playerId &&
      current.version <= updated.version ? updated : current);
  };

  const act = (action: TableAction, details?: object) => {
    if (!session || !room) return;
    if (action === 'toss' || action === 'lights' || action === 'window-cleaner') {
      if (action === 'toss') {
        if (tossInFlight.current || performance.now() - lastToss.current < 750) return;
        tossInFlight.current = true;
        lastToss.current = performance.now();
      }
      setError('');
      // A playful reaction must not lock or flash the voting controls.
      void updateRoom(session, action, details ?? {}).then(next => {
        setRoom(current => current?.code === next.code && current.playerId === next.playerId && current.version <= next.version ? next : current);
      }).catch(failure => setError(errorMessage(failure)))
        .finally(() => { if (action === 'toss') tossInFlight.current = false; });
      return;
    }
    void run(async () => {
      const next = await updateRoom(session, action, { round: room.round, ...details });
      setRoom(current => current?.code === next.code && current.version <= next.version ? next : current);
    });
  };

  const displayName = room?.players.find(player => player.id === room.playerId)?.name || name;
  const nameForm = !name || editingName;

  return (
    <>
      {renderToolbar?.(displayName && !editingName && (
          <Button
            sx={{ gap: .75 }}
            type="button"
            disabled={pending}
            aria-label={'Edit name: ' + displayName}
            onClick={() => {
              setError('');
              setDraftName(displayName);
              setEditingName(true);
            }}
          >
            <Avatar aria-hidden="true" sx={{ width: 26, height: 26, fontSize: 13 }}>{Array.from(displayName)[0].toUpperCase()}</Avatar>
            <span className="profile-name">{displayName}</span>
          </Button>
      ))}

      {nameForm ? (
        <main className="welcome">
          <h1>{editingName ? 'Edit your name' : 'Take a seat at the table'}</h1>
          <Stack component="form" spacing={1.5} className="name-form" onSubmit={submitName}>
            <TextField id="name" label="What should we call you?" autoFocus autoComplete="given-name" placeholder="Your name"
              value={draftName} error={!draftName.trim() && !!error} slotProps={{ htmlInput: { maxLength: 40, 'aria-describedby': error ? 'name-error' : undefined } }}
              onChange={event => { setDraftName(event.target.value); setError(''); }} />
            {error && <Alert severity="error" id="name-error">{error}</Alert>}
            <Button type="submit" variant="contained" endIcon={<ArrowForward />} disabled={pending}>{editingName ? 'Save name' : 'Continue'}</Button>
            {editingName && (
              <Button type="button" disabled={pending} onClick={() => {
                setEditingName(false);
                setError('');
              }}>Cancel</Button>
            )}
          </Stack>
        </main>
      ) : !session && creating ? (
        <CreateGame
          pending={pending}
          error={error}
          onCreate={settings => openRoom(() => createRoom(name, settings))}
          onCancel={() => { setError(''); setCreating(false); }}
        />
      ) : !session ? (
        <main className="welcome lobby">
          <h1>Planning poker rooms</h1>
          {code ? <p>Join the room using the code below.</p> : <p>Create a room for your team or join an existing room.</p>}
          <Stack component="form" spacing={1.5} className="name-form" onSubmit={submitCode}>
            <TextField id="room-code" label="Room code" value={code} autoComplete="off" slotProps={{ htmlInput: { maxLength: 10, spellCheck: false } }}
              onChange={event => { setCode(event.target.value.toUpperCase()); setError(''); }} />
            <Button type="submit" variant="contained" disabled={pending}>Join room</Button>
            {error && <Alert severity="error">{error}</Alert>}
          </Stack>
          <Button variant="outlined" className="create-room" type="button" disabled={pending}
            onClick={() => { setError(''); setCreating(true); }}>Create room</Button>
          <p className="poker-preview-entry"><a href="#poker-preview">Try the two-seat 3D preview</a></p>
        </main>
      ) : !room ? (
        <main className="welcome">
          <h1>Opening your room</h1>
          <p role="status">{reconnecting ? 'Reconnecting to the poker server…' : 'Loading…'}</p>
          <Button variant="outlined" type="button" disabled={pending} onClick={exitRoom}>Leave room</Button>
          {error && <Alert severity="error">{error}</Alert>}
        </main>
      ) : (
        <PokerTable
          key={room.code + '-' + room.playerId}
          room={room}
          pending={pending}
          reconnecting={reconnecting}
          error={error}
          onLeave={exitRoom}
          onChangeAppearance={changeAppearance}
          onAction={act}
        />
      )}
      <footer className="poker-footer">
        <span>Written by <a href="https://devzhuk.com/" target="_blank" rel="noopener noreferrer">Viktor Zhuk</a></span>
        <span>No rights reserved</span>
      </footer>
    </>
  );
};

export default PlanningPoker;
