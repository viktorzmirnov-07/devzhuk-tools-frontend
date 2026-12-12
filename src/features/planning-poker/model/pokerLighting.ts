// These hours only sample the studio sky. Room events always use the real clock.
export const pokerLightingPresets = [
  { id: 'morning', label: 'Morning', hour: 7.25 },
  { id: 'noon', label: 'Noon', hour: 12 },
  { id: 'afternoon', label: 'Afternoon', hour: 15.75 },
  { id: 'sunset', label: 'Sunset', hour: 17.85 },
  { id: 'night', label: 'Night', hour: 23 },
] as const;

export type PokerLighting = 'local' | (typeof pokerLightingPresets)[number]['id'];
const key = 'planning-poker.lighting';

// Keep a choice through reloads and 2D/3D switches in this tab.
export const loadPokerLighting = (): PokerLighting => {
  try {
    const saved = sessionStorage.getItem(key);
    return pokerLightingPresets.find(preset => preset.id === saved)?.id ?? 'local';
  } catch { return 'local'; }
};

export const savePokerLighting = (mode: PokerLighting) => {
  try {
    if (mode === 'local') sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, mode);
  } catch { /* The active scene still honors the selection. */ }
};
