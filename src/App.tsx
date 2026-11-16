import { useEffect, useState, type FormEvent } from 'react';
import { enterRoom, getRoom, leaveRoom, PokerError, updateRoom } from './pokerApi';
import type { RoomSession, RoomState } from './pokerApi';
import PokerTable from './PokerTable';
import './App.css';

const NAME_KEY = 'planning-poker.name';
const SESSION_KEY = 'planning-poker.session';
const roomCode = () => new URLSearchParams(location.search).get('room')?.trim().toUpperCase() || '';
const validCode = (code: string) => /^[A-F0-9]{10}$/.test(code);

function savedName() {
  try {
    return localStorage.getItem(NAME_KEY)?.trim().slice(0, 40) || '';
  } catch {
    return '';
  }
}

function savedSession(): RoomSession | null {
  try {
    const session = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
    if (session?.code === roomCode() && validCode(session.code) && /^[A-F0-9]{64}$/.test(session.token)) {
      return session;
    }
  } catch {
    // Browser storage may be unavailable or contain an old session.
  }
  return null;
}

function saveSession(session: RoomSession | null) {
  try {
    if (session) sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // The room still works until the page reloads.
  }
}

function showRoomInUrl(code?: string) {
  const url = new URL(location.href);
  if (code) url.searchParams.set('room', code);
  else url.searchParams.delete('room');
  history.replaceState(null, '', url);
}

function errorMessage(error: unknown) {
  return error instanceof PokerError ? error.message : 'Could not reach the poker server. Try again.';
}

function App() {
  const [name, setName] = useState(savedName);
  const [draftName, setDraftName] = useState(name);
  const [editingName, setEditingName] = useState(false);
  const [code, setCode] = useState(roomCode);
  const [session, setSession] = useState(savedSession);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [reconnecting, setReconnecting] = useState(false);

  useEffect(() => {
    if (!session) return;

    const controller = new AbortController();
    let timer: number;
    const poll = async () => {
      try {
        const next = await getRoom(session, controller.signal);
        if (controller.signal.aborted) return;
        // A poll started before a write can finish after the write.
        setRoom(current => !current || current.version < next.version ? next : current);
        setReconnecting(false);
      } catch (failure) {
        if (controller.signal.aborted) return;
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

    void poll();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [session]);

  async function run(action: () => Promise<void>) {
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
  }

  async function submitName(event: FormEvent<HTMLFormElement>) {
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
  }

  function join(codeToJoin?: string) {
    void run(async () => {
      const joined = await enterRoom(name, codeToJoin);
      const next = { code: joined.code, token: joined.token };
      saveSession(next);
      showRoomInUrl(next.code);
      setCode(next.code);
      setRoom(joined.room);
      setSession(next);
    });
  }

  function submitCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formatted = code.trim().toUpperCase();
    if (!validCode(formatted)) {
      setError('Enter the 10-character room code.');
      return;
    }
    join(formatted);
  }

  function exitRoom() {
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
  }

  function act(action: 'vote' | 'story' | 'reveal' | 'next', details?: object) {
    if (!session || !room) return;
    void run(async () => {
      const next = await updateRoom(session, action, { round: room.round, ...details });
      setRoom(current => current && current.version <= next.version ? next : current);
    });
  }

  const displayName = room?.players.find(player => player.id === room.playerId)?.name || name;
  const nameForm = !name || editingName;

  return (
    <>
      <header className="topbar">
        <div className="brand"><span className="brand-mark" aria-hidden="true">♠</span>Planning<span>Poker</span></div>
        {displayName && !editingName && (
          <button
            className="profile"
            type="button"
            disabled={pending}
            aria-label={'Edit name: ' + displayName}
            onClick={() => {
              setError('');
              setDraftName(displayName);
              setEditingName(true);
            }}
          >
            <span className="avatar" aria-hidden="true">{Array.from(displayName)[0].toUpperCase()}</span>
            {displayName}
          </button>
        )}
      </header>

      {nameForm ? (
        <main className="welcome">
          {!editingName && <div className="welcome-art" aria-hidden="true"><span>3</span><span>5</span><span>8</span></div>}
          <h1>{editingName ? 'Edit your name' : 'Take a seat at the table'}</h1>
          <form className="name-form" onSubmit={submitName}>
            <label htmlFor="name">What should we call you?</label>
            <input
              id="name"
              autoFocus
              autoComplete="given-name"
              placeholder="Your name"
              maxLength={40}
              value={draftName}
              aria-invalid={!draftName.trim() && !!error}
              aria-describedby={error ? 'name-error' : undefined}
              onChange={event => { setDraftName(event.target.value); setError(''); }}
            />
            {error && <p className="error" id="name-error" role="alert">{error}</p>}
            <button className="primary" disabled={pending}>{editingName ? 'Save name' : 'Continue'} <span aria-hidden="true">→</span></button>
            {editingName && (
              <button className="text-button" type="button" disabled={pending} onClick={() => {
                setEditingName(false);
                setError('');
              }}>Cancel</button>
            )}
          </form>
        </main>
      ) : !session ? (
        <main className="welcome lobby">
          <h1>Planning poker rooms</h1>
          {code ? <p>Join the room using the code below.</p> : <p>Create a room for your team or join an existing room.</p>}
          <form className="name-form" onSubmit={submitCode}>
            <label htmlFor="room-code">Room code</label>
            <input id="room-code" value={code} maxLength={10} autoComplete="off" spellCheck={false}
              onChange={event => { setCode(event.target.value.toUpperCase()); setError(''); }} />
            <button className="primary" disabled={pending}>Join room</button>
            {error && <p className="error" role="alert">{error}</p>}
          </form>
          <button className="secondary create-room" type="button" disabled={pending} onClick={() => join()}>Create room</button>
        </main>
      ) : !room ? (
        <main className="welcome">
          <h1>Opening your room</h1>
          <p role="status">{reconnecting ? 'Reconnecting to the poker server…' : 'Loading…'}</p>
          <button className="secondary" type="button" disabled={pending} onClick={exitRoom}>Leave room</button>
          {error && <p className="error" role="alert">{error}</p>}
        </main>
      ) : (
        <PokerTable
          room={room}
          pending={pending}
          reconnecting={reconnecting}
          error={error}
          onLeave={exitRoom}
          onAction={act}
        />
      )}
    </>
  );
}

export default App;
