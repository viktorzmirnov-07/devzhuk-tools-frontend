import { FormControlLabel, Paper, Slider, Switch } from '@mui/material';
import { pokerLightingPresets, type PokerLighting } from '../model/pokerLighting';

const marks = pokerLightingPresets.map(({ label }, value) => ({ label, value }));

// Indicate the closest stop on the dial. Automatic lighting still uses the exact local time.
const nearestPreset = () => {
  const now = new Date();
  const hour = now.getHours() + now.getMinutes() / 60;
  const distance = (index: number) => {
    const gap = Math.abs(pokerLightingPresets[index].hour - hour);
    return Math.min(gap, 24 - gap);
  };
  return marks.reduce((best, { value }) => distance(value) < distance(best) ? value : best, 0);
};

const PokerLightingPicker = ({ lighting, onChange }: {
  lighting: PokerLighting;
  onChange: (mode: PokerLighting) => void;
}) => {
  const local = lighting === 'local';
  const index = local ? nearestPreset() : pokerLightingPresets.findIndex(preset => preset.id === lighting);
  return <Paper className="poker-lighting-picker" elevation={0} role="dialog" id="poker-lighting-picker"
    aria-labelledby="poker-lighting-heading" aria-describedby="poker-lighting-hint">
    <div className="poker-lighting-heading">
      <div>
        <strong id="poker-lighting-heading">Room lighting</strong>
        <small id="poker-lighting-hint">Only your view</small>
      </div>
      <FormControlLabel labelPlacement="start" label="Local time" control={
        <Switch size="small" checked={local} slotProps={{ input: { role: 'switch' } }}
          onChange={event => onChange(event.target.checked ? 'local' : pokerLightingPresets[index].id)} />
      } />
    </div>
    <Slider aria-label="Time of day" min={0} max={marks.length - 1} step={1} value={index} marks={marks}
      track={false} slotProps={{ input: { autoFocus: true } }}
      getAriaValueText={value => (local ? 'Local time near ' : '') + marks[value].label}
      onChange={(_, value) => onChange(pokerLightingPresets[value].id)}
      onChangeCommitted={(_, value) => {
        // MUI skips onChange when tapping the stop that already matches the local clock.
        if (local && value === index) onChange(pokerLightingPresets[index].id);
      }} />
  </Paper>;
};

export default PokerLightingPicker;
