import { useId, useRef, useState } from 'react';
import { switchCharacterLook, wardrobeChoices, type AppearanceField, type PreviewAppearance } from './pokerPreviewAppearance';
import PokerWardrobePortrait from './PokerWardrobePortrait';
import './PokerAppearanceFields.css';

const sections = {
  Clothes: ['garment', 'outfit'],
  'Hair & face': ['hair', 'hairColor', 'skin', 'beard'],
  Accessories: ['hat', 'glasses'],
} as const;
const labels: Record<AppearanceField, string> = {
  model: 'Character', garment: 'Clothing', outfit: 'Fabric color', hair: 'Hairstyle',
  skin: 'Skin tone', hairColor: 'Hair color', beard: 'Facial hair', hat: 'Headwear', glasses: 'Glasses',
};
type Section = keyof typeof sections;

export default function PokerAppearanceFields({ appearance, onChange }: {
  appearance: PreviewAppearance;
  onChange: (value: PreviewAppearance) => void;
}) {
  const id = useId();
  const [section, setSection] = useState<Section>('Clothes');
  const looks = useRef<Partial<Record<PreviewAppearance['model'], PreviewAppearance>>>({});
  const { model } = appearance;

  function choices(field: AppearanceField) {
    const options = wardrobeChoices(field, model);
    const colors = field === 'skin' || field === 'outfit' || field === 'hairColor';
    const selected = options.find(option => option.id === appearance[field]);
    return <fieldset className={colors ? 'appearance-swatches' : 'appearance-choices'} key={field}>
      <legend>{labels[field]}{colors && <small> {selected?.label}</small>}</legend>
      <div>{options.map(option => <label key={option.id} title={option.label}>
        <input type="radio" name={id + field} value={option.id}
          aria-label={option.label} checked={appearance[field] === option.id}
          onChange={() => {
            if (field === 'model' && (option.id === 'regular' || option.id === 'guest')) {
              looks.current[model] = appearance;
              onChange(looks.current[option.id] ?? switchCharacterLook(appearance, option.id));
            } else onChange({ ...appearance, [field]: option.id });
          }} />
        {'color' in option
          ? <span className="appearance-swatch" style={{ backgroundColor: option.color }} aria-hidden="true" />
          : <span>{option.label}</span>}
      </label>)}</div>
      {field === 'hair' && appearance.hat !== 'none' &&
        <button type="button" className="wardrobe-remove-hat" onClick={() => onChange({ ...appearance, hat: 'none' })}>
          Remove headwear
        </button>}
    </fieldset>;
  }

  return <div className="poker-appearance-fields">
    <div className="wardrobe-layout">
      <div className="wardrobe-character">
        <PokerWardrobePortrait appearance={appearance} closeUp={section !== 'Clothes'} />
        {choices('model')}
      </div>
      <div className="wardrobe-options">
        <div className="wardrobe-sections" role="group" aria-label="Wardrobe categories">
          {(Object.keys(sections) as Section[]).map(name =>
            <button key={name} type="button" aria-pressed={section === name} onClick={() => setSection(name)}>{name}</button>)}
        </div>
        {sections[section].map(field => field === 'beard' && model === 'regular' ? null : choices(field))}
      </div>
    </div>
  </div>;
}
