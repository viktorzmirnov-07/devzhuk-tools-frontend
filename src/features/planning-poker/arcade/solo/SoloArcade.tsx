import { memo, useCallback, useEffect, useEffectEvent, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Button, IconButton } from '@mui/material';
import ArrowBack from '@mui/icons-material/ArrowBack';
import ArrowDownward from '@mui/icons-material/ArrowDownward';
import ArrowForward from '@mui/icons-material/ArrowForward';
import ArrowUpward from '@mui/icons-material/ArrowUpward';
import Pause from '@mui/icons-material/Pause';
import PlayArrow from '@mui/icons-material/PlayArrow';
import RotateRight from '@mui/icons-material/RotateRight';
import VerticalAlignBottom from '@mui/icons-material/VerticalAlignBottom';
import { playMove, startRun, type Move, type SoloGame } from './soloRun';
import { NextPiece, SoloBoard } from './SoloBoard';
import './SoloArcade.css';

type Props = {
  game: SoloGame;
  active: boolean;
  accountBest?: number;
  onScore?: (score: number, seed: number, moves: string) => void;
};
const directions = [
  ['left', 'Left', ArrowBack], ['up', 'Up', ArrowUpward],
  ['down', 'Down', ArrowDownward], ['right', 'Right', ArrowForward],
] as const;
const keys: Record<string, Move> = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right', Space: 'drop',
};
const readBest = (key: string) => {
  try {
    const saved = Number(localStorage.getItem(key));
    if (Number.isSafeInteger(saved) && saved > 0) return saved;
  } catch { /* Scores still work in memory. */ }
  return 0;
};

const Session = ({ game, active, onScore, accountBest }: Props) => {
  const blocks = game === 'blocks';
  const scoreKey = 'planning-poker.best.' + game;
  const [best, setBest] = useState(() => readBest(scoreKey));
  const [run, setRun] = useState(() => startRun(game, 1));
  const { board } = run;
  const [phase, setPhase] = useState<'ready' | 'playing' | 'paused'>('ready');
  const root = useRef<HTMLDivElement>(null);
  const play = useRef<HTMLButtonElement>(null);
  const swipe = useRef<{ id: number; x: number; y: number } | null>(null);
  const running = active && !board.over && phase === 'playing';
  const speed = board.kind === 'blocks' ? Math.min(10, 1 + Math.floor(board.placed / 8))
    : Math.min(10, 1 + Math.floor(board.score / 40));
  const delay = blocks ? 740 - speed * 54 : 222 - speed * 14;

  const move = useCallback((action: Move) => {
    if (!running) return;
    setRun(previous => playMove(previous, action));
  }, [running]);

  useEffect(() => {
    if (!active && phase === 'playing') setPhase('paused');
    if (!running) {
      swipe.current = null;
      if (active) play.current?.focus({ preventScroll: true });
      return;
    }
    const timer = window.setInterval(() => move('tick'), delay);
    const pause = () => setPhase('paused');
    const visibility = () => { if (document.hidden) pause(); };
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('blur', pause);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('blur', pause);
    };
  }, [active, phase, running, delay, move]);

  const reportScore = useEffectEvent((score: number) => {
    if (run.moves !== null) onScore?.(score, run.seed, run.moves);
  });
  useEffect(() => {
    if (board.score > 0) reportScore(board.score);
  }, [board.score]);

  useEffect(() => {
    if (accountBest !== undefined || board.score <= best) return;
    const high = Math.max(board.score, readBest(scoreKey));
    setBest(high);
    try { localStorage.setItem(scoreKey, String(high)); } catch { /* Keep the in-memory best. */ }
  }, [board.score, best, scoreKey, accountBest]);

  const start = () => {
    if (!active) return;
    if (phase === 'ready' || board.over) {
      const seed = crypto.getRandomValues(new Uint32Array(1))[0] || 1;
      setRun(startRun(game, seed));
    }
    setPhase('playing');
    root.current?.focus({ preventScroll: true });
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const key = event.code || event.key;
    if (key === 'KeyP' || key.toLowerCase() === 'p') {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat && !board.over) {
        if (running) setPhase('paused');
        else if (phase === 'paused') start();
      }
      return;
    }
    const action = keys[key];
    if (!running || !action || (action === 'drop' && (!blocks || event.target !== root.current))) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat || (blocks && action !== 'up' && action !== 'drop')) move(action);
  };
  const swipeStart = (event: PointerEvent<HTMLDivElement>) => {
    if (!running || blocks || !event.isPrimary) return;
    root.current?.focus({ preventScroll: true });
    swipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const swipeTurn = (event: PointerEvent) => {
    if (swipe.current?.id !== event.pointerId) return;
    const dx = event.clientX - swipe.current.x, dy = event.clientY - swipe.current.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 14) return;
    move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
    swipe.current = null;
  };

  const finished = board.kind === 'snake' && board.chip === null;
  const message = board.over ? (finished ? 'Board cleared!' : 'Game over') : phase === 'paused' ? 'Paused'
    : blocks ? 'Fill rows to clear them' : 'Collect the red chips';
  return <div ref={root} tabIndex={-1} role="group" aria-label="Arcade controls" className={'poker-solo ' + game}
    onKeyDown={active ? onKey : undefined}>
    <div className="solo-score">
      <div>Score<strong>{board.score}</strong></div>
      {board.kind === 'blocks' ? <div className="solo-next">Next<NextPiece next={board.next} /></div>
        : <div>Speed<strong>{speed}</strong></div>}
      <div>Best<strong>{Math.max(accountBest ?? best, board.score)}</strong></div>
      <IconButton title="Pause (P)" aria-label="Pause game" disabled={!running} onClick={() => setPhase('paused')}>
        <Pause />
      </IconButton>
    </div>
    <div className="solo-board" onPointerDown={swipeStart} onPointerMove={swipeTurn}
      onPointerUp={swipeTurn} onLostPointerCapture={() => { swipe.current = null; }}
      style={{ touchAction: running && !blocks ? 'none' : 'auto' }}>
      <SoloBoard game={board} />
      {!running && <div className="solo-overlay">
        <strong role="status">{message}</strong>
        <Button ref={play} variant="contained" startIcon={<PlayArrow />} onClick={start}>
          {board.over ? 'Play again' : phase === 'paused' ? 'Resume' : 'Start game'}
        </Button>
      </div>}
    </div>
    <div className="solo-pad" onClick={() => root.current?.focus({ preventScroll: true })}>
      {directions.map(([action, label, Icon]) => {
        const rotate = blocks && action === 'up';
        const name = rotate ? 'Rotate' : label;
        return <IconButton disabled={!running} key={action} aria-label={name} title={name} onClick={() => move(action)}>
          {rotate ? <RotateRight /> : <Icon />}
        </IconButton>;
      })}
      {blocks && <IconButton disabled={!running} title="Drop (Space)" aria-label="Drop" onClick={() => move('drop')}>
        <VerticalAlignBottom />
      </IconButton>}
    </div>
    {run.moves === null
      ? <small role="status">Replay full. Further points are unranked.</small>
      : <small>{blocks ? '← → Move · ↑ Rotate · ↓ Lower · Space Drop' : 'Swipe or use arrow keys to turn'}</small>}
  </div>;
};

const SoloArcade = memo((props: Props) => <Session key={props.game} {...props} />);

export default SoloArcade;
