/** Keep the room sharp at rest. On slow high-DPI devices, reduce supersampling during a gesture. */
export const createPokerRenderResolution = (pixelBudget: number, maxDimension: number,
  setBuffer: (width: number, height: number, pixelRatio: number) => void) => {
  let width = 0, height = 0, fullRatio = 1, drawnRatio = 0;
  let previousActiveFrame = -Infinity, lastMotion = -Infinity, slowFrames = 0;

  const apply = (ratio: number) => {
    if (ratio === drawnRatio) return;
    drawnRatio = ratio;
    setBuffer(width, height, ratio);
  };

  return {
    resize(w: number, h: number, dpr: number) {
      const ratio = Math.min(dpr, 3, Math.sqrt(pixelBudget / (w * h)), maxDimension / Math.max(w, h));
      if (w === width && h === height && ratio === fullRatio) return false;
      width = w; height = h; fullRatio = ratio; drawnRatio = 0;
      previousActiveFrame = -Infinity;
      slowFrames = 0;
      apply(fullRatio);
      return true;
    },
    frame(now: number, active: boolean) {
      if (!width) return;
      if (!active) {
        previousActiveFrame = -Infinity;
        slowFrames = 0;
        if (now - lastMotion > 350) apply(fullRatio);
      } else {
        const interval = now - previousActiveFrame;
        previousActiveFrame = lastMotion = now;
        slowFrames = interval > 40 && interval < 300 ? slowFrames + 1 : 0;
        if (slowFrames >= 5) {
          if (drawnRatio > 1) apply(Math.max(1, drawnRatio * .72));
          slowFrames = 0;
        }
      }
    },
    get needsRestFrame() { return drawnRatio < fullRatio; },
  };
};
