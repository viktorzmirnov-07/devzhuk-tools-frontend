import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  guestPreviewAppearance, loadPokerAppearance, savePokerAppearance,
} from './pokerPreviewAppearance';
import PokerAppearanceFields from './PokerAppearanceFields';
import type { createPokerPreviewScene } from './pokerPreviewScene';
import './PokerPreview.css';

const nameKey = 'planning-poker.name';
const estimates = ['1', '2', '3', '5', '8', '13', '?'];
const guestEstimates = ['5', '3', '8', '2', '5', '13'];

function readPreference(key: string) {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

function writePreference(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}


type Scene = Awaited<ReturnType<typeof createPokerPreviewScene>>;
type SceneStatus = 'loading' | 'ready' | 'unavailable';

export default function PokerPreview({ onExit }: { onExit?: () => void }) {
  const [appearance, setAppearance] = useState(loadPokerAppearance);
  const [persisted, setPersisted] = useState(false);
  const [name, setName] = useState(() => readPreference(nameKey).trim().slice(0, 40));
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

  useEffect(() => {
    const host = viewport.current;
    if (!host) return;
    let cancelled = false;
    let world: Scene | undefined;
    const unavailable = () => {
      if (!cancelled) setSceneStatus('unavailable');
    };
    void import('./pokerPreviewScene').then(async ({ createPokerPreviewScene }) => {
      if (cancelled) return;
      world = await createPokerPreviewScene(host, unavailable);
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

  function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = draftName.trim();
    if (!next) { setNameError(true); return; }
    writePreference(nameKey, next);
    setName(next);
    setNameError(false);
  }

  function castVote(value: string) {
    if (!name || revealed || sceneStatus === 'loading') return;
    setVote(value);
    if (vote !== null) return;
    if (sceneStatus === 'ready') scene.current?.sip(0);
    guestTimer.current = window.setTimeout(() => {
      setGuestVote(guestEstimates[(round - 1) % guestEstimates.length]);
      scene.current?.sip(1);
    }, 950);
  }

  function nextRound() {
    setRound(current => current + 1);
    setVote(null);
    setGuestVote(null);
    setRevealed(false);
  }

  function playerLabel(value: string | null) {
    if (revealed && value !== null) return value + (value === '?' ? ' · Unsure' : value === '1' ? ' point' : ' points');
    return value !== null ? 'Voted' : 'Thinking';
  }

  return (
    <main className="ppv">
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
            <input id="ppv-name" placeholder="Your name" maxLength={40} autoComplete="given-name"
              value={draftName} onChange={event => { setDraftName(event.target.value); setNameError(false); }}
              aria-invalid={nameError} aria-describedby={nameError ? 'ppv-name-error' : undefined} />
            <button className="ppv-action" type="submit">Join preview</button>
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
                    <button type="button" onClick={() => { setSceneStatus('loading'); setAttempt(value => value + 1); }}>Retry 3D</button>
                  </>}
                </div>
              )}
              {sceneStatus === 'ready' && <span className="ppv-orbit-hint">Drag to look around<span> · Arrow keys</span></span>}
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
            <button type="button" aria-pressed={mobilePanel === 'appearance'} onClick={() => setMobilePanel('appearance')}>Appearance</button>
            <button type="button" aria-pressed={mobilePanel === 'round'} onClick={() => setMobilePanel('round')}>Play a round</button>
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
              <button className="ppv-action" type="button" onClick={nextRound}>Next round <span aria-hidden="true">→</span></button>
            </> : <>
              <p className="ppv-round-description">{!name ? 'Enter your name above to vote.'
                : sceneStatus === 'unavailable' ? 'Choose a card to vote.' : 'Choose a card to vote and take a sip.'}</p>
              <div className="ppv-round-controls">
                <div className="ppv-deck" role="group" aria-label="Estimate cards">
                  {estimates.map(value => (
                    <button type="button" key={value} aria-label={'Vote ' + value} aria-pressed={vote === value}
                      disabled={!name || sceneStatus === 'loading'} onClick={() => castVote(value)}>{value}</button>
                  ))}
                </div>
                <button className="ppv-action" type="button" disabled={guestVote === null} onClick={() => setRevealed(true)}>Reveal votes</button>
              </div>
            </>}
          </section>
        </div>
      </div>
    </main>
  );
}
