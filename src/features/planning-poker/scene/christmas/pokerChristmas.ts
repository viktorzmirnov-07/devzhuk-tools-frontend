import { isPokerChristmas, subscribePokerChristmas } from '../../model/pokerChristmas';

export type ChristmasClock = { value: number };

// Use the scene's existing render cadence for snow and bulbs.
export const followPokerChristmas = (decorate: (clock: ChristmasClock) => () => void, invalidate: () => void) => {
  const clock = { value: 0 };
  let takeDown: (() => void) | undefined;
  const sync = () => {
    const active = isPokerChristmas();
    if (active !== Boolean(takeDown)) {
      takeDown?.();
      takeDown = active ? decorate(clock) : undefined;
      invalidate();
    }
  };
  const unsubscribe = subscribePokerChristmas(sync);
  sync();
  return {
    isActive: () => !!takeDown,
    update(time: number, reducedMotion: boolean) {
      clock.value = reducedMotion ? 0 : time / 1000;
    },
    dispose() {
      unsubscribe();
      takeDown?.();
      takeDown = undefined;
    },
  };
};
