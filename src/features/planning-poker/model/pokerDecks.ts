export const decks = [
  { id: 'fibonacci', name: 'Fibonacci', cards: ['0', '1', '2', '3', '5', '8', '13', '21', '34', '55', '89', '?', '☕'] },
  { id: 'modified-fibonacci', name: 'Modified Fibonacci', cards: ['0', '½', '1', '2', '3', '5', '8', '13', '20', '40', '100', '?', '☕'] },
  { id: 't-shirts', name: 'T-shirts', cards: ['XS', 'S', 'M', 'L', 'XL', '?', '☕'] },
  { id: 'powers-of-2', name: 'Powers of 2', cards: ['0', '1', '2', '4', '8', '16', '32', '64', '?', '☕'] },
] as const;

export const numericEstimate = (card: string) => {
  if (card === '½') return 0.5;
  return /^\d+(?:\.\d+)?$/.test(card) ? Number(card) : null;
};

const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
export const estimateLabel = (card: string) => {
  if (card === '?') return 'Not sure';
  if (card === '☕') return 'Coffee break';
  const value = numericEstimate(card);
  return value === null ? card : number.format(value) + (value === 1 ? ' point' : ' points');
};
