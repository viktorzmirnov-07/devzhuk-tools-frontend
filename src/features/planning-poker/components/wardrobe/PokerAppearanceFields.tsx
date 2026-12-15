import { Alert, Button, FormControl, FormLabel, IconButton, List, ListItem, ListItemButton, ListItemText, Radio, RadioGroup } from '@mui/material';
import BookmarkOutlined from '@mui/icons-material/BookmarkOutlined';
import BookmarkBorder from '@mui/icons-material/BookmarkBorder';
import DeleteOutline from '@mui/icons-material/DeleteOutlined';
import Shuffle from '@mui/icons-material/Shuffle';
import { useEffect, useId, useRef, useState } from 'react';
import { subscribePokerChristmas } from '../../model/pokerChristmas';
import { previewAppearanceOptions, samePokerAppearance, switchCharacterLook, wardrobeChoices, withoutSantaHat,
  type AppearanceField, type PreviewAppearance } from '../../model/pokerPreviewAppearance';
import { loadSavedLooks, shuffleLook, updateSavedLook } from '../../model/pokerSavedLooks';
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
type Section = keyof typeof sections | 'Saved';

const savedLookInfo = (look: PreviewAppearance) => {
  const outfit = previewAppearanceOptions.outfit.find(option => option.id === look.outfit)!;
  const label = (field: AppearanceField) => field === 'hat' && look.santaHat ? 'Santa hat'
    : wardrobeChoices(field, look.model).find(option => option.id === look[field])?.label;
  const name = outfit.label + ' ' + label('garment')?.toLowerCase();
  const details = (['hair', 'hairColor', 'skin', 'hat', 'glasses', 'beard'] as const)
    .filter(field => look[field] !== 'none' || (field === 'hat' && look.santaHat)).map(label).join(' · ');
  return { name, details, swatch: outfit.color };
};

const PokerAppearanceFields = ({ appearance, onChange }: {
  appearance: PreviewAppearance;
  onChange: (value: PreviewAppearance) => void;
}) => {
  const id = useId();
  const [section, setSection] = useState<Section>('Clothes');
  const [saved, setSaved] = useState(loadSavedLooks);
  const [saveError, setSaveError] = useState(false);
  const looks = useRef<Partial<Record<PreviewAppearance['model'], PreviewAppearance>>>({});
  const { model } = appearance;
  const isSaved = saved.some(look => samePokerAppearance(appearance, look));

  useEffect(() => subscribePokerChristmas(() => {
    setSaved(loadSavedLooks());
    looks.current = {};
  }), []);

  const applyLook = (look: PreviewAppearance) => {
    if (model !== look.model) looks.current[model] = appearance;
    onChange(look);
  };

  const storeLook = (look: PreviewAppearance, save: boolean) => {
    const next = updateSavedLook(look, save);
    if (next) setSaved(next);
    setSaveError(!next);
  };

  const choices = (field: AppearanceField) => {
    const festive = field === 'hat' && appearance.santaHat;
    const options = wardrobeChoices(field, model);
    const colors = field === 'skin' || field === 'outfit' || field === 'hairColor';
    const selected = options.find(option => option.id === appearance[field]);
    return <FormControl component="fieldset" key={field}>
      <FormLabel component="legend" id={id + field}>{labels[field]}{colors && <small> {selected?.label}</small>}</FormLabel>
      <RadioGroup row name={id + field} aria-labelledby={id + field} value={festive ? 'santa' : appearance[field]}
        className={colors ? 'appearance-swatches' : 'appearance-choices'} onChange={(_, value) => {
          if (field === 'model' && (value === 'regular' || value === 'guest')) {
            applyLook(looks.current[value] ?? switchCharacterLook(appearance, value));
          } else if (field === 'hat') {
            if (value !== 'santa') onChange({ ...withoutSantaHat(appearance), hat: value as PreviewAppearance['hat'] });
          } else onChange({ ...appearance, [field]: value });
        }}>
        {festive && <Radio value="santa" title="Santa hat" icon={<span>Santa hat</span>} checkedIcon={<span>Santa hat</span>}
          slotProps={{ input: { 'aria-label': 'Santa hat' } }} />}
        {options.map(option => {
          const icon = 'color' in option
            ? <span className="appearance-swatch" style={{ backgroundColor: option.color }} />
            : <span>{option.label}</span>;
          return <Radio key={option.id} value={option.id} title={option.label} icon={icon} checkedIcon={icon}
            slotProps={{ input: { 'aria-label': option.label } }} />;
        })}
      </RadioGroup>
      {field === 'hair' && (appearance.santaHat || appearance.hat !== 'none') &&
        <Button type="button" className="wardrobe-remove-hat" onClick={() => onChange({ ...withoutSantaHat(appearance), hat: 'none' })}>
          Remove headwear
        </Button>}
    </FormControl>;
  };

  return <div className="poker-appearance-fields">
    <div className="wardrobe-layout">
      <div className="wardrobe-character">
        <PokerWardrobePortrait appearance={appearance} closeUp={section === 'Hair & face' || section === 'Accessories'} />
        {choices('model')}
        <div className="wardrobe-actions">
          <Button type="button" variant="outlined" onClick={() => applyLook(shuffleLook(appearance))}
            startIcon={<Shuffle />}>Shuffle</Button>
          <Button type="button" variant="outlined" disabled={isSaved} onClick={() => storeLook(appearance, true)}
            startIcon={isSaved ? <BookmarkOutlined /> : <BookmarkBorder />}>{isSaved ? 'Saved' : 'Save look'}</Button>
        </div>
        {saveError && <Alert severity="warning">Couldn’t update saved looks on this device.</Alert>}
      </div>
      <div className="wardrobe-options">
        <div className="wardrobe-sections" role="group" aria-label="Wardrobe categories">
          {(Object.keys(sections) as Section[]).map(name =>
            <Button key={name} type="button" aria-pressed={section === name} onClick={() => setSection(name)}>{name}</Button>)}
          <Button type="button" aria-label="Saved looks" title="Saved looks" aria-pressed={section === 'Saved'}
            onClick={() => { setSaved(loadSavedLooks()); setSection('Saved'); }}>
            <BookmarkOutlined fontSize="small" /><span>{saved.length}</span>
          </Button>
        </div>
        {section === 'Saved' ? <div>
          <p className="wardrobe-info">{saved.length ? 'Saved on this device' : 'Use Save look to keep a favorite on this device.'}</p>
          <List dense disablePadding aria-label="Looks on this device">
            {saved.map(look => {
              const { name, details, swatch } = savedLookInfo(look);
              return <ListItem key={JSON.stringify(look)} disablePadding secondaryAction={
                <IconButton title="Remove saved look" aria-label={'Remove ' + name} aria-description={details}
                  onClick={() => storeLook(look, false)}>
                  <DeleteOutline fontSize="small" />
                </IconButton>
              }>
                <ListItemButton selected={samePokerAppearance(appearance, look)} onClick={() => applyLook(look)}
                  aria-label={'Wear ' + name} aria-description={details} aria-pressed={samePokerAppearance(appearance, look)}>
                  <span className="appearance-swatch" style={{ backgroundColor: swatch }} />
                  <ListItemText primary={name} secondary={details} />
                </ListItemButton>
              </ListItem>;
            })}
          </List>
        </div> : sections[section].map(field => field === 'beard' && model === 'regular' ? null : choices(field))}
      </div>
    </div>
  </div>;
};

export default PokerAppearanceFields;
