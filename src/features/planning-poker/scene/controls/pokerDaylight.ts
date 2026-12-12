import { Color, MathUtils, Vector3 } from 'three';
import { pokerLightingPresets, type PokerLighting } from '../../model/pokerLighting';

/** A local studio clock. Fixed dawn and dusk avoid requesting the player's location. */
export const pokerDaylight = (hour: number) => {
  const angle = ((hour % 24) - 6) * Math.PI / 12;
  const solar = Math.sin(angle);
  return {
    daylight: MathUtils.smoothstep(solar, -.18, .54),
    dusk: 1 - MathUtils.smoothstep(Math.abs(solar), 0, .35),
    azimuth: Math.cos(angle),
  };
};

export type PokerDaylight = ReturnType<typeof pokerDaylight>;

// Let light warm up gradually before dusk without turning the noon sky orange.
export const lowSun = ({ daylight, azimuth }: PokerDaylight) =>
  daylight * MathUtils.smoothstep(Math.abs(azimuth), .28, .98);

// The sun seen in the sky and the light entering the window share one bearing.
export const windowDirection = ({ azimuth, daylight }: PokerDaylight) => {
  const elevation = Math.sqrt(Math.max(0, 1 - azimuth ** 2));
  return new Vector3(azimuth * .8, .14 + daylight * elevation * .83, -1).normalize();
};

export const skyTint = (night: number, day: number, twilight: number, sky: PokerDaylight) =>
  new Color(night).lerp(new Color(day), sky.daylight).lerp(new Color(twilight), sky.dusk);

// Read the wall clock on mount, focus and minute ticks, including with reduced motion.
export const followPokerDaylight = (apply: (sky: PokerDaylight) => void, mode: PokerLighting = 'local') => {
  const preset = pokerLightingPresets.find(item => item.id === mode);
  if (preset) {
    apply(pokerDaylight(preset.hour));
    return () => {};
  }
  let lastMinute = -1;
  const update = () => {
    if (document.hidden) return;
    const now = new Date();
    const minute = now.getHours() * 60 + now.getMinutes();
    if (minute === lastMinute) return;
    lastMinute = minute;
    apply(pokerDaylight(minute / 60));
  };
  update();
  const timer = window.setInterval(update, 60_000);
  document.addEventListener('visibilitychange', update);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener('visibilitychange', update);
  };
};
