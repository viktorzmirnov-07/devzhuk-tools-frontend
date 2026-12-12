export type PokerQuality = 'auto' | 'performance' | 'balanced' | 'high';

const storageKey = 'planning-poker.graphics';

export const loadPokerQuality = (): PokerQuality => {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved === 'performance' || saved === 'balanced' || saved === 'high') return saved;
  } catch { /* Storage may be disabled in a private tab. */ }
  return 'auto';
};

export const savePokerQuality = (value: PokerQuality) => {
  try { localStorage.setItem(storageKey, value); }
  catch { /* The current room still uses the selected quality. */ }
};
