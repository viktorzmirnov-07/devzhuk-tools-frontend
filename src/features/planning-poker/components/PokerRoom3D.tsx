import { Button, IconButton, LinearProgress, TextField } from '@mui/material';
import Fullscreen from '@mui/icons-material/Fullscreen';
import FullscreenExit from '@mui/icons-material/FullscreenExit';
import GroupOutlined from '@mui/icons-material/GroupOutlined';
import SportsEsportsOutlined from '@mui/icons-material/SportsEsportsOutlined';
import RestoreOutlined from '@mui/icons-material/RestoreOutlined';
import ScheduleRounded from '@mui/icons-material/ScheduleRounded';
import StickyNote2Outlined from '@mui/icons-material/StickyNote2Outlined';
import Tune from '@mui/icons-material/Tune';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import ZoomInOutlined from '@mui/icons-material/ZoomInOutlined';
import ZoomOutOutlined from '@mui/icons-material/ZoomOutOutlined';
import PokerVoteStrip from './PokerVoteStrip';
import PokerPresent from './PokerPresent';
import PokerLightingPicker from './PokerLightingPicker';
import PokerClubView, { FridgeUnlocked } from './PokerClubView';
import { loadFridgeAccess, saveFridgeAccess, type ClubView } from '../model/pokerCabinet';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import PokerArcade from '../arcade/PokerArcade';
import { arcadeGames, playerMark, playerMatch, type ArcadeGame, type PlayTicTacToe } from '../model/pokerArcade';
import type { RoomState } from '../api/pokerApi';
import { loadPokerQuality, savePokerQuality, type PokerQuality } from '../model/pokerQuality';
import { loadPokerLighting, pokerLightingPresets, savePokerLighting } from '../model/pokerLighting';
import { createPokerRoom3D } from '../scene/pokerRoomScene';
import { loadPreviewAvatarModels, releasePreviewAvatarModels } from '../scene/avatars/pokerPreviewAvatar';
import type { WorldCommand } from '../model/worldCommand';
import { getDealerResults } from '../model/pokerRoundResults';
import PokerVoteBreakdown from './PokerVoteBreakdown';
import { usePokerFullscreen } from '../hooks/usePokerFullscreen';
import { useInvitationCode, useKonamiCode } from '../hooks/useKonamiCode';

export type { WorldCommand } from '../model/worldCommand';

export interface PokerWorldProps {
  christmas?: boolean;
  workspace: RefObject<HTMLElement | null>;
  room: RoomState;
  pending: boolean;
  onCommand: (action: WorldCommand, vote?: string) => void;
  onPlayTicTacToe?: PlayTicTacToe;
  activePanel?: 'room' | 'story' | 'players' | null;
  controlsPanel?: ReactNode;
  viewActions?: ReactNode;
}

