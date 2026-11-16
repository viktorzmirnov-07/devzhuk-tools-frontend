import { useState, type FormEvent } from 'react';
import { decks } from './pokerDecks';
import type { GameSettings } from './pokerApi';

export default function CreateGame({ pending, error, onCreate, onCancel }: {
  pending: boolean;
  error: string;
  onCreate: (settings: GameSettings) => void;
  onCancel: () => void;
}) {
  const [gameName, setGameName] = useState('');
  const [deck, setDeck] = useState<string>(decks[0].id);
  const [customDeck, setCustomDeck] = useState('');
  const [autoReveal, setAutoReveal] = useState(false);
  const [validation, setValidation] = useState('');

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = gameName.trim();
    if (!title) {
      setValidation('Enter a game name.');
      return;
    }

    const customCards = deck === 'custom' ? customDeck.split(',').map(card => card.trim()) : undefined;
    if (customCards && (customCards.length < 2 || customCards.length > 24 ||
        customCards.some(card => !card || card.length > 12) || new Set(customCards).size !== customCards.length)) {
      setValidation('Enter 2 to 24 distinct cards of up to 12 characters each.');
      return;
    }

    setValidation('');
    onCreate({ gameName: title, deck, customCards, autoReveal });
  }

  return (
    <main className="welcome">
      <h1>Create a game</h1>
      <form className="name-form game-form" onSubmit={submit} onChange={() => setValidation('')}>
        <label htmlFor="game-name">Game name</label>
        <input id="game-name" value={gameName} required autoFocus maxLength={80}
          onChange={event => setGameName(event.target.value)} />
        <label htmlFor="game-deck">Deck</label>
        <select id="game-deck" value={deck} onChange={event => setDeck(event.target.value)}>
          {decks.map(option => (
            <option key={option.id} value={option.id}>{option.name} ({option.cards.join(', ')})</option>
          ))}
          <option value="custom">Create custom deck…</option>
        </select>
        {deck === 'custom' && (
          <div>
            <label htmlFor="custom-deck">Custom cards</label>
            <input id="custom-deck" value={customDeck} maxLength={400} required
              aria-describedby="custom-deck-hint" onChange={event => setCustomDeck(event.target.value)} />
            <p id="custom-deck-hint" className="field-hint">Separate cards with commas. For example, 0, 0.5, 1, 2, ?</p>
          </div>
        )}
        <details>
          <summary>Advanced settings</summary>
          <label className="check-option">
            <input type="checkbox" checked={autoReveal} onChange={event => setAutoReveal(event.target.checked)} />
            Reveal cards automatically when everyone votes
          </label>
        </details>
        {(validation || error) && <p className="error" role="alert">{validation || error}</p>}
        <button className="primary" disabled={pending}>Create game</button>
        <button className="text-button" type="button" disabled={pending} onClick={onCancel}>Back to rooms</button>
      </form>
    </main>
  );
}
