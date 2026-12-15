import { isPokerChristmas } from './pokerChristmas';

export const previewAppearanceOptions = {
  model: [{ id: 'regular', label: 'Woman' }, { id: 'guest', label: 'Man' }],
  garment: [
    { id: 'tee', label: 'Crewneck tee', model: 'regular' }, { id: 'blouse', label: 'Blouse', model: 'regular' },
    { id: 'cardigan', label: 'Cardigan', model: 'regular' }, { id: 'blazer', label: 'Blazer', model: 'regular' },
    { id: 'turtleneck', label: 'Turtleneck', model: 'regular' },
    { id: 'hoodie', label: 'Hoodie', model: 'guest' }, { id: 'polo', label: 'Polo', model: 'guest' },
    { id: 'overshirt', label: 'Overshirt', model: 'guest' }, { id: 'bomber', label: 'Bomber jacket', model: 'guest' },
    { id: 'henley', label: 'Henley', model: 'guest' },
  ],
  hair: [
    { id: 'waves', label: 'Waves', model: 'regular' }, { id: 'bob', label: 'Bob', model: 'regular' },
    { id: 'bun', label: 'Bun', model: 'regular' }, { id: 'pixie', label: 'Pixie', model: 'regular' },
    { id: 'ponytail', label: 'Ponytail', model: 'regular' },
    { id: 'crop', label: 'Crop', model: 'guest' }, { id: 'side-part', label: 'Side part', model: 'guest' },
    { id: 'curls', label: 'Curls', model: 'guest' }, { id: 'quiff', label: 'Quiff', model: 'guest' },
    { id: 'fade', label: 'Fade', model: 'guest' },
  ],
  hairColor: [
    { id: 'espresso', label: 'Dark brown', color: '#44312b' }, { id: 'chestnut', label: 'Chestnut', color: '#804e38' },
    { id: 'honey-blond', label: 'Honey blond', color: '#bc945a' }, { id: 'copper', label: 'Copper', color: '#a75936' },
    { id: 'silver', label: 'Silver', color: '#aaa7a0' }, { id: 'black', label: 'Black', color: '#302c2e' },
    { id: 'platinum', label: 'Platinum', color: '#e6d9bb' }, { id: 'auburn', label: 'Auburn', color: '#80362b' },
    { id: 'lilac', label: 'Lilac', color: '#a38abb' }, { id: 'petrol', label: 'Petrol blue', color: '#275969' },
  ],
  hat: [
    { id: 'none', label: 'None' }, { id: 'beanie', label: 'Beanie' },
    { id: 'cap', label: 'Cap' }, { id: 'bucket', label: 'Bucket hat' },
    { id: 'beret', label: 'Beret' }, { id: 'fedora', label: 'Fedora' },
    { id: 'headphones', label: 'Studio headphones' }, { id: 'visor', label: 'Visor' }, { id: 'flat-cap', label: 'Flat cap' },
    { id: 'pom-beanie', label: 'Pom beanie' },
  ],
  glasses: [
    { id: 'none', label: 'None' }, { id: 'round', label: 'Round' }, { id: 'square', label: 'Square' },
    { id: 'aviator', label: 'Aviators' }, { id: 'cat-eye', label: 'Cat-eye' },
    { id: 'browline', label: 'Browline' }, { id: 'sunglasses', label: 'Sunglasses' },
    { id: 'hexagonal', label: 'Hexagonal' },
  ],
  beard: [
    { id: 'none', label: 'None' }, { id: 'moustache', label: 'Moustache' }, { id: 'full', label: 'Full beard' },
    { id: 'goatee', label: 'Goatee' }, { id: 'handlebar', label: 'Handlebar' },
    { id: 'stubble', label: 'Stubble' }, { id: 'short-boxed', label: 'Short boxed beard' },
    { id: 'chinstrap', label: 'Chinstrap' },
  ],
  skin: [
    { id: 'porcelain', label: 'Porcelain', color: '#f3c6ab' }, { id: 'honey', label: 'Honey', color: '#d79b72' },
    { id: 'umber', label: 'Umber', color: '#975e40' }, { id: 'espresso', label: 'Espresso', color: '#5a362b' },
    { id: 'olive', label: 'Olive', color: '#bd906d' }, { id: 'bronze', label: 'Bronze', color: '#ae7653' },
    { id: 'sand', label: 'Sand', color: '#e3b18a' }, { id: 'mahogany', label: 'Mahogany', color: '#754431' },
  ],
  outfit: [
    { id: 'teal', label: 'Teal', color: '#37776a' }, { id: 'denim', label: 'Denim', color: '#466d91' },
    { id: 'plum', label: 'Plum', color: '#885975' }, { id: 'ochre', label: 'Ochre', color: '#bb8541' },
    { id: 'brick', label: 'Brick red', color: '#af5148' }, { id: 'sage', label: 'Sage', color: '#84a28a' },
    { id: 'midnight', label: 'Midnight', color: '#344459' },
    { id: 'ivory', label: 'Ivory', color: '#e8decc' }, { id: 'burgundy', label: 'Burgundy', color: '#803b47' },
    { id: 'slate', label: 'Slate', color: '#697882' },
    { id: 'cobalt', label: 'Cobalt', color: '#3657ab' }, { id: 'spruce', label: 'Spruce', color: '#205244' },
    { id: 'coral', label: 'Coral', color: '#d97461' }, { id: 'lavender', label: 'Lavender', color: '#ad9dcc' },
    { id: 'ice', label: 'Ice blue', color: '#97c5d5' }, { id: 'graphite', label: 'Graphite', color: '#39383d' },
  ],
} as const;

