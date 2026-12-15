import { Alert, Button, Dialog, IconButton, Stack, TextField } from '@mui/material';
import PersonOutline from '@mui/icons-material/PersonOutlined';
import Close from '@mui/icons-material/Close';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { RoomState, TableAction } from '../api/pokerApi';
import type { WorldCommand } from './PokerRoom3D';
import type { PlayTicTacToe } from '../model/pokerArcade';
import { estimateLabel } from '../model/pokerDecks';
import { getDealerResults } from '../model/pokerRoundResults';
import { avatarFlamesAge, pokerAvatarFlameDurationMs } from '../model/pokerAvatarFlames';
import PokerScene from './PokerScene';
import PokerAppearanceFields from './wardrobe/PokerAppearanceFields';
import { defaultPreviewAppearance, equipSantaHat, loadPokerAppearance, normalizePokerAppearance, samePokerAppearance,
  savePokerAppearance, withoutSantaHat, type PreviewAppearance } from '../model/pokerPreviewAppearance';
import { isPokerChristmas, subscribePokerChristmas } from '../model/pokerChristmas';
import './PokerTable.css';

const tableViewKey = 'planning-poker.table-view';

type WardrobeEdit = { look: PreviewAppearance; otherModel?: PreviewAppearance; previousPreference: PreviewAppearance; record: string | null };

const restoreWardrobeEdit = (key: string): WardrobeEdit | null => {
  try {
    const record = localStorage.getItem(key);
    const pending = JSON.parse(record || 'null');
    if (!pending?.look || !['guest', 'regular'].includes(pending.look.model)) return null;
    const previousPreference = normalizePokerAppearance(pending.previousPreference);
    if (!samePokerAppearance(previousPreference, loadPokerAppearance())) {
      localStorage.removeItem(key);
      return null;
    }
    return { record, previousPreference, look: normalizePokerAppearance(pending.look),
      otherModel: pending.otherModel ? normalizePokerAppearance(pending.otherModel) : undefined };
  } catch { return null; }
};

const isCurrentEdit = (key: string, edit: WardrobeEdit) => {
  try { return edit.record === null || localStorage.getItem(key) === edit.record; }
  catch { return true; }
};

const prefers3D = () => {
  try {
    return localStorage.getItem(tableViewKey) === '3d';
  } catch {
    return false;
  }
};

interface PokerTableProps {
  room: RoomState;
  pending: boolean;
  reconnecting: boolean;
  error: string;
  onLeave: () => void;
  onChangeAppearance: (appearance: PreviewAppearance) => Promise<void>;
  onPlayTicTacToe?: PlayTicTacToe;
  onAction: (action: TableAction, details?: object) => void;
}

