import { Button, IconButton } from '@mui/material';
import Fullscreen from '@mui/icons-material/Fullscreen';
import FullscreenExit from '@mui/icons-material/FullscreenExit';
import Tune from '@mui/icons-material/Tune';
import PokerVoteStrip from './PokerVoteStrip';
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { RoomState } from '../api/pokerApi';
import { createPokerRoom3D } from '../scene/pokerRoomScene';
import { loadPreviewAvatarModels, releasePreviewAvatarModels } from '../scene/avatars/pokerPreviewAvatar';
import type { WorldCommand } from '../model/worldCommand';
import { getDealerResults } from '../model/pokerRoundResults';
import PokerVoteBreakdown from './PokerVoteBreakdown';
import { usePokerFullscreen } from '../hooks/usePokerFullscreen';
import { useKonamiCode } from '../hooks/useKonamiCode';

export type { WorldCommand } from '../model/worldCommand';

export interface PokerWorldProps {
  workspace: RefObject<HTMLElement | null>;
  room: RoomState;
  pending: boolean;
  onCommand: (action: WorldCommand, vote?: string) => void;
  activePanel?: 'room' | 'story' | 'players' | null;
  controlsPanel?: ReactNode;
  viewActions?: ReactNode;
}

const PokerRoom3D = ({ workspace, room, pending, onCommand, activePanel, controlsPanel, viewActions, onUnavailable }: PokerWorldProps & {
  onUnavailable: () => void;
}) => {
  const viewport = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const [departure, setDeparture] = useState<{ version: number; message: string } | null>(null);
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
  useKonamiCode(ready && !activePanel && !toolsOpen, () => onCommand('avatar-flames'));

  useEffect(() => {
    if (!toolsOpen) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !toolsPanel.current?.contains(event.target)
          && !toolsButton.current?.contains(event.target)) setToolsOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setToolsOpen(false); toolsButton.current?.focus(); }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [toolsOpen]);

  const panel = (action: 'room' | 'story' | 'players') => {
    setToolsOpen(false);
    onCommand(action);
  };

  useEffect(() => {
    const host = viewport.current;
    const overlay = strip.current;
    if (!host || !overlay) return;
    let closed = false;
    // Shared assets can finish loading after the player has switched to 2D,
    // or while a newer room snapshot is arriving.
    void loadPreviewAvatarModels().then(() => {
      if (closed) {
        window.setTimeout(releasePreviewAvatarModels, 0);
        return;
      }
      scene.current = createPokerRoom3D(host, overlay, onUnavailable,
        (action, vote) => command.current(action, vote), setCamera,
        (names, version) => setDeparture({ version, message: names.join(', ') + ' left the room.' }));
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
        <Button type="button" className="poker-hud-story" aria-label="Current story"
          title={room.story || 'Current story'} aria-expanded={activePanel === 'story'} onClick={() => panel('story')}>
          {room.story || 'Current story'}
        </Button>
        {results ? <PokerVoteBreakdown key={room.round} results={results} />
          : <span className="poker-hud-progress"><b>{votes}/{room.players.length}</b> voted</span>}
        <div className="poker-hud-actions" role="group" aria-label="Room actions">
          <div className="poker-hud-quick" onClick={() => {
            setToolsOpen(false);
            if (activePanel) onCommand(activePanel);
          }}>
            <Button type="button" className="poker-hud-fpv" aria-label="First-person view" title="First-person view"
              disabled={!ready} aria-pressed={camera.firstPerson} onClick={() => scene.current?.setFirstPerson(!camera.firstPerson)}>
              FPV
            </Button>
            {viewActions}
          </div>
          <Button type="button" id="poker-hud-controls" ref={toolsButton} aria-label="Table controls"
            title="Table controls"
            aria-expanded={toolsOpen} aria-controls="poker-hud-tools" onClick={() => {
              if (activePanel) onCommand(activePanel);
              setToolsOpen(!toolsOpen);
            }}>
            <Tune fontSize="small" /><span>Controls</span>
          </Button>
          <IconButton className="poker-hud-fullscreen" ref={fullscreenButton} onClick={toggleFullscreen}
            aria-label={fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'} title={fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}>
            {fullscreen ? <FullscreenExit fontSize="small" /> : <Fullscreen fontSize="small" />}
          </IconButton>
        </div>
        {toolsOpen && <div id="poker-hud-tools" className="poker-hud-tools" ref={toolsPanel} role="group" aria-label="Table controls">
          <div className="poker-hud-tool-row">
            <Button type="button" autoFocus aria-label="Room settings" onClick={() => panel('room')}>Settings</Button>
            <Button type="button" aria-label="Edit current story" onClick={() => panel('story')}>Story</Button>
            <Button type="button" aria-label="Players" onClick={() => panel('players')}>Players · {room.players.length}</Button>
          </div>
          <div className="poker-hud-tool-row" role="group" aria-label="Camera controls">
            <Button type="button" aria-label="Zoom out" title="Zoom out" disabled={!camera.canZoomOut} onClick={() => scene.current?.zoomBy(1.2)}>−</Button>
            <Button type="button" aria-label="Zoom in" title="Zoom in" disabled={!camera.canZoomIn} onClick={() => scene.current?.zoomBy(1 / 1.2)}>+</Button>
            <Button type="button" aria-label="Reset view" onClick={() => scene.current?.resetView()}>Reset</Button>
          </div>
        </div>}
        {controlsPanel}
      </header>
      <div className="poker-room-viewport" data-chip-count={room.chipTossCount ?? 0} ref={viewport} role="group" aria-label="Interactive 3D poker table"
        aria-describedby="poker-world-help">
        <PokerVoteStrip ref={strip} room={room} pending={pending} results={results} onCommand={onCommand} ready={ready}
          departure={departure?.version === room.version ? departure.message : undefined} />
        {ready && <div className="poker-object-keys" role="group" aria-label="Room objects">
          <Button type="button" disabled={pending} aria-pressed={!room.lightsOff}
            onClick={() => onCommand('lights')}>Room lights</Button>
          <Button type="button" disabled={pending} onClick={() => onCommand('window-cleaner')}>Knock twice on the window</Button>
          <Button type="button" onClick={() => scene.current?.touchSpider()}>Touch the spider</Button>
        </div>}
        {(room.backstageOpen || camera.viewingSet) && <Button type="button" className="poker-set-view"
          onClick={() => scene.current?.viewSet(!camera.viewingSet)}>
          {camera.viewingSet ? 'Back to table' : 'View film crew'}
        </Button>}
      </div>
      <p className="poker-room-hint" id="poker-world-help">
        {ready ? (camera.firstPerson ? 'First-person view · Drag to look around' : 'Drag to rotate')
          + ' · Scroll or pinch to zoom · Tap a card to vote' : 'Loading the 3D room…'}
      </p>
    </div>
  );
};

export default PokerRoom3D;
