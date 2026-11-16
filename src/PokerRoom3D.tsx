import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { RoomState } from './pokerApi';
import { createPokerRoom3D } from './pokerRoomScene';
import type { WorldCommand } from './pokerSceneControls';
import { numericEstimate } from './pokerDecks';

export type { WorldCommand } from './pokerSceneControls';

const formatEstimate = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

export interface PokerWorldProps {
  room: RoomState;
  pending: boolean;
  onCommand: (action: WorldCommand, vote?: string) => void;
  activePanel?: 'room' | 'story' | 'players' | null;
  controlsPanel?: ReactNode;
}

export default function PokerRoom3D({ room, pending, onCommand, activePanel, controlsPanel, onUnavailable }: PokerWorldProps & {
  onUnavailable: () => void;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const scene = useRef<ReturnType<typeof createPokerRoom3D>>(null);
  const command = useRef(onCommand);
  command.current = onCommand;
  const [camera, setCamera] = useState({ firstPerson: false, canZoomIn: true, canZoomOut: true });
  const votes = room.players.filter(player => player.hasVoted).length;
  const estimates = room.players.map(player => player.vote === null ? null : numericEstimate(player.vote))
    .filter((value): value is number => value !== null);
  const average = estimates.length ? estimates.reduce((sum, value) => sum + value, 0) / estimates.length : null;
  const unanimous = room.revealed && room.players.length > 1 && estimates.length === room.players.length
    && estimates.every(value => value === estimates[0]);

  useEffect(() => {
    if (!viewport.current) return;

    try {
      scene.current = createPokerRoom3D(viewport.current, onUnavailable,
        (action, vote) => command.current(action, vote), setCamera);
    } catch {
      onUnavailable();
      return;
    }

    return () => {
      scene.current?.dispose();
      scene.current = null;
    };
  }, [onUnavailable]);

  useEffect(() => {
    scene.current?.update(room, pending);
  }, [room, pending]);

  return (
    <div className="poker-room-3d">
      <section className="poker-scene-panel" aria-label="Round overview">
        <div className="poker-scene-summary">
          <div className="poker-scene-story">
            <p>Round {room.round}<span>{room.revealed ? 'Estimates revealed' : 'Voting is open'}</span></p>
            <h2 title={room.story || 'What are we estimating?'}>{room.story || 'What are we estimating?'}</h2>
          </div>
          <div className={'poker-scene-result' + (unanimous ? ' is-unanimous' : '')}>
            <strong>{room.revealed ? average === null ? '—' : formatEstimate.format(average) : `${votes}/${room.players.length}`}</strong>
            <span>{room.revealed ? average === null ? 'No numeric votes' : unanimous ? 'Average · All agree' : 'Average' : 'Voted'}</span>
          </div>
        </div>
        <div className="poker-scene-toolbar">
          <div className="poker-scene-room-actions" role="group" aria-label="Room controls">
            <button type="button" id="poker-control-room" aria-label="Room settings" aria-expanded={activePanel === 'room'}
              aria-controls={activePanel === 'room' ? 'poker-room-panel' : undefined} onClick={() => onCommand('room')}>Settings</button>
            <button type="button" id="poker-control-story" aria-label="Current story" aria-expanded={activePanel === 'story'}
              aria-controls={activePanel === 'story' ? 'poker-room-panel' : undefined} onClick={() => onCommand('story')}>Story</button>
            <button type="button" id="poker-control-players" aria-label="Players" aria-expanded={activePanel === 'players'}
              aria-controls={activePanel === 'players' ? 'poker-room-panel' : undefined} onClick={() => onCommand('players')}>Players {room.players.length}</button>
          </div>
          <div className="poker-scene-view-actions" role="group" aria-label="Camera controls">
            <button type="button" className="poker-camera-icon" aria-label="Zoom out" title="Zoom out"
              disabled={!camera.canZoomOut} onClick={() => scene.current?.zoomBy(1.2)}>−</button>
            <button type="button" className="poker-camera-icon" aria-label="Zoom in" title="Zoom in"
              disabled={!camera.canZoomIn} onClick={() => scene.current?.zoomBy(1 / 1.2)}>+</button>
            <button type="button" className="poker-camera-icon" aria-label="Reset view" title="Reset view"
              onClick={() => scene.current?.resetView()}>↺</button>
            <button type="button" className="poker-camera-fpv" aria-label="First-person view"
              aria-pressed={camera.firstPerson} title="View the table from your seat"
              onClick={() => scene.current?.setFirstPerson(!camera.firstPerson)}>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" />
              </svg>
              FPV <span>{camera.firstPerson ? 'on' : 'off'}</span>
            </button>
          </div>
        </div>
        {controlsPanel}
      </section>
      <div className="poker-room-viewport" ref={viewport} role="group" aria-label="Interactive 3D poker table"
        aria-describedby="poker-world-help" />
      <p className="poker-room-hint" id="poker-world-help">
        {camera.firstPerson ? 'First-person view · Drag to look around' : 'Drag to rotate'} · Scroll or pinch to zoom · Tap a card to vote
      </p>
    </div>
  );
}