const PokerRoom3D = ({ workspace, room, pending, onCommand, activePanel, controlsPanel, viewActions, onUnavailable, onPlayTicTacToe, christmas }: PokerWorldProps & {
  onUnavailable: () => void;
}) => {
  const viewport = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const [departure, setDeparture] = useState<{ version: number; message: string } | null>(null);
  const scene = useRef<ReturnType<typeof createPokerRoom3D>>(null);
  const [quality, setQuality] = useState(loadPokerQuality);
  const [lighting, setLighting] = useState(loadPokerLighting);
  const lightingLabel = pokerLightingPresets.find(preset => preset.id === lighting)?.label ?? 'Local time';
  const latest = useRef({ room, pending, quality, lighting });
  latest.current = { room, pending, quality, lighting };
  const command = useRef(onCommand);
  command.current = onCommand;
  const [camera, setCamera] = useState({ firstPerson: false, viewingSet: false, canZoomIn: true, canZoomOut: true });
  const [ready, setReady] = useState(false);
  const [game, setGame] = useState<ArcadeGame | null>(null);
  const [visitedArcade, setVisitedArcade] = useState(false);
  const [fridgeUnlocked, setFridgeUnlocked] = useState(loadFridgeAccess);
  const [showUnlock, setShowUnlock] = useState(false);
  const unlockTimer = useRef<number>(undefined);
  const [club, setClub] = useState<ClubView | null>(null);
  const match = playerMatch(room.ticTacToe, room.playerId);
  const myTurn = match && match.turn === playerMark(match, room.playerId);
  const [menu, setMenu] = useState<'tools' | 'lighting' | null>(null);
  const toolsOpen = menu === 'tools';
  const lightingOpen = menu === 'lighting';
  const clock = useRef<HTMLDivElement>(null);
  const clockButton = useRef<HTMLButtonElement>(null);
  const toolsPanel = useRef<HTMLDivElement>(null);
  const toolsButton = useRef<HTMLButtonElement>(null);
  const { fullscreen, toggleFullscreen, fullscreenButton } = usePokerFullscreen(workspace);
  const votes = room.players.filter(player => player.hasVoted).length;
  const results = useMemo(() => getDealerResults(room), [room]);
  const atTable = ready && !activePanel && !menu && !game && !club;
  useKonamiCode(atTable, () => onCommand('avatar-flames'));
  useInvitationCode(atTable || (ready && club === 'note'), () => {
    if (!fridgeUnlocked) {
      saveFridgeAccess();
      setFridgeUnlocked(true);
    }
    // Let an already unlocked player confirm their access by entering the code again.
    window.clearTimeout(unlockTimer.current);
    setShowUnlock(true);
    unlockTimer.current = window.setTimeout(() => setShowUnlock(false), 3500);
  });
  useEffect(() => () => window.clearTimeout(unlockTimer.current), []);

  useLayoutEffect(() => {
    if (ready) scene.current?.focusClub(club, fridgeUnlocked);
  }, [club, fridgeUnlocked, ready]);

  const play = (id: ArcadeGame) => {
    setMenu(null);
    setVisitedArcade(true);
    setGame(id);
  };
  useLayoutEffect(() => {
    if (visitedArcade) scene.current?.focusArcade(game);
  }, [game, visitedArcade]);

  useEffect(() => {
    if (!menu) return;
    const outside = (event: Event) => {
      if (!(event.target instanceof Node)) return;
      const inside = menu === 'lighting' ? clock.current?.contains(event.target)
        : toolsPanel.current?.contains(event.target) || toolsButton.current?.contains(event.target);
      if (!inside) setMenu(current => current === menu ? null : current);
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
    };
  }, [menu]);

  const toggleMenu = (next: 'tools' | 'lighting') => {
    if (activePanel) onCommand(activePanel);
    setMenu(menu === next ? null : next);
  };

  const panel = (action: 'room' | 'story' | 'players') => {
    setMenu(null);
    onCommand(action);
  };

  useEffect(() => {
    const host = viewport.current;
    const overlay = strip.current;
    if (!host || !overlay) return;
    let closed = false;
    // Shared assets can finish loading after the player has switched to 2D,
    // or while a newer room snapshot is arriving.
    void loadPreviewAvatarModels().then(async () => {
      if (closed) {
        window.setTimeout(releasePreviewAvatarModels, 0);
        return;
      }
      scene.current = createPokerRoom3D(host, overlay, onUnavailable,
        (action, vote) => {
          if (action === 'blocks' || action === 'snake' || action === 'tic-tac-toe') play(action);
          else if (action === 'note' || action === 'fridge') setClub(action);
          else command.current(action, vote);
        }, setCamera,
        (names, version) => setDeparture({ version, message: names.join(', ') + ' left the room.' }),
        latest.current.quality, latest.current.lighting);
      scene.current.update(latest.current.room, latest.current.pending);
      await scene.current.prepare();
      if (!closed) setReady(true);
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
        <div className="poker-hud-summary">
          <div className="poker-hud-room">
            <h1 title={room.gameName}>{room.gameName}</h1>
            <small>Round {room.round}</small>
          </div>
          {results ? <PokerVoteBreakdown key={room.round} results={results} />
            : <Button type="button" id="poker-control-players" className="poker-hud-progress" title="Show players"
                aria-label={`Players, ${votes} of ${room.players.length} voted`}
                aria-expanded={activePanel === 'players'} onClick={() => panel('players')}>
                <GroupOutlined fontSize="small" />
                <span><b>{votes}/{room.players.length}</b> voted</span>
                <LinearProgress aria-hidden="true" variant="determinate" value={100 * votes / Math.max(1, room.players.length)} />
              </Button>}
        </div>
        <Button type="button" id="poker-control-story" className="poker-hud-story" aria-label="Current story"
          title={room.story || 'Current story'} aria-expanded={activePanel === 'story'} onClick={() => panel('story')}>
          <StickyNote2Outlined fontSize="small" />
          <span>{room.story || 'Story'}</span>
        </Button>
        <div ref={clock} className="poker-clock" onKeyDown={event => {
          if (event.key === 'Escape' && lightingOpen) {
            event.stopPropagation();
            setMenu(null);
            clockButton.current?.focus();
          }
        }}>
          <IconButton ref={clockButton} aria-label="Room lighting" aria-description={lightingLabel}
            title={'Room lighting · ' + lightingLabel} aria-expanded={lightingOpen} aria-haspopup="dialog"
            aria-controls={lightingOpen ? 'poker-lighting-picker' : undefined}
            data-lighting={lighting} onClick={() => toggleMenu('lighting')}>
            <ScheduleRounded />
          </IconButton>
          {lightingOpen && <PokerLightingPicker lighting={lighting} onChange={mode => {
            setLighting(mode);
            savePokerLighting(mode);
            scene.current?.setLighting(mode);
          }} />}
        </div>
        <div className="poker-hud-actions" role="group" aria-label="Room actions">
          <div className="poker-hud-quick" onClick={() => {
            setMenu(null);
            if (activePanel) onCommand(activePanel);
          }}>
            <Button type="button" className="poker-hud-fpv" aria-label="First-person view" title="First-person view"
              disabled={!ready} aria-pressed={camera.firstPerson} onClick={() => scene.current?.setFirstPerson(!camera.firstPerson)}>
              <VisibilityOutlined fontSize="small" /><span>FPV</span>
            </Button>
            {viewActions}
          </div>
          <Button type="button" id="poker-hud-controls" ref={toolsButton} aria-label="Table controls"
            title="Table controls"
            aria-expanded={toolsOpen} aria-controls="poker-hud-tools" onClick={() => toggleMenu('tools')}>
            <Tune fontSize="small" /><span>Controls</span>
          </Button>
          <IconButton className="poker-hud-fullscreen" ref={fullscreenButton} onClick={toggleFullscreen}
            aria-label={fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'} title={fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}>
            {fullscreen ? <FullscreenExit fontSize="small" /> : <Fullscreen fontSize="small" />}
          </IconButton>
        </div>
        {toolsOpen && <div id="poker-hud-tools" className="poker-hud-tools" ref={toolsPanel} role="group" aria-label="Table controls"
          onKeyDown={event => {
            if (event.key === 'Escape') {
              event.stopPropagation();
              setMenu(null);
              toolsButton.current?.focus();
            }
          }}>
          <div className="poker-hud-tool-row">
            <Button type="button" autoFocus aria-label="Room settings" onClick={() => panel('room')}>Room</Button>
            <Button type="button" aria-label="Edit current story" onClick={() => panel('story')}>Story</Button>
            <Button type="button" aria-label="Players" onClick={() => panel('players')}>Players · {room.players.length}</Button>
          </div>
          <div className="poker-hud-tool-row" role="group" aria-label="Camera controls">
            <Button type="button" aria-label="Zoom out" title="Zoom out" disabled={!camera.canZoomOut} onClick={() => scene.current?.zoomBy(1.2)}><ZoomOutOutlined /></Button>
            <Button type="button" aria-label="Zoom in" title="Zoom in" disabled={!camera.canZoomIn} onClick={() => scene.current?.zoomBy(1 / 1.2)}><ZoomInOutlined /></Button>
            <Button type="button" aria-label="Reset view" onClick={() => scene.current?.resetView()}><RestoreOutlined fontSize="small" />Reset</Button>
          </div>
          <div className="poker-hud-tool-row" role="group" aria-label="Wall games">
            {arcadeGames.map(({ id, title }) => <Button key={id} type="button" disabled={!ready}
              onClick={() => play(id)}>{title}</Button>)}
          </div>
          <TextField select label="Graphics quality" value={quality} size="small"
            slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
            onChange={event => {
              const next = event.target.value as PokerQuality;
              setQuality(next);
              savePokerQuality(next);
              scene.current?.setQuality(next);
            }}>
            <option value="auto">Automatic</option>
            <option value="performance">Performance</option>
            <option value="balanced">Balanced</option>
            <option value="high">High</option>
          </TextField>
        </div>}
        {controlsPanel}
      </header>
      <div className={'poker-room-viewport' + (game ? ' arcade-active' : club && ready ? ' club-active' : '')} data-chip-count={room.chipTossCount ?? 0} ref={viewport} role="group" aria-label="Interactive 3D poker table"
        aria-describedby="poker-world-help">
        <PokerVoteStrip ref={strip} room={room} pending={pending} results={results} onCommand={onCommand} ready={ready && !game && !club}
          departure={departure?.version === room.version ? departure.message : undefined} />
        {match && !game && <Button className="arcade-return" type="button" startIcon={<SportsEsportsOutlined />}
          aria-label="Return to tic-tac-toe" onClick={() => play('tic-tac-toe')}>
          {myTurn ? 'Your turn' : match.result ? 'Match over' : 'Tic-tac-toe'}
        </Button>}
        {visitedArcade && <PokerArcade game={game} room={room} viewport={viewport} onPlay={onPlayTicTacToe} onExit={() => setGame(null)} />}
        {ready && club && <PokerClubView view={club} fridgeUnlocked={fridgeUnlocked} onExit={() => setClub(null)} />}
        <div className="poker-fridge-notice" role="status">
          {showUnlock && atTable && <FridgeUnlocked />}
        </div>
        {!ready && <div className="poker-room-loading" role="status">
          Preparing the 3D table
          <LinearProgress aria-label="Loading the 3D room" />
        </div>}
        {ready && christmas && <PokerPresent
          equipped={!!room.players.find(player => player.id === room.playerId)?.appearance?.santaHat}
          onOpen={() => onCommand('santa-hat')} />}
        {ready && <div className="poker-object-keys" role="group" aria-label="Room objects">
          <Button type="button" disabled={pending} aria-pressed={!room.lightsOff}
            onClick={() => onCommand('lights')}>Room lights</Button>
          <Button type="button" disabled={pending} onClick={() => onCommand('window-cleaner')}>Window</Button>
          <Button type="button" onClick={() => scene.current?.touchSpider()}>Spider</Button>
          <Button type="button" disabled={pending} onClick={() => onCommand('confetti')}>Scoreboard</Button>
          <Button type="button" disabled={pending} aria-pressed={!!room.backstageOpen}
            onClick={() => onCommand('backstage')}>Card Games book</Button>
          <Button type="button" disabled={pending} onClick={() => scene.current?.tapPillow('left')}>Left pillow</Button>
          <Button type="button" disabled={pending} onClick={() => scene.current?.tapPillow('right')}>Right pillow</Button>
          {room.cabinetOpen && <Button type="button" onClick={() => setClub('note')}>Note</Button>}
          {fridgeUnlocked && <Button type="button" onClick={() => setClub('fridge')}>Refrigerator</Button>}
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
