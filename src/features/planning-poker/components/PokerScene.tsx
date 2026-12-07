import { Button } from '@mui/material';
import { lazy, Suspense, useCallback, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import type { RoomState } from '../api/pokerApi';
import type { PokerWorldProps } from './PokerRoom3D';

const LiveScene = lazy(() => import('./PokerRoom3D').catch(() => ({ default: UnavailableScene })));

const UnavailableScene = ({ onUnavailable }: { onUnavailable: () => void }) => {
  useEffect(onUnavailable, [onUnavailable]);
  return <Button type="button" variant="outlined" onClick={onUnavailable}>Use standard table</Button>;
};

const PokerScene = ({ fallback: standardTable, outlierCards, ...props }: PokerWorldProps & { fallback: ReactNode; outlierCards?: ReadonlySet<string> }) => {
  const [unavailable, setUnavailable] = useState(false);
  const showFallback = useCallback(() => setUnavailable(true), []);
  const fallback = <>
    <IllustratedTable room={props.room} outlierCards={outlierCards} />
    <p className="scene-fallback-note">The standard table is ready while 3D is unavailable or loading.</p>
    {standardTable}
  </>;

  if (unavailable || typeof WebGL2RenderingContext === 'undefined') return fallback;

  return <Suspense fallback={fallback}><LiveScene {...props} onUnavailable={showFallback} /></Suspense>;
};

export default PokerScene;

const IllustratedTable = ({ room, outlierCards }: { room: RoomState; outlierCards?: ReadonlySet<string> }) => {
  const seats = room.players.slice(0, 12);

  return (
    <div className="poker-scene" aria-hidden="true">
      <div className="poker-scene-floor" />
      <div className="poker-scene-board">
        <div className="poker-scene-rail" />
        <div className="poker-scene-felt">
          <i className="poker-scene-suit">♠</i>
          <span className="poker-scene-stack stack-left" />
          <span className="poker-scene-stack stack-right" />
        </div>
        {seats.map((player, index) => {
          const angle = Math.PI / 2 + index * 2 * Math.PI / seats.length;
          const style = {
            '--seat-x': (50 + Math.cos(angle) * 45) + '%',
            '--seat-y': (50 + Math.sin(angle) * 41) + '%',
          } as CSSProperties;
          const value = room.revealed && player.hasVoted ? player.vote : null;
          return (
            <span key={player.id} style={style} className={
              'poker-scene-seat' + (value !== null ? ' face-up' : player.hasVoted ? ' face-down' : '')
                + (value !== null && outlierCards?.has(value) ? ' outlier' : '')
            }>{value ?? (player.hasVoted ? '♠' : '')}</span>
          );
        })}
      </div>
    </div>
  );
};
