import type { RoomState } from '../api/pokerApi';
import { numericEstimate } from './pokerDecks';

export interface DealerResults {
  estimateCard: string | null;
  statusLabel: string;
  totalVotes: number;
  groups: { card: string; label: string; count: number; voters: string[] }[];
  outlierCards: ReadonlySet<string>;
}

const resultLabel = (card: string) => {
  if (card === '?') return 'Not sure';
  if (card === '☕') return 'Coffee break';
  const points = numericEstimate(card);
  return points === null ? card : card + (points === 1 ? ' point' : ' points');
};

export const getDealerResults = (room: Pick<RoomState, 'revealed' | 'players' | 'deck'>): DealerResults | null => {
  if (!room.revealed) return null;

  const voters = new Map<string, string[]>();
  let numericSum = 0, numericCount = 0, totalVotes = 0;
  for (const { hasVoted, vote, name } of room.players) {
    if (!hasVoted || vote === null) continue;
    const names = voters.get(vote);
    if (names) names.push(name);
    else voters.set(vote, [name]);
    totalVotes++;
    const points = numericEstimate(vote);
    if (points !== null) {
      numericSum += points;
      numericCount++;
    }
  }

  // Preserve deck order for equivalent numeric cards and for named estimates such as XS, S, M.
  const deckOrder = new Map(room.deck.map((card, index) => [card, index]));
  const groups = Array.from(voters, ([card, names]) =>
    ({ card, label: resultLabel(card), count: names.length, voters: names }));
  const majority = groups.find(group => group.count > totalVotes / 2);
  const outlierCards = new Set(majority ? groups.filter(group => group !== majority).map(group => group.card) : []);
  groups.sort((a, b) => {
    const left = numericEstimate(a.card) ?? Infinity;
    const right = numericEstimate(b.card) ?? Infinity;
    if (left !== right) return left - right;
    return (deckOrder.get(a.card) ?? deckOrder.size) - (deckOrder.get(b.card) ?? deckOrder.size);
  });
  let estimateCard: string | null = null;
  if (groups.length === 1 && deckOrder.has(groups[0].card) && groups[0].card !== '?' && groups[0].card !== '☕') {
    estimateCard = groups[0].card;
  } else if (numericCount) {
    const mean = numericSum / numericCount;
    let nearest = -Infinity, distance = Infinity;
    for (const card of room.deck) {
      const value = numericEstimate(card);
      if (value === null) continue;
      const gap = Math.abs(mean - value);
      // Decimal custom decks can be a fraction of an ULP either side of a midpoint.
      const tolerance = Number.EPSILON * Math.max(Math.abs(mean), Math.abs(value));
      if (gap < distance - tolerance || (Math.abs(gap - distance) <= tolerance && value > nearest)) {
        nearest = value;
        distance = gap;
        estimateCard = card;
      }
    }
  }
  const statusLabel = estimateCard !== null ? 'Estimate: ' + resultLabel(estimateCard)
    : totalVotes ? 'No numeric estimate' : 'No votes cast';
  return { estimateCard, statusLabel, totalVotes, groups, outlierCards };
};
