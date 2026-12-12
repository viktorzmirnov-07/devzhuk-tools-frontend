import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type Ref } from 'react';
import { Button } from '@mui/material';
import type { RoomState } from '../api/pokerApi';
import { estimateLabel } from '../model/pokerDecks';
import type { DealerResults } from '../model/pokerRoundResults';
import type { WorldCommand } from '../model/worldCommand';
import './pokerVoteStrip.css';

type VoteStripProps = {
  room: RoomState;
  pending: boolean;
  results: DealerResults | null;
  onCommand: (action: WorldCommand, value?: string) => void;
  ref?: Ref<HTMLDivElement>;
  ready?: boolean;
  departure?: string;
};

const PokerVoteStrip = ({ room, pending, results, onCommand, ref, ready = true, departure }: VoteStripProps) => {
  const deck = useRef<HTMLDivElement>(null);
  const tossTimer = useRef<number | undefined>(undefined);
  const [coolingDown, setCoolingDown] = useState(false);
  const count = room.chipTossCount ?? 0;
  const votes = room.players.filter(player => player.hasVoted).length;
  const outlier = room.yourVote !== null && results?.outlierCards.has(room.yourVote);
  const roundLabel = room.revealed ? 'Start next round' : 'Reveal cards';
  const isHost = room.playerId === room.hostId;
  // All preset decks fit in two phone rows. Longer custom labels retain their natural width and scroll.
  const compact = !room.revealed && room.deck.length <= 13 && room.deck.every(card => card.length <= 3);
  const columns = Math.ceil((room.deck.length + (isHost ? 3 : 1)) / 2);

  useEffect(() => () => window.clearTimeout(tossTimer.current), []);
  useEffect(() => { if (deck.current) deck.current.scrollLeft = 0; }, [room.round]);
  useEffect(() => {
    const element = deck.current;
    if (!element) return;
    const scrollDeck = (event: WheelEvent) => {
      if (event.ctrlKey || event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
      const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? element.clientWidth : 1;
      const previous = element.scrollLeft;
      element.scrollLeft += event.deltaY * scale;
      if (element.scrollLeft !== previous) event.preventDefault();
    };
    element.addEventListener('wheel', scrollDeck, { passive: false });
    return () => element.removeEventListener('wheel', scrollDeck);
  }, []);

  const navigate = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!(event.target instanceof HTMLButtonElement)) return;
    const element = event.currentTarget;
    const buttons = Array.from(element.querySelectorAll('button'));
    const index = buttons.indexOf(event.target);
    const positions: Record<string, number> = {
      Home: 0, End: buttons.length - 1, ArrowLeft: Math.max(0, index - 1), ArrowRight: Math.min(buttons.length - 1, index + 1),
    };
    if (!Object.hasOwn(positions, event.key)) return;
    event.preventDefault();
    const next = buttons[positions[event.key]];
    next.focus({ preventScroll: true });
    if (!element.clientWidth) return;
    const left = next.offsetLeft - element.scrollLeft;
    if (left < 0) element.scrollLeft += left;
    else if (left + next.offsetWidth > element.clientWidth) element.scrollLeft += left + next.offsetWidth - element.clientWidth;
  };

  const toss = () => {
    if (pending || tossTimer.current !== undefined) return;
    setCoolingDown(true);
    tossTimer.current = window.setTimeout(() => {
      tossTimer.current = undefined;
      setCoolingDown(false);
    }, 750);
    onCommand('toss');
  };

  return <div ref={ref} className={compact ? 'poker-vote-strip compact' : 'poker-vote-strip'} role="group" aria-label="3D table controls"
    style={{ visibility: ready ? 'visible' : 'hidden', '--deck-columns': columns } as CSSProperties}>
    <div ref={deck} className="poker-strip-deck" role="group" aria-label="Choose your estimate" hidden={room.revealed} onKeyDown={navigate}>
      {room.deck.map(card => <Button key={card} title={estimateLabel(card)} aria-label={estimateLabel(card)}
        aria-pressed={card === room.yourVote} aria-disabled={pending || room.revealed}
        onClick={() => { if (!pending && !room.revealed) onCommand('vote', card); }}>{card}</Button>)}
    </div>
    <span className={'poker-strip-vote' + (outlier ? ' outlier' : '')} hidden={!room.revealed}>
      {outlier ? 'Your outlier vote ' : 'Your vote '}<strong>{room.yourVote ?? '—'}</strong>
    </span>
    <div className="poker-strip-actions">
      {isHost && <Button className="poker-strip-round" title={roundLabel} aria-label={roundLabel}
        disabled={pending || (!room.revealed && votes === 0)} onClick={() => onCommand(room.revealed ? 'next' : 'reveal')}>
        {room.revealed ? 'Next round' : 'Reveal'}
      </Button>}
      <Button className="poker-strip-toss" title="Toss chip" aria-label="Toss chip" disabled={pending || coolingDown} onClick={toss}>Toss chip</Button>
    </div>
    <span className="poker-strip-announcement" role="status">{departure ||
      `Round ${room.round}. ${room.story || 'No story added'}. ${votes} of ${room.players.length} voted. ${results ? results.statusLabel + '. ' : ''}${count} ${count === 1 ? 'chip' : 'chips'} on the table.`}</span>
  </div>;
};

export default PokerVoteStrip;