const StoryEditor = ({ story, pending, onSave }: {
  story: string;
  pending: boolean;
  onSave: (story: string) => void;
}) => {
  const [draft, setDraft] = useState(story);

  return (
    <form className="story-editor" onSubmit={event => { event.preventDefault(); onSave(draft); }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' } }}>
        <TextField id="story" label="What are we estimating?" placeholder="Add a story or task title…" value={draft}
          slotProps={{ htmlInput: { maxLength: 160 } }} onChange={event => setDraft(event.target.value)} />
        <Button variant="outlined" type="submit" disabled={pending || story === draft.trim()}>Save story</Button>
      </Stack>
    </form>
  );
};

const PokerTable = ({ room, pending, reconnecting, error, onLeave, onAction, onChangeAppearance, onPlayTicTacToe }: PokerTableProps) => {
  const [copyStatus, setCopyStatus] = useState('');
  const [show3D, setShow3D] = useState(prefers3D);
  const [panel, setPanel] = useState<'room' | 'story' | 'players' | null>(null);
  const [editingCharacter, setEditingCharacter] = useState(false);
  const editKey = 'planning-poker.wardrobe-edit.' + room.code + '.' + room.playerId;
  const [draft, setDraft] = useState(() => restoreWardrobeEdit(editKey));
  const draftAppearance = draft?.look;
  const [appearanceError, setAppearanceError] = useState('');
  const [expiredFlameEvent, setExpiredFlameEvent] = useState<number>();
  const queuedAppearance = useRef(draft);
  const savingAppearance = useRef(false);
  const mounted = useRef(false);
  const workspace = useRef<HTMLElement>(null);
  const characterButton = useRef<HTMLButtonElement>(null);
  const christmas = useSyncExternalStore(subscribePokerChristmas, isPokerChristmas);
  const displayedRoom = useMemo(() => {
    // A quiet table can retain the same snapshot across the January cutoff.
    if (!draftAppearance && (christmas || !room.players.some(p => p.appearance?.santaHat))) return room;
    const players = room.players.map(player => {
      const look = player.id === room.playerId && draftAppearance ? draftAppearance : player.appearance;
      const appearance = !christmas && look ? withoutSantaHat(look) : look;
      return appearance === player.appearance ? player : { ...player, appearance };
    });
    return { ...room, players };
  }, [room, draftAppearance, christmas]);
  const myAppearance = displayedRoom.players.find(player => player.id === room.playerId)?.appearance ?? defaultPreviewAppearance;
  const flames = room.avatarFlames;
  const flamingPlayer = flames && expiredFlameEvent !== flames.id
    && avatarFlamesAge(flames) < pokerAvatarFlameDurationMs ? flames.playerId : null;

  useEffect(() => {
    if (!flames) return;
    const remaining = pokerAvatarFlameDurationMs - avatarFlamesAge(flames);
    const timer = window.setTimeout(() => setExpiredFlameEvent(flames.id), Math.max(0, remaining));
    return () => window.clearTimeout(timer);
  }, [flames]);

  useEffect(() => {
    const resume = () => { mounted.current = true; void shareQueuedLook(); };
    const pause = () => { mounted.current = false; };
    resume();
    window.addEventListener('pagehide', pause);
    window.addEventListener('pageshow', resume);
    return () => {
      pause();
      window.removeEventListener('pagehide', pause);
      window.removeEventListener('pageshow', resume);
    };
  }, []);

  const changeLook = (look: PreviewAppearance) => {
    const previous = queuedAppearance.current?.look ?? myAppearance;
    const otherModel = previous.model !== look.model ? previous : queuedAppearance.current?.otherModel;
    const previousPreference = loadPokerAppearance();
    const edit: WardrobeEdit = { look, otherModel, previousPreference, record: null };
    // Record the latest choice before starting a request. Closing the tab can interrupt the whole queue.
    try {
      const record = JSON.stringify({ look, otherModel, previousPreference });
      localStorage.setItem(editKey, record);
      edit.record = record;
    } catch { /* Keep editing in memory. */ }
    queuedAppearance.current = edit;
    setDraft(edit);
    setAppearanceError('');
    void shareQueuedLook();
  };

  const shareQueuedLook = async () => {
    if (savingAppearance.current) return;
    savingAppearance.current = true;
    let confirmed: WardrobeEdit | null = null;
    while (queuedAppearance.current && mounted.current) {
      const next = queuedAppearance.current;
      try {
        // Another tab can resume this seat with the visitor cookie. Only send the latest saved choice.
        const publish = async () => {
          if (!mounted.current || !isCurrentEdit(editKey, next)) return null;
          await onChangeAppearance(next.look);
          return next;
        };
        confirmed = navigator.locks ? await navigator.locks.request(editKey, publish) : await publish();
      } catch {
        if (mounted.current && queuedAppearance.current === next) {
          setAppearanceError('Could not share your character change. Select it again to retry.');
        }
      }
      if (mounted.current && queuedAppearance.current === next) {
        queuedAppearance.current = null;
        setDraft(null);
        if (isCurrentEdit(editKey, next)) {
          if (confirmed && samePokerAppearance(next.previousPreference, loadPokerAppearance())) {
            savePokerAppearance(confirmed.look, confirmed.otherModel);
          }
          try { localStorage.removeItem(editKey); } catch { /* Storage is optional. */ }
        }
      }
    }
    savingAppearance.current = false;
  };

  const closeCharacter = () => {
    setEditingCharacter(false);
    (characterButton.current ?? document.getElementById('poker-hud-controls'))?.focus();
  };

  const isHost = room.playerId === room.hostId;
  const votes = room.players.filter(player => player.hasVoted).length;
  const results = getDealerResults(room);

  const worldCommand = (action: WorldCommand, vote?: string) => {
    if (action === 'room' || action === 'story' || action === 'players') setPanel(current => current === action ? null : action);
    else if (action === 'vote') onAction('vote', { vote: room.yourVote === vote ? null : vote });
    else if (action === 'santa-hat') {
      const current = queuedAppearance.current?.look ?? myAppearance;
      const next = equipSantaHat(current);
      if (next !== current) changeLook(next);
    }
    else if (action === 'backstage') {
      if (pending || reconnecting) return;
      if (panel) closePanel();
      onAction('backstage', { open: !room.backstageOpen });
    }
    else if (action === 'cabinet') onAction('cabinet', { open: vote === 'open' });
    else if (action === 'lights') onAction('lights', { off: !room.lightsOff });
    else onAction(action);
  };

  const switchTableView = () => {
    setShow3D(!show3D);
    try {
      localStorage.setItem(tableViewKey, show3D ? '2d' : '3d');
    } catch {
      // Apply the view for this visit.
    }
  };

  const closePanel = () => {
    (document.getElementById('poker-control-' + panel) ?? document.getElementById('poker-hud-controls'))?.focus();
    setPanel(null);
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      setCopyStatus('Invite link copied.');
    } catch {
      setCopyStatus('Copy the URL from your address bar, or share the room code.');
    }
  };

  const storyPanel = (
      <section className="story-panel" aria-label="Current story">
        <span className="round">ROUND {String(room.round).padStart(2, '0')}</span>
        {isHost && !room.revealed ? (
          <StoryEditor key={room.round + ':' + room.story} story={room.story} pending={pending}
            onSave={story => onAction('story', { story })} />
        ) : (
          <div className="story-title"><span>Current story</span><strong>{room.story || 'No story added'}</strong></div>
        )}
      </section>
  );

  const playerList = (
    <ul className="players" aria-label="Players">
      {room.players.map(player => {
        const shownVote = room.revealed && player.hasVoted ? player.vote : null;
        const outlier = shownVote !== null && results?.outlierCards.has(shownVote) === true;
        return (
          <li className={outlier ? 'player outlier' : 'player'} key={player.id}>
            <div className={shownVote !== null ? 'player-card voted revealed' : player.hasVoted ? 'player-card voted' : 'player-card'}
              aria-hidden="true">{shownVote ?? (player.hasVoted ? '♠' : '· · ·')}</div>
            <strong>{player.name}{player.id === room.playerId && <span> (you)</span>}
              {player.id === flamingPlayer && <> <span role="img" title="Avatar flames" aria-label="Avatar flames">🔥</span></>}
            </strong>
            <span className="player-status">
              {player.id === room.hostId && 'Host · '}
              {shownVote !== null ? estimateLabel(shownVote) : player.hasVoted ? 'Voted' : room.revealed ? 'No vote' : 'Thinking…'}
              {outlier && ' · Outlier'}
            </span>
            {isHost && player.id !== room.playerId && (
              <Button variant="outlined" className="host-button" type="button" disabled={pending}
                aria-label={'Make ' + player.name + ' host'} onClick={() => onAction('host', { playerId: player.id })}>
                Make host
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );

  const roomActions = <>
    <Button variant="outlined" type="button" onClick={copyLink}>Copy invite link</Button>
    <Button variant="outlined" type="button" disabled={pending} onClick={onLeave}>Leave room</Button>
  </>;

  const standardTable = <>
    {show3D && <div className="room-actions fallback-actions">{roomActions}</div>}
    {storyPanel}
    <section className="play-area" aria-label="Poker table">
        <div className="table">
          <div className="poker-table-status">
            <h2>{room.revealed ? 'Estimates revealed' : 'Voting is open'}</h2>
            <p aria-live="polite">{votes} of {room.players.length} voted</p>
            {!room.revealed && <progress className="vote-progress" aria-label="Votes cast"
              value={votes} max={Math.max(1, room.players.length)} />}
            {results && (
              <div className="table-estimate" aria-live="polite">
                <span>Deck estimate</span>
                <strong>{results.estimateCard ?? results.statusLabel}</strong>
              </div>
            )}
            {isHost ? (
              <Button variant="contained" type="button" disabled={pending || (!room.revealed && votes === 0)}
                onClick={() => onAction(room.revealed ? 'next' : 'reveal')}>
                {room.revealed ? 'Start next round' : 'Reveal cards'} <span aria-hidden="true">→</span>
              </Button>
            ) : (
              <p>{room.revealed ? 'Waiting for the host to start the next round.' : 'The host will reveal the estimates.'}</p>
            )}
            <div className="shared-chip-controls">
              <span aria-live="polite">{room.chipTossCount ?? 0} {room.chipTossCount === 1 ? 'chip' : 'chips'} on the table</span>
              <Button variant="outlined" type="button" disabled={pending} onClick={() => onAction('toss')}>Toss chip</Button>
            </div>
          </div>
        </div>
        {playerList}
      </section>

      <section className="deck-panel" aria-label="Estimate cards">
        <h2>What’s your estimate?</h2>
        <div className="deck">
          {room.deck.map(card => (
            <Button key={card} type="button" className={room.yourVote === card ? 'estimate-card selected' : 'estimate-card'}
              disabled={room.revealed || pending} aria-pressed={room.yourVote === card} aria-label={estimateLabel(card)}
              onClick={() => onAction('vote', { vote: room.yourVote === card ? null : card })}>
              {card}
            </Button>
          ))}
        </div>
      </section>
    </>;

  const controlsPanel = panel && (
    <section className="poker-inline-panel" id="poker-room-panel" aria-labelledby="poker-panel-title"
      onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); closePanel(); } }}>
      <div className="poker-inline-panel-heading">
        <h3 id="poker-panel-title">{panel === 'players' ? 'Players' : panel === 'story' ? 'Current story' : 'Room settings'}</h3>
        <IconButton autoFocus onClick={closePanel} aria-label="Close table panel"><Close fontSize="small" /></IconButton>
      </div>
      {panel === 'story' && storyPanel}
      {panel === 'players' && playerList}
      {panel === 'room' && <>
        <p>{room.gameName} · Round {room.round}</p>
        <p className="room-code">Room code <strong>{room.code}</strong></p>
        <div className="room-actions">{roomActions}</div>
      </>}
    </section>
  );

  const viewActions = <>
    <Button variant="outlined" type="button" ref={characterButton} aria-expanded={editingCharacter}
      aria-label="Your character" title="Your character"
      aria-controls={editingCharacter ? 'poker-character-editor' : undefined}
      onClick={() => setEditingCharacter(open => !open)}>
      <PersonOutline className="poker-character-icon" fontSize="small" /><span>Your character</span>
    </Button>
    <Button variant="outlined" className="view-toggle" type="button"
      onClick={switchTableView}>{show3D ? 'Exit 3D' : 'Enter 3D'}</Button>
  </>;
  const heading = (
    <div className="workspace-heading">
      <div>
        <h1 className="game-title">{room.gameName}</h1>
        <p className="room-code">Room code <strong>{room.code}</strong></p>
      </div>
      <div className="room-actions">{viewActions}{!show3D && roomActions}</div>
    </div>
  );
  const editor = editingCharacter && (
    <section className="poker-character-editor" id="poker-character-editor" aria-labelledby="poker-character-title"
      onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); closeCharacter(); } }}>
      <header>
        <h2 id="poker-character-title">Your character</h2>
        <span role="status">{draftAppearance ? 'Sharing changes…' : 'Visible to the room'}</span>
        <Button variant="outlined" type="button" autoFocus aria-label="Close character editor" onClick={closeCharacter}>Done</Button>
      </header>
      {appearanceError && <Alert severity="error">{appearanceError}</Alert>}
      <PokerAppearanceFields appearance={myAppearance} onChange={changeLook} />
    </section>
  );
  return (
    <main ref={workspace} className={show3D ? 'workspace immersive-workspace' : 'workspace'}>
      {!show3D && heading}
      <div className="room-feedback">
        <span role="status">{reconnecting ? 'Reconnecting to the poker server…' : copyStatus}</span>
        {error && <Alert severity="error">{error}</Alert>}
        {!editingCharacter && appearanceError && <Alert severity="error">{appearanceError}</Alert>}
      </div>
      {editingCharacter && show3D ? <Dialog open fullWidth maxWidth="md" container={workspace.current}
        aria-labelledby="poker-character-title" onClose={closeCharacter}
        slotProps={{ paper: { sx: { m: 1.5, width: 'calc(100% - 24px)', maxHeight: 'calc(100% - 24px)' } } }}>
        {editor}
      </Dialog> : editor}
      {show3D ? <PokerScene workspace={workspace} room={displayedRoom} outlierCards={results?.outlierCards} pending={pending || reconnecting} onCommand={worldCommand}
        christmas={christmas} activePanel={panel} controlsPanel={controlsPanel} viewActions={viewActions} onPlayTicTacToe={onPlayTicTacToe}
        fallback={<>{heading}{standardTable}</>} /> : standardTable}
    </main>
  );
};

export default PokerTable;
