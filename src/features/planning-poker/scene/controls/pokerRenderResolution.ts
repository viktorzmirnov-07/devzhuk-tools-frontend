import type { PokerQuality } from '../../model/pokerQuality';

// Limit the actual framebuffer, not the CSS size of the room or the HUD.
export const pokerGraphics = (quality: PokerQuality, mobile: boolean) => {
  switch (quality) {
    case 'high': return { pixels: 8_294_400, dpr: 3, shadowSize: 2048, shadowInterval: 90, idleFps: 20 };
    case 'balanced': return { pixels: 2_304_000, dpr: 1.5, shadowSize: 1024, shadowInterval: 150, idleFps: 15 };
    case 'performance': return { pixels: 1_440_000, dpr: 1, shadowSize: 512, shadowInterval: 250, idleFps: 10 };
    default: return {
      pixels: mobile ? 1_843_200 : 4_194_304, dpr: mobile ? 2 : 2.25,
      shadowSize: mobile ? 1024 : 2048, shadowInterval: mobile ? 160 : 100, idleFps: mobile ? 12 : 16,
    };
  }
};

/** Adapt to sustained pressure, accounting for the deliberate pause between idle draws. */
export const createPokerRenderResolution = (pixelBudget: number, maxDimension: number,
  setBuffer: (width: number, height: number, pixelRatio: number) => void,
  adaptive = true) => {
  let width = 0, height = 0, fullRatio = 1, drawnRatio = 0;
  let previousActiveFrame = -Infinity, lastMotion = -Infinity, slowFrames = 0;
  let restRatio = 1, lateIdleFrames = 0, stableIdleSince = 0;

  const lowerRatio = (ratio: number) => {
    // A 1x laptop can also be GPU-bound. Keep a readable floor for small screens.
    const floor = Math.min(fullRatio, Math.max(.72 * Math.min(1, fullRatio), 360 / Math.min(width, height)));
    return Math.max(floor, ratio * .76);
  };

  const apply = (ratio: number) => {
    if (ratio === drawnRatio) return;
    drawnRatio = ratio;
    setBuffer(width, height, ratio);
  };

  return {
    resize(w: number, h: number, dpr: number) {
      const ratio = Math.min(dpr, 3, Math.sqrt(pixelBudget / (w * h)), maxDimension / Math.max(w, h));
      if (w === width && h === height && ratio === fullRatio) return false;
      width = w; height = h; restRatio = fullRatio = ratio; drawnRatio = 0;
      previousActiveFrame = lastMotion = -Infinity;
      slowFrames = lateIdleFrames = stableIdleSince = 0;
      apply(fullRatio);
      return true;
    },
    frame(now: number, active: boolean, idleOverrunMs?: number) {
      if (!width || !adaptive) return;
      if (active) {
        lateIdleFrames = stableIdleSince = 0;
        const interval = now - previousActiveFrame;
        previousActiveFrame = lastMotion = now;
        slowFrames = interval > 35 && interval < 300 ? slowFrames + 1 : 0;
        if (slowFrames >= 5) {
          apply(lowerRatio(drawnRatio));
          slowFrames = 0;
        }
        return;
      }
      previousActiveFrame = -Infinity;
      slowFrames = 0;
      if (idleOverrunMs === undefined || idleOverrunMs < 0 || idleOverrunMs > 1000) {
        lateIdleFrames = stableIdleSince = 0;
      } else if (idleOverrunMs > 45) {
        stableIdleSince = 0;
        if (++lateIdleFrames >= 5) {
          restRatio = lowerRatio(restRatio);
          lateIdleFrames = 0;
        }
      } else {
        lateIdleFrames = 0;
        stableIdleSince ||= now;
        // Give the GPU time to recover before trying a larger framebuffer again.
        if (restRatio < fullRatio && now - stableIdleSince >= 12000) {
          restRatio = Math.min(fullRatio, restRatio / .76);
          stableIdleSince = now;
        }
      }
      if (now - lastMotion > 350) apply(restRatio);
    },
    get needsRestFrame() { return drawnRatio < restRatio; },
  };
};
