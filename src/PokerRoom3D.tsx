import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { RoomState } from './pokerApi';
import { createPokerRoom3D } from './pokerRoomScene';
import { loadPreviewAvatarModels, releasePreviewAvatarModels } from './pokerPreviewAvatar';
import type { WorldCommand } from './pokerSceneControls';
import { getDealerResults } from './pokerRoundResults';
import PokerVoteBreakdown from './PokerVoteBreakdown';
import { usePokerFullscreen } from './usePokerFullscreen';

export type { WorldCommand } from './pokerSceneControls';

export interface PokerWorldProps {
  workspace: RefObject<HTMLElement | null>;
  room: RoomState;
  pending: boolean;
  onCommand: (action: WorldCommand, vote?: string) => void;
  activePanel?: 'room' | 'story' | 'players' | null;
  controlsPanel?: ReactNode;
  viewActions?: ReactNode;
}

export default function PokerRoom3D({ workspace, room, pending, onCommand, activePanel, controlsPanel, viewActions, onUnavailable }: PokerWorldProps & {
  onUnavailable: () => void;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const scene = useRef<ReturnType<typeof createPokerRoom3D>>(null);
  const latest = useRef({ room, pending });
  latest.current = { room, pending };
  const command = useRef(onCommand);
  command.current = onCommand;
  const [camera, setCamera] = useState({ firstPerson: false, viewingSet: false, canZoomIn: true, canZoomOut: true });
  const [ready, setReady] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const toolsPanel = useRef<HTMLDivElement>(null);
  const toolsButton = useRef<HTMLButtonElement>(null);
  const { fullscreen, toggleFullscreen, fullscreenButton } = usePokerFullscreen(workspace);
  const votes = room.players.filter(player => player.hasVoted).length;
  const results = getDealerResults(room);

  useEffect(() => {
    if (!toolsOpen) return;
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !toolsPanel.current?.contains(event.target)
          && !toolsButton.current?.contains(event.target)) setToolsOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') { setToolsOpen(false); toolsButton.current?.focus(); }
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [toolsOpen]);

  function panel(action: 'room' | 'story' | 'players') {
    setToolsOpen(false);
    onCommand(action);
  }

  useEffect(() => {
    const host = viewport.current;
    if (!host) return;
    let closed = false;
    // Shared assets can finish loading after the player has switched to 2D,
    // or while a newer room snapshot is arriving.
    void loadPreviewAvatarModels().then(() => {
      if (closed) {
        window.setTimeout(releasePreviewAvatarModels, 0);
        return;
      }
      scene.current = createPokerRoom3D(host, onUnavailable,
        (action, vote) => command.current(action, vote), setCamera);
      scene.current.update(latest.current.room, latest.current.pending);
      setReady(true);
    }).catch(() => { if (!closed) onUnavailable(); });

    return () => {
      closed = true;
      scene.current?.dispose();
      scene.current = null;
      window.setTimeout(releasePreviewAvatarModels, 0);
    };
  }, [onUnavailable]);

  useEffect(() => {
    scene.current?.update(room, pending);
  }, [room, pending]);

  return (
    <div className="poker-room-3d">
      <header className="poker-hud" aria-label="Round overview">
        <div className="poker-hud-room">
          <h1 title={room.gameName}>{room.gameName}</h1>
          <small>Round {room.round}</small>
        </div>
        <button type="button" className="poker-hud-story" aria-label="Current story"
          title={room.story || 'Current story'} aria-expanded={activePanel === 'story'} onClick={() => panel('story')}>
          {room.story || 'Current story'}
        </button>
        {results ? <PokerVoteBreakdown key={room.round} results={results} />
          : <span className="poker-hud-progress"><b>{votes}/{room.players.length}</b> voted</span>}
        <div className="poker-hud-actions" role="group" aria-label="Room actions">
          <div className="poker-hud-quick" onClick={() => {
            setToolsOpen(false);
            if (activePanel) onCommand(activePanel);
          }}>
            <button type="button" className="poker-hud-fpv" aria-label="First-person view" title="First-person view"
              disabled={!ready} aria-pressed={camera.firstPerson} onClick={() => scene.current?.setFirstPerson(!camera.firstPerson)}>
              FPV
            </button>
            {viewActions}
          </div>
          <button type="button" id="poker-hud-controls" ref={toolsButton} aria-label="Table controls"
            title="Table controls"
            aria-expanded={toolsOpen} aria-controls="poker-hud-tools" onClick={() => {
              if (activePanel) onCommand(activePanel);
              setToolsOpen(!toolsOpen);
            }}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
              <path d="M3 7h6m4 0h8M3 17h10m4 0h4"/><circle cx="11" cy="7" r="2"/><circle cx="15" cy="17" r="2"/>
            </svg><span>Controls</span>
          </button>
          <button type="button" className="poker-hud-fullscreen" ref={fullscreenButton} onClick={toggleFullscreen}
            aria-label={fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'} title={fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}>
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d={fullscreen ? 'M3 8h5V3m13 5h-5V3M3 16h5v5m13-5h-5v5' : 'M9 3H3v6m12-6h6v6M3 15v6h6m6 0h6v-6'} />
            </svg>
          </button>
        </div>
        {toolsOpen && <div id="poker-hud-tools" className="poker-hud-tools" ref={toolsPanel} role="group" aria-label="Table controls">
          <div className="poker-hud-tool-row">
            <button type="button" autoFocus aria-label="Room settings" onClick={() => panel('room')}>Settings</button>
            <button type="button" aria-label="Edit current story" onClick={() => panel('story')}>Story</button>
            <button type="button" aria-label="Players" onClick={() => panel('players')}>Players · {room.players.length}</button>
          </div>
          <div className="poker-hud-tool-row" role="group" aria-label="Camera controls">
            <button type="button" aria-label="Zoom out" title="Zoom out" disabled={!camera.canZoomOut} onClick={() => scene.current?.zoomBy(1.2)}>−</button>
            <button type="button" aria-label="Zoom in" title="Zoom in" disabled={!camera.canZoomIn} onClick={() => scene.current?.zoomBy(1 / 1.2)}>+</button>
            <button type="button" aria-label="Reset view" onClick={() => scene.current?.resetView()}>Reset</button>
          </div>
        </div>}
        {controlsPanel}
      </header>
      <div className="poker-room-viewport" ref={viewport} role="group" aria-label="Interactive 3D poker table"
        aria-describedby="poker-world-help">
        {ready && <div className="poker-object-keys" role="group" aria-label="Room objects">
          <button type="button" disabled={pending} aria-pressed={!room.lightsOff}
            onClick={() => onCommand('lights')}>Room lights</button>
          <button type="button" disabled={pending} onClick={() => onCommand('window-cleaner')}>Knock twice on the window</button>
          <button type="button" onClick={() => scene.current?.touchSpider()}>Touch the spider</button>
        </div>}
        {(room.backstageOpen || camera.viewingSet) && <button type="button" className="poker-set-view"
          onClick={() => scene.current?.viewSet(!camera.viewingSet)}>
          {camera.viewingSet ? 'Back to table' : 'View film crew'}
        </button>}
      </div>
      <p className="poker-room-hint" id="poker-world-help">
        {ready ? (camera.firstPerson ? 'First-person view · Drag to look around' : 'Drag to rotate')
          + ' · Scroll or pinch to zoom · Tap a card to vote' : 'Loading the 3D room…'}
      </p>
    </div>
  );
}
