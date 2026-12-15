import { useEffect, useRef } from 'react';
import { invitationCode } from '../model/pokerCabinet';

const konamiKeys = ['arrowup', 'arrowup', 'arrowdown', 'arrowdown', 'arrowleft', 'arrowright', 'arrowleft', 'arrowright', 'b', 'a'];
const invitationKeys = [...invitationCode];
const editable = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="combobox"]';

const useRoomCode = (kind: 'konami' | 'invitation', enabled: boolean, onMatch: () => void) => {
  const match = useRef(onMatch);
  match.current = onMatch;

  useEffect(() => {
    if (!enabled) return;
    const invitation = kind === 'invitation';
    const code = invitation ? invitationKeys : konamiKeys;
    let keys: string[][] = [];
    let lastKeyAt = 0;
    const reset = () => { keys = []; };
    const handleKey = (event: KeyboardEvent) => {
      if (event.repeat) return;
      const target = event.target instanceof Element ? event.target : null;
      const dialog = target?.closest('dialog, [role="dialog"], [role="alertdialog"]');
      if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey
          || target?.closest(editable) || (dialog && !(invitation && dialog.hasAttribute('data-poker-invitation')))) {
        reset();
        return;
      }

      // Shift may be pressed between digits on layouts with symbols on the number row.
      if (invitation && event.key === 'Shift') return;
      if (event.timeStamp - lastKeyAt > 1800) reset();
      lastKeyAt = event.timeStamp;
      // Accept both typed digits and their physical positions, including the keypad.
      const digit = invitation && /^(?:Digit|Numpad)([0-9])$/.exec(event.code)?.[1];
      const key = event.key.toLowerCase();
      keys.push(digit ? [key, digit] : [key]);
      if (keys.length > code.length) keys.shift();
      if (keys.length === code.length && code.every((key, index) => keys[index].includes(key))) {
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
  }, [enabled, kind]);
};

export const useKonamiCode = (enabled: boolean, onMatch: () => void) => useRoomCode('konami', enabled, onMatch);
export const useInvitationCode = (enabled: boolean, onMatch: () => void) => useRoomCode('invitation', enabled, onMatch);
