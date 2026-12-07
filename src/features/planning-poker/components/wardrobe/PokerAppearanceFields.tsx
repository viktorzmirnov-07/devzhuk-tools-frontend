import { Button, FormControl, FormLabel, Radio, RadioGroup } from '@mui/material';
import { useId, useRef, useState } from 'react';
import { switchCharacterLook, wardrobeChoices, type AppearanceField, type PreviewAppearance } from '../../model/pokerPreviewAppearance';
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

const PokerAppearanceFields = ({ appearance, onChange }: {
  appearance: PreviewAppearance;
  onChange: (value: PreviewAppearance) => void;
}) => {
  const id = useId();
  const [section, setSection] = useState<Section>('Clothes');
  const looks = useRef<Partial<Record<PreviewAppearance['model'], PreviewAppearance>>>({});
  const { model } = appearance;

  const choices = (field: AppearanceField) => {
    const options = wardrobeChoices(field, model);
    const colors = field === 'skin' || field === 'outfit' || field === 'hairColor';
    const selected = options.find(option => option.id === appearance[field]);
    return <FormControl component="fieldset" key={field}>
      <FormLabel component="legend" id={id + field}>{labels[field]}{colors && <small> {selected?.label}</small>}</FormLabel>
      <RadioGroup row name={id + field} aria-labelledby={id + field} value={appearance[field]}
        className={colors ? 'appearance-swatches' : 'appearance-choices'} onChange={(_, value) => {
          if (field === 'model' && (value === 'regular' || value === 'guest')) {
            looks.current[model] = appearance;
            onChange(looks.current[value] ?? switchCharacterLook(appearance, value));
          } else onChange({ ...appearance, [field]: value });
        }}>
        {options.map(option => {
          const icon = 'color' in option
            ? <span className="appearance-swatch" style={{ backgroundColor: option.color }} />
            : <span>{option.label}</span>;
          return <Radio key={option.id} value={option.id} title={option.label} icon={icon} checkedIcon={icon}
            slotProps={{ input: { 'aria-label': option.label } }} />;
        })}
      </RadioGroup>
      {field === 'hair' && appearance.hat !== 'none' &&
        <Button type="button" className="wardrobe-remove-hat" onClick={() => onChange({ ...appearance, hat: 'none' })}>
          Remove headwear
        </Button>}
    </FormControl>;
  };

  return <div className="poker-appearance-fields">
    <div className="wardrobe-layout">
      <div className="wardrobe-character">
        <PokerWardrobePortrait appearance={appearance} closeUp={section !== 'Clothes'} />
        {choices('model')}
      </div>
      <div className="wardrobe-options">
        <div className="wardrobe-sections" role="group" aria-label="Wardrobe categories">
          {(Object.keys(sections) as Section[]).map(name =>
            <Button key={name} type="button" aria-pressed={section === name} onClick={() => setSection(name)}>{name}</Button>)}
        </div>
        {sections[section].map(field => field === 'beard' && model === 'regular' ? null : choices(field))}
      </div>
    </div>
  </div>;
};

export default PokerAppearanceFields;
