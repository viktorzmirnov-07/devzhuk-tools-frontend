import { normalizePokerAppearance, samePokerAppearance, wardrobeChoices, type AppearanceField, type PreviewAppearance } from './pokerPreviewAppearance';

const savedLooksKey = 'planning-poker.saved-looks';

export const loadSavedLooks = (): PreviewAppearance[] => {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(savedLooksKey) ?? '[]');
    if (!Array.isArray(stored)) return [];
    const looks = stored.filter(look => look?.model === 'regular' || look?.model === 'guest').map(normalizePokerAppearance);
    // Festive and ordinary versions of the same outfit coincide after the event.
    return [...new Map(looks.map(look => [JSON.stringify(look), look])).values()];
  } catch { return []; }
};

export const updateSavedLook = (look: PreviewAppearance, save: boolean) => {
  const looks = loadSavedLooks().filter(other => !samePokerAppearance(other, look));
  if (save) looks.unshift(look);
  try {
    localStorage.setItem(savedLooksKey, JSON.stringify(looks));
    return looks;
  } catch { return null; }
};

// Keep the character and skin tone. Vary the styling without covering every hairstyle with a hat.
export const shuffleLook = (look: PreviewAppearance): PreviewAppearance => {
  const pick = (field: AppearanceField) => {
    const options = wardrobeChoices(field, look.model).filter(option => option.id !== look[field]);
    return options[Math.floor(Math.random() * options.length)]?.id ?? look[field];
  };
  return normalizePokerAppearance({
    ...look, santaHat: false, hair: pick('hair'), hairColor: pick('hairColor'), outfit: pick('outfit'), garment: pick('garment'),
    hat: Math.random() < .4 ? pick('hat') : 'none', glasses: Math.random() < .5 ? pick('glasses') : 'none',
    beard: Math.random() < .5 ? pick('beard') : 'none',
  });
};
