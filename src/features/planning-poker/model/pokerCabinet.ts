export type ClubView = 'note' | 'fridge';
export type Pillow = 'left' | 'right';
export const invitationCode = '1337';

// Each browser assembles its own sequence. Only the resulting wall position is shared.
export const pillowSequence = () => {
  let recent = '';
  return (side: Pillow) => {
    recent = (recent + side[0]).slice(-4);
    if (recent !== 'lrll') return false;
    recent = '';
    return true;
  };
};

// Keep unlocks earned in earlier versions. An unread invitation never grants access.
const storageKey = 'planning-poker.keepsake.v1';

export const loadFridgeAccess = (): boolean => {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
    return saved?.unlocked === true && (saved.code === undefined ||
      (typeof saved.code === 'string' && /^\d{4}$/.test(saved.code)));
  } catch { return false; }
};

export const saveFridgeAccess = () => {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ unlocked: true }));
  } catch { /* The current visit still has access without browser storage. */ }
};
