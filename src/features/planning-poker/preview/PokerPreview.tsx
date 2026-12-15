import { Button, TextField, ThemeProvider } from '@mui/material';
import { playerNamed } from '../../../app/preferencesSlice';
import { useToolsDispatch, useToolsSelector } from '../../../app/store';
import { createToolsTheme } from '../../../app/theme';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { isPokerChristmas, subscribePokerChristmas } from '../model/pokerChristmas';
import {
  equipSantaHat, guestPreviewAppearance, loadPokerAppearance, savePokerAppearance, withoutSantaHat,
} from '../model/pokerPreviewAppearance';
import PokerAppearanceFields from '../components/wardrobe/PokerAppearanceFields';
import PokerPresent from '../components/PokerPresent';
import type { createPokerPreviewScene } from '../scene/pokerPreviewScene';
import { useKonamiCode } from '../hooks/useKonamiCode';
import './PokerPreview.css';

const estimates = ['1', '2', '3', '5', '8', '13', '?'];
const guestEstimates = ['5', '3', '8', '2', '5', '13'];

type Scene = Awaited<ReturnType<typeof createPokerPreviewScene>>;
type SceneStatus = 'loading' | 'ready' | 'unavailable';

const loungeTheme = createToolsTheme('light');

const PokerPreview = ({ onExit }: { onExit?: () => void }) => {
  const [look, setAppearance] = useState(loadPokerAppearance);
  const christmas = useSyncExternalStore(subscribePokerChristmas, isPokerChristmas);
  const appearance = useMemo(() => christmas ? look : withoutSantaHat(look), [christmas, look]);
  const [persisted, setPersisted] = useState(false);
  const dispatch = useToolsDispatch();
  const name = useToolsSelector(state => state.preferences.playerName);
  const [draftName, setDraftName] = useState(name);
  const [nameError, setNameError] = useState(false);
  const [round, setRound] = useState(1);
  const [vote, setVote] = useState<string | null>(null);
  const [guestVote, setGuestVote] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [mobilePanel, setMobilePanel] = useState<'appearance' | 'round'>('appearance');
  const [sceneStatus, setSceneStatus] = useState<SceneStatus>('loading');
  const [attempt, setAttempt] = useState(0);
  const viewport = useRef<HTMLDivElement>(null);
  const scene = useRef<Scene | null>(null);
  const guestTimer = useRef<number | undefined>(undefined);
  useKonamiCode(sceneStatus === 'ready' && Boolean(name), () => scene.current?.showAvatarFlames());

  useEffect(() => {
    const host = viewport.current;
    if (!host) return;
    let cancelled = false;
    let world: Scene | undefined;
    const unavailable = () => {
      if (!cancelled) setSceneStatus('unavailable');
    };
    void import('../scene/pokerPreviewScene').then(async ({ createPokerPreviewScene }) => {
      if (cancelled) return;
      world = await createPokerPreviewScene(host, unavailable, () => setAppearance(equipSantaHat));
      if (cancelled) { world.dispose(); return; }
      world.setAppearance(1, guestPreviewAppearance);
      scene.current = world;
      setSceneStatus('ready');
    }).catch(unavailable);
    return () => {
      cancelled = true;
      world?.dispose();
      scene.current = null;
    };
  }, [attempt]);

  useEffect(() => {
    if (sceneStatus === 'ready') scene.current?.setAppearance(0, appearance);
  }, [appearance, sceneStatus]);

  useEffect(() => {
    setPersisted(savePokerAppearance(appearance));
  }, [appearance]);

  useEffect(() => () => window.clearTimeout(guestTimer.current), []);

  const join = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next = draftName.trim();
    if (!next) { setNameError(true); return; }
    dispatch(playerNamed(next));
    setNameError(false);
  };

  const castVote = (value: string) => {
    if (!name || revealed || sceneStatus === 'loading') return;
    setVote(value);
    if (vote !== null) return;
    if (sceneStatus === 'ready') scene.current?.sip(0);
    guestTimer.current = window.setTimeout(() => {
      setGuestVote(guestEstimates[(round - 1) % guestEstimates.length]);
      scene.current?.sip(1);
    }, 950);
  };

  const nextRound = () => {
    setRound(current => current + 1);
    setVote(null);
    setGuestVote(null);
    setRevealed(false);
  };

  const playerLabel = (value: string | null) => {
    if (revealed && value !== null) return value + (value === '?' ? ' · Unsure' : value === '1' ? ' point' : ' points');
    return value !== null ? 'Voted' : 'Thinking';
  };

  return (
    <ThemeProvider theme={loungeTheme}><main className="ppv">
      <div className="ppv-wrap">
        <header className="ppv-heading">
          <div>
            <a className="ppv-back" href="#poker" onClick={onExit && (event => { event.preventDefault(); onExit(); })}>
              <span aria-hidden="true">←</span> Planning poker
            </a>
            <h1>The poker lounge</h1>
          </div>
          <span className="ppv-preview-label">Two-seat preview</span>
        </header>

        {!name && (
          <form className="ppv-join" onSubmit={join}>
            <label htmlFor="ppv-name">Take your seat <small>What should we call you?</small></label>
            <TextField id="ppv-name" fullWidth={false} placeholder="Your name" autoComplete="given-name"
              value={draftName} onChange={event => { setDraftName(event.target.value); setNameError(false); }}
              error={nameError} slotProps={{ htmlInput: { maxLength: 40, 'aria-describedby': nameError ? 'ppv-name-error' : undefined } }} />
            <Button className="ppv-action" type="submit">Join preview</Button>
            {nameError && <span id="ppv-name-error" className="ppv-error" role="alert">Enter a name to take a seat.</span>}
          </form>
        )}

        <div className="ppv-layout" data-mobile-panel={mobilePanel}>
          <section className="ppv-stage" aria-label="Two-seat lounge">
            <div className="ppv-stage-frame">
              <div className="ppv-viewport" ref={viewport} role="group" aria-label="3D lounge with your character on the left and a demo player on the right" />
              {sceneStatus !== 'ready' && (
                <div className="ppv-fallback" role="status">
                  {sceneStatus === 'loading' ? <span>Opening the lounge…</span> : <>
                    <strong>3D view unavailable</strong>
                    <span>You can still choose a look and play a practice round.</span>
                    <Button type="button" onClick={() => { setSceneStatus('loading'); setAttempt(value => value + 1); }}>Retry 3D</Button>
                  </>}
                </div>
              )}
              {sceneStatus === 'ready' && <span className="ppv-orbit-hint">Drag to look around<span> · Arrow keys</span></span>}
              {sceneStatus === 'ready' && christmas && <PokerPresent equipped={!!appearance.santaHat}
                onOpen={() => setAppearance(equipSantaHat)} />}
            </div>
            <div className="ppv-seats" aria-live="polite" aria-atomic="true">
              <div>
                <span className="ppv-seat-dot" aria-hidden="true" />
                <p><strong>{name || 'Your seat'}</strong><small>{name ? 'You' : 'Open seat'}</small></p>
                {name && <span className={'ppv-seat-status' + (vote !== null ? ' has-vote' : '')}>{playerLabel(vote)}</span>}
              </div>
              <div>
                <span className="ppv-seat-dot guest" aria-hidden="true" />
                <p><strong>Jules</strong><small>Demo player</small></p>
                <span className={'ppv-seat-status' + (guestVote !== null ? ' has-vote' : '')}>{playerLabel(guestVote)}</span>
              </div>
            </div>
          </section>

          <div className="ppv-mobile-panels" aria-label="Preview controls" role="group">
            <Button type="button" aria-pressed={mobilePanel === 'appearance'} onClick={() => setMobilePanel('appearance')}>Appearance</Button>
            <Button type="button" aria-pressed={mobilePanel === 'round'} onClick={() => setMobilePanel('round')}>Play a round</Button>
          </div>
          <section className="ppv-editor ppv-panel" aria-labelledby="ppv-editor-title">
            <header className="ppv-panel-heading">
              <h2 id="ppv-editor-title">Your character</h2>
              <span>{persisted ? 'Saved on this device' : 'For this visit'}</span>
            </header>
            <PokerAppearanceFields appearance={appearance} onChange={setAppearance} />
          </section>
          <section className="ppv-round ppv-panel" aria-labelledby="ppv-round-title">
            <header className="ppv-panel-heading">
              <h2 id="ppv-round-title">{revealed ? 'Round results' : 'Your estimate'}</h2>
              <span>Round {round}</span>
            </header>
            {revealed ? <>
              <p className="ppv-round-description">{vote === guestVote ? 'You and Jules agree.' : 'Both estimates are in.'} You chose <strong>{vote}</strong> and Jules chose <strong>{guestVote}</strong>.</p>
              <Button className="ppv-action" type="button" onClick={nextRound}>Next round <span aria-hidden="true">→</span></Button>
            </> : <>
              <p className="ppv-round-description">{!name ? 'Enter your name above to vote.'
                : sceneStatus === 'unavailable' ? 'Choose a card to vote.' : 'Choose a card to vote and take a sip.'}</p>
              <div className="ppv-round-controls">
                <div className="ppv-deck" role="group" aria-label="Estimate cards">
                  {estimates.map(value => (
                    <Button type="button" key={value} aria-label={'Vote ' + value} aria-pressed={vote === value}
                      disabled={!name || sceneStatus === 'loading'} onClick={() => castVote(value)}>{value}</Button>
                  ))}
                </div>
                <Button className="ppv-action" type="button" disabled={guestVote === null} onClick={() => setRevealed(true)}>Reveal votes</Button>
              </div>
            </>}
          </section>
        </div>
      </div>
    </main></ThemeProvider>
  );
};

export default PokerPreview;
