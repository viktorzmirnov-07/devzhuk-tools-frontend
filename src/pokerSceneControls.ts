import type { RoomState } from './pokerApi';
import { numericEstimate } from './pokerDecks';
import { getDealerResults } from './pokerRoundResults';
import './pokerVoteStrip.css';

export type WorldCommand = 'vote' | 'reveal' | 'next' | 'toss' | 'room' | 'story' | 'players' | 'backstage' | 'lights' | 'window-cleaner';
const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

export function estimateLabel(card: string) {
  if (card === '?') return 'Not sure';
  if (card === '☕') return 'Coffee break';
  const value = numericEstimate(card);
  return value === null ? card : number.format(value) + (value === 1 ? ' point' : ' points');
}

export function createPokerConsole(viewport: HTMLElement, onCommand: (action: WorldCommand, value?: string) => void) {
  const strip = document.createElement('div');
  strip.className = 'poker-vote-strip';
  strip.setAttribute('role', 'group');
  strip.setAttribute('aria-label', '3D table controls');
  const deck = document.createElement('div');
  deck.className = 'poker-strip-deck';
  deck.setAttribute('role', 'group');
  deck.setAttribute('aria-label', 'Choose your estimate');
  const ownVote = document.createElement('span');
  ownVote.className = 'poker-strip-vote';
  const ownVoteLabel = document.createTextNode('Your vote ');
  const votedCard = document.createElement('strong');
  ownVote.append(ownVoteLabel, votedCard);
  const actions = document.createElement('div');
  actions.className = 'poker-strip-actions';
  const announcement = document.createElement('span');
  announcement.className = 'poker-strip-announcement';
  announcement.setAttribute('role', 'status');

  function button(label: string, accessibleName: string, click: () => void) {
    const item = document.createElement('button');
    item.type = 'button';
    item.textContent = label;
    item.title = accessibleName;
    item.setAttribute('aria-label', accessibleName);
    item.addEventListener('click', click);
    return item;
  }

  let current: RoomState | null = null;
  let pending = false;
  let cards: string[] = [];
  let lastToss = -Infinity;
  let cooldown: ReturnType<typeof setTimeout> | undefined;

  const round = button('Reveal', 'Reveal cards', () => onCommand(current?.revealed ? 'next' : 'reveal'));
  round.className = 'poker-strip-round';
  const toss = button('Toss chip', 'Toss chip', () => {
    if (pending || performance.now() - lastToss < 750) return;
    lastToss = performance.now();
    toss.disabled = true;
    onCommand('toss');
    cooldown = setTimeout(() => { toss.disabled = pending; }, 750);
  });
  toss.className = 'poker-strip-toss';
  actions.append(round, toss);
  strip.append(deck, ownVote, actions, announcement);
  viewport.append(strip);

  // A mouse wheel can browse a long deck. At either end, page scrolling resumes.
  deck.addEventListener('wheel', event => {
    if (event.ctrlKey || event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
    const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? deck.clientWidth : 1;
    const previous = deck.scrollLeft;
    deck.scrollLeft += event.deltaY * scale;
    if (deck.scrollLeft !== previous) event.preventDefault();
  }, { passive: false });

  // Keyboard focus scrolls each card into view without moving the page or room camera.
  deck.addEventListener('keydown', event => {
    if (!(event.target instanceof HTMLButtonElement)) return;
    const buttons = Array.from(deck.querySelectorAll('button'));
    const index = buttons.indexOf(event.target);
    const keys: Record<string, number> = {
      Home: 0, End: buttons.length - 1, ArrowLeft: Math.max(0, index - 1), ArrowRight: Math.min(buttons.length - 1, index + 1),
    };
    if (!Object.hasOwn(keys, event.key)) return;
    event.preventDefault();
    const next = buttons[keys[event.key]];
    next.focus({ preventScroll: true });
    const left = next.offsetLeft - deck.scrollLeft;
    if (left < 0) deck.scrollLeft += left;
    else if (left + next.offsetWidth > deck.clientWidth) deck.scrollLeft += left + next.offsetWidth - deck.clientWidth;
  });

  return {
    bottomInset() { return viewport.clientHeight - strip.offsetTop; },
    coversPoint(x: number, y: number) {
      const rect = strip.getBoundingClientRect();
      return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
    },
    announceDeparture(names: string[]) { announcement.textContent = names.join(', ') + ' left the room.'; },
    update(room: RoomState, isPending: boolean, result = getDealerResults(room)) {
      deck.hidden = room.revealed;
      if (current?.round !== room.round) deck.scrollLeft = 0;
      current = room;
      pending = isPending;
      if (room.deck.length !== cards.length || room.deck.some((value, i) => value !== cards[i])) {
        cards = room.deck.slice();
        deck.replaceChildren(...cards.map(value => button(value, estimateLabel(value), () => {
          if (!pending && !current?.revealed) onCommand('vote', value);
        })));
      }
      for (let i = 0; i < cards.length; i++) {
        const card = deck.children[i];
        card.setAttribute('aria-pressed', String(cards[i] === room.yourVote));
        // Keep keyboard focus on the chosen card while its vote is being saved.
        card.setAttribute('aria-disabled', String(pending || room.revealed));
      }
      ownVote.hidden = !room.revealed;
      const ownOutlier = room.yourVote !== null && result?.outlierCards.has(room.yourVote) === true;
      ownVote.classList.toggle('outlier', ownOutlier);
      ownVoteLabel.data = ownOutlier ? 'Your outlier vote ' : 'Your vote ';
      votedCard.textContent = room.yourVote ?? '—';
      const votes = room.players.filter(player => player.hasVoted).length;
      round.hidden = room.playerId !== room.hostId;
      round.disabled = pending || (!room.revealed && votes === 0);
      round.textContent = room.revealed ? 'Next round' : 'Reveal';
      round.title = room.revealed ? 'Start next round' : 'Reveal cards';
      round.setAttribute('aria-label', round.title);
      toss.disabled = pending || performance.now() - lastToss < 750;
      const chipCount = room.chipTossCount ?? 0;
      viewport.dataset.chipCount = String(chipCount);
      const message = `Round ${room.round}. ${room.story || 'No story added'}. ${votes} of ${room.players.length} voted. `
        + (result ? result.statusLabel + '. ' : '') + `${chipCount} ${chipCount === 1 ? 'chip' : 'chips'} on the table.`;
      if (announcement.textContent !== message) announcement.textContent = message;
    },
    dispose() { clearTimeout(cooldown); strip.remove(); },
  };
}
