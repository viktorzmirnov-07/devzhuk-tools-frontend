import { useEffect, useRef } from 'react';

const code = ['arrowup', 'arrowup', 'arrowdown', 'arrowdown', 'arrowleft', 'arrowright', 'arrowleft', 'arrowright', 'b', 'a'];
const editable = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="combobox"], [role="dialog"]';

export const useRoomCode = (code: readonly string[], enabled: boolean, onMatch: () => void) => {
  const match = useRef(onMatch);
  match.current = onMatch;

  useEffect(() => {
    if (!enabled) return;
    let keys: string[] = [];
    let lastKeyAt = 0;
    const reset = () => { keys = []; };
    const handleKey = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey
          || (event.target instanceof Element && event.target.closest(editable))) {
        reset();
        return;
      }

      if (event.timeStamp - lastKeyAt > 1800) reset();
      lastKeyAt = event.timeStamp;
      keys.push(event.key.toLowerCase());
      if (keys.length > code.length) keys.shift();
      if (keys.length === code.length && code.every((key, index) => key === keys[index])) {
        reset();
        match.current();
      }
    };

    // Observe keys before the camera handles arrows and leave its defaults intact.
    document.addEventListener('keydown', handleKey, true);
    window.addEventListener('blur', reset);
    return () => {
      document.removeEventListener('keydown', handleKey, true);
      window.removeEventListener('blur', reset);
    };
  }, [enabled, code]);
};

export const useKonamiCode = (enabled: boolean, onMatch: () => void) => useRoomCode(code, enabled, onMatch);
