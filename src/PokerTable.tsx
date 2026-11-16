import { useState } from 'react';
import { cards, type RoomState } from './pokerApi';

function cardLabel(card: string) {
  if (card === '?') return 'Not sure';
  if (card === '☕') return 'Coffee break';
  return card + ' points';
}

interface PokerTableProps {
  room: RoomState;
  pending: boolean;
  reconnecting: boolean;
  error: string;
  onLeave: () => void;
  onAction: (action: 'vote' | 'story' | 'reveal' | 'next', details?: object) => void;
}

function StoryEditor({ story, pending, onSave }: {
  story: string;
  pending: boolean;
  onSave: (story: string) => void;
}) {
  const [draft, setDraft] = useState(story);

  return (
    <form className="story-editor" onSubmit={event => { event.preventDefault(); onSave(draft); }}>
      <label htmlFor="story">What are we estimating?</label>
      <div>
        <input id="story" placeholder="Add a story or task title…" maxLength={160} value={draft}
          onChange={event => setDraft(event.target.value)} />
        <button className="secondary" disabled={pending || story === draft.trim()}>Save story</button>
      </div>
    </form>
  );
}

export default function PokerTable({ room, pending, reconnecting, error, onLeave, onAction }: PokerTableProps) {
  const [copyStatus, setCopyStatus] = useState('');
  const isHost = room.playerId === room.hostId;
  const votes = room.players.filter(player => player.hasVoted).length;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(location.href);
      setCopyStatus('Invite link copied.');
    } catch {
      setCopyStatus('Copy the URL from your address bar, or share the room code.');
    }
  }

  return (
    <main className="workspace">
      <div className="workspace-heading">
        <div>
          <h1>Your estimation table</h1>
          <p className="room-code">Room code <strong>{room.code}</strong></p>
        </div>
        <div className="room-actions">
          <button className="secondary" type="button" onClick={copyLink}>Copy invite link</button>
          <button className="secondary" type="button" disabled={pending} onClick={onLeave}>Leave room</button>
        </div>
      </div>
      <div className="room-feedback">
        <span role="status">{reconnecting ? 'Reconnecting to the poker server…' : copyStatus}</span>
        {error && <p className="error" role="alert">{error}</p>}
      </div>

      <section className="story-panel" aria-label="Current story">
        <span className="round">ROUND {String(room.round).padStart(2, '0')}</span>
        {isHost && !room.revealed ? (
          <StoryEditor key={room.round + ':' + room.story} story={room.story} pending={pending}
            onSave={story => onAction('story', { story })} />
        ) : (
          <div className="story-title"><span>Current story</span><strong>{room.story || 'No story added'}</strong></div>
        )}
      </section>

      <section className="play-area" aria-label="Poker table">
        <div className="table">
          <h2>{room.revealed ? 'Estimates revealed' : 'Voting is open'}</h2>
          <p aria-live="polite">{votes} of {room.players.length} voted</p>
          {isHost ? (
            <button className="primary" type="button" disabled={pending || (!room.revealed && votes === 0)}
              onClick={() => onAction(room.revealed ? 'next' : 'reveal')}>
              {room.revealed ? 'Start next round' : 'Reveal cards'} <span aria-hidden="true">→</span>
            </button>
          ) : (
            <p>{room.revealed ? 'Waiting for the host to start the next round.' : 'The host will reveal the estimates.'}</p>
          )}
        </div>
        <ul className="players" aria-label="Players">
          {room.players.map(player => (
            <li className="player" key={player.id}>
              <div
                className={player.vote !== null ? 'player-card voted revealed' : player.hasVoted ? 'player-card voted' : 'player-card'}
                aria-hidden="true"
              >{player.vote ?? (player.hasVoted ? '♠' : '· · ·')}</div>
              <strong>{player.name}{player.id === room.playerId && <span> (you)</span>}</strong>
              <span className="player-status">
                {player.id === room.hostId && 'Host · '}
                {player.vote !== null ? cardLabel(player.vote) : player.hasVoted ? 'Voted' : room.revealed ? 'No vote' : 'Thinking…'}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="deck-panel" aria-label="Estimate cards">
        <h2>What’s your estimate?</h2>
        <div className="deck">
          {cards.map(card => (
            <button key={card} type="button" className={room.yourVote === card ? 'estimate-card selected' : 'estimate-card'}
              disabled={room.revealed || pending} aria-pressed={room.yourVote === card} aria-label={cardLabel(card)}
              onClick={() => onAction('vote', { vote: room.yourVote === card ? null : card })}>
              {card}
            </button>
          ))}
        </div>
        <p className="deck-hint">? &nbsp; Not sure <span>·</span> ☕ &nbsp; Need a break</p>
      </section>
    </main>
  );
}
