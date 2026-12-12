import { IconButton, LinearProgress, Modal } from '@mui/material';
import ZoomOutMapRounded from '@mui/icons-material/ZoomOutMapRounded';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import EmojiEventsRounded from '@mui/icons-material/EmojiEventsRounded';
import CloudOffRounded from '@mui/icons-material/CloudOffRounded';
import { lazy, Suspense, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { RoomState } from '../api/pokerApi';
import { arcadeGames, playerMatch, type ArcadeGame, type PlayTicTacToe } from '../model/pokerArcade';
import { useArcadeRecords } from './useArcadeRecords';
import TicTacToe from './TicTacToe';
import './PokerArcade.css';

const SoloArcade = lazy(() => import('./solo/SoloArcade'));
const ArcadeStandings = lazy(() => import('./ArcadeStandings'));
const ArcadeIdentity = lazy(() => import('./ArcadeIdentity'));

interface Props {
  game: ArcadeGame | null;
  room: RoomState;
  viewport: RefObject<HTMLDivElement | null>;
  onPlay?: PlayTicTacToe;
  onExit: () => void;
}

const PokerArcade = ({ game, room, viewport, onPlay, onExit }: Props) => {
  const wheel = useRef({ at: 0, distance: 0 });
  const content = useRef<HTMLDivElement>(null);
  const [panel, setPanel] = useState<'game' | 'board' | 'profile'>('game');
  const [selected, setSelected] = useState<ArcadeGame>('snake');
  const playing = panel === 'game';
  const match = playerMatch(room.ticTacToe, room.playerId);
  const records = useArcadeRecords(!game || playing ? game : selected, !playing, match?.result);
  const title = playing ? arcadeGames.find(item => item.id === game)?.title
    : panel === 'board' ? 'Leaderboard' : 'Profile & code';
  const close = () => { setPanel('game'); onExit(); };
  const back = () => setPanel(panel === 'profile' ? 'board' : 'game');
  useLayoutEffect(() => {
    if (content.current) content.current.scrollTop = 0;
  }, [game, panel, selected]);
  return <Modal open={!!game} keepMounted disablePortal container={viewport.current} style={game ? undefined : { display: 'none' }}
    onClose={playing ? close : back} className="poker-arcade" onWheel={event => {
      if (!game || event.ctrlKey || !playing) return;
      const scroller = event.target instanceof Element && event.target.closest('.arcade-content');
      if (scroller && scroller.scrollHeight > scroller.clientHeight + 1) return;
      const delta = event.deltaY * (event.deltaMode ? 16 : 1);
      const last = wheel.current;
      const distance = Math.max(0, (event.timeStamp - last.at < 220 ? last.distance : 0) + delta);
      wheel.current = { at: event.timeStamp, distance };
      if (distance >= 90) close();
    }}>
    <section className="arcade-screen" role="dialog" aria-modal="true" tabIndex={-1}
      aria-labelledby="arcade-title">
      <header>
        {!playing && <IconButton title={panel === 'profile' ? 'Back to leaderboard' : 'Back to game'}
          aria-label={panel === 'profile' ? 'Back to leaderboard' : 'Back to game'} onClick={back}>
          <ArrowBackRounded fontSize="small" />
        </IconButton>}
        <h2 id="arcade-title">{title}</h2>
        {playing && game && records.enabled && <IconButton aria-label="Leaderboard"
          title={records.unsaved || records.error ? 'Scores offline · Open leaderboard to retry' : 'Leaderboard'}
          onClick={() => { setSelected(game); setPanel('board'); }}>
          {records.unsaved || records.error ? <CloudOffRounded /> : <EmojiEventsRounded />}
        </IconButton>}
        <IconButton title="Zoom out to table" aria-label="Zoom out to table" onClick={close}>
          <ZoomOutMapRounded fontSize="small" />
        </IconButton>
      </header>
      <div className="arcade-content" ref={content}>
        <Suspense fallback={<LinearProgress aria-label="Loading game" />}>
          {(['blocks', 'snake'] as const).map(id => <div key={id + records.generation} hidden={id !== game || !playing}>
            <SoloArcade game={id} active={id === game && playing} accountBest={records.profile?.[id]}
              onScore={(score, seed, moves) => records.record({ game: id, score, seed, moves })} />
          </div>)}
        </Suspense>
        {game === 'tic-tac-toe' && <div hidden={!playing}><TicTacToe room={room} onPlay={onPlay} /></div>}
        {game && !playing && <Suspense fallback={<LinearProgress aria-label="Loading leaderboard" />}>
          {panel === 'profile' && records.profile
            ? <ArcadeIdentity profile={records.profile} update={records.update} onBack={back} />
            : <ArcadeStandings game={selected} onGame={setSelected} data={records.data} loading={records.loading}
                error={records.error || (records.unsaved ? 'Your latest score has not synced yet.' : '')}
                onRefresh={records.reload} onProfile={() => setPanel('profile')} />}
        </Suspense>}
      </div>
    </section>
  </Modal>;
};

export default PokerArcade;