export type PreviewAppearance = {
  [K in keyof typeof previewAppearanceOptions]: (typeof previewAppearanceOptions)[K][number]['id'];
} & { santaHat?: boolean };

export const defaultPreviewAppearance: PreviewAppearance = {
  model: 'regular', garment: 'tee', hair: 'waves', hairColor: 'espresso', hat: 'beanie', glasses: 'round', beard: 'none', skin: 'honey', outfit: 'teal',
};

export const guestPreviewAppearance: PreviewAppearance = {
  model: 'guest', garment: 'hoodie', hair: 'crop', hairColor: 'espresso', hat: 'none', glasses: 'square', beard: 'full', skin: 'umber', outfit: 'ochre',
};

const appearanceKey = 'planning-poker.preview-appearance';

type Model = PreviewAppearance['model'];
export type AppearanceField = keyof typeof previewAppearanceOptions;
const appearanceFields = Object.keys(previewAppearanceOptions) as AppearanceField[];

export const samePokerAppearance = (a: PreviewAppearance | undefined, b: PreviewAppearance | undefined) => {
  return a === b || (a !== undefined && b !== undefined && !!a.santaHat === !!b.santaHat
    && appearanceFields.every(field => a[field] === b[field]));
};

export const equipSantaHat = (look: PreviewAppearance): PreviewAppearance =>
  look.santaHat || !isPokerChristmas() ? look : { ...look, santaHat: true };

export const withoutSantaHat = (look: PreviewAppearance): PreviewAppearance => {
  if (!look.santaHat) return look;
  const { santaHat: _, ...regular } = look;
  return regular;
};

export const wardrobeChoices = (field: AppearanceField, model: Model) => {
  if (field === 'beard' && model === 'regular') return [previewAppearanceOptions.beard[0]];
  return previewAppearanceOptions[field].filter(option => !('model' in option) || option.model === model);
};

export const normalizePokerAppearance = (value: unknown): PreviewAppearance => {
  const saved = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const model = saved.model === 'guest' ? 'guest' : 'regular';
  const defaults = model === 'guest' ? guestPreviewAppearance : defaultPreviewAppearance;
  const look: PreviewAppearance = { ...defaultPreviewAppearance, model, garment: defaults.garment, hair: defaults.hair };
  for (const field of appearanceFields) {
    const choice = wardrobeChoices(field, model).find(option => option.id === saved[field]);
    if (choice) Object.assign(look, { [field]: choice.id });
  }
  return saved.santaHat === true ? equipSantaHat(look) : look;
};

const readLook = (key: string): PreviewAppearance | null => {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) || 'null');
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? normalizePokerAppearance(saved) : null;
  } catch { return null; }
};

export const loadPokerAppearance = () => { return readLook(appearanceKey) ?? { ...defaultPreviewAppearance }; };

export const switchCharacterLook = (current: PreviewAppearance, model: Model) => {
  const saved = readLook(appearanceKey + '.' + model) ?? readLook(appearanceKey);
  if (saved?.model === model) return saved;
  // Carry shared colors and accessories into the first fitting of the other character.
  return normalizePokerAppearance({ ...current, model, hair: undefined, garment: undefined, beard: 'none' });
};

export const savePokerAppearance = (appearance: PreviewAppearance, previous?: PreviewAppearance) => {
  try {
    if (previous && previous.model !== appearance.model) {
      localStorage.setItem(appearanceKey + '.' + previous.model, JSON.stringify(previous));
    }
    localStorage.setItem(appearanceKey + '.' + appearance.model, JSON.stringify(appearance));
    localStorage.setItem(appearanceKey, JSON.stringify(appearance));
    return true;
  } catch {
    return false;
  }
};
