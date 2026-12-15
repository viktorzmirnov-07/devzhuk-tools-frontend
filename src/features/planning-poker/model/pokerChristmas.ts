// The two Kyiv midnights for this one celebration. Shared by the room,
// wardrobe and lounge, independent of the player's lighting preset.
const start = Date.parse('2026-12-15T00:00:00+02:00');
const end = Date.parse('2027-01-15T00:00:00+02:00');

export const isPokerChristmas = (now = Date.now()) => now >= start && now < end;

// An idle room, including one using reduced motion, still changes at midnight.
export const subscribePokerChristmas = (notify: () => void) => {
  let active = isPokerChristmas();
  let timer: number | undefined;
  const sync = () => {
    window.clearTimeout(timer);
    const now = Date.now();
    if (active !== isPokerChristmas(now)) {
      active = isPokerChristmas(now);
      notify();
    }
    // A calendar month can exceed the maximum signed 32-bit browser timeout.
    if (now < end) timer = window.setTimeout(sync, Math.min(2_147_483_647, (active ? end : start) - now));
  };
  sync();
  document.addEventListener('visibilitychange', sync);
  return () => {
    window.clearTimeout(timer);
    document.removeEventListener('visibilitychange', sync);
  };
};
