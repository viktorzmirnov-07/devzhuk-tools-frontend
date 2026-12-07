import { useEffect, useRef, useState, type RefObject } from 'react';

type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element;
  webkitFullscreenEnabled?: boolean;
  webkitExitFullscreen?: () => void;
};
type FullscreenRoom = HTMLElement & { webkitRequestFullscreen?: () => void };

export const usePokerFullscreen = (workspace: RefObject<HTMLElement | null>) => {
  const [fullscreen, setFullscreen] = useState(false);
  const fullscreenButton = useRef<HTMLButtonElement>(null);
  const toggle = useRef<() => void>(() => {});

  useEffect(() => {
    const room: FullscreenRoom | null = workspace.current;
    if (!room) return;
    const doc: FullscreenDocument = room.ownerDocument;
    const nativeTarget = () => doc.fullscreenElement ?? doc.webkitFullscreenElement;
    const exitNative = () => (doc.exitFullscreen ?? doc.webkitExitFullscreen)?.call(doc);
    let alive = true, pending = false, inPage = false, active = false;
    const hiddenSiblings: HTMLElement[] = [];

    const restorePage = () => {
      for (const sibling of hiddenSiblings) sibling.inert = false;
      hiddenSiblings.length = 0;
    };

    const sync = () => {
      const next = inPage || nativeTarget() === room;
      if (!alive || active === next) return;
      active = next;
      room!.toggleAttribute('data-poker-fullscreen', next);
      setFullscreen(next);
      if (!next) {
        restorePage();
        fullscreenButton.current?.focus({ preventScroll: true });
      }
    };

    const enterInPage = () => {
      if (!alive || active) return;
      // On phones and embedded browsers without element fullscreen, keep keyboard focus in the room.
      for (let node: HTMLElement | null = room; node && node !== doc.body; node = node.parentElement) {
        for (const sibling of node.parentElement?.children ?? []) {
          if (sibling instanceof HTMLElement && sibling !== node && !sibling.inert) {
            sibling.inert = true;
            hiddenSiblings.push(sibling);
          }
        }
      }
      inPage = true;
      sync();
    };

    const toggleMode = async () => {
      if (pending || !room) return;
      if (inPage) { inPage = false; sync(); return; }
      const request = room.requestFullscreen ?? room.webkitRequestFullscreen;
      const enabled = doc.fullscreenEnabled ?? doc.webkitFullscreenEnabled;
      if (!active && (!request || enabled === false)) { enterInPage(); return; }
      pending = true;
      try {
        if (active) await exitNative();
        else {
          await request.call(room);
          if (!alive && nativeTarget() === room) await exitNative();
        }
        sync();
      } catch {
        if (alive && !active) enterInPage();
      } finally { pending = false; }
    };

    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && inPage) { inPage = false; sync(); }
    };
    toggle.current = toggleMode;
    doc.addEventListener('fullscreenchange', sync);
    doc.addEventListener('webkitfullscreenchange', sync);
    doc.addEventListener('keydown', onEscape);
    room.addEventListener('webkitfullscreenerror', enterInPage);
    return () => {
      alive = false;
      toggle.current = () => {};
      doc.removeEventListener('fullscreenchange', sync);
      doc.removeEventListener('webkitfullscreenchange', sync);
      doc.removeEventListener('keydown', onEscape);
      room.removeEventListener('webkitfullscreenerror', enterInPage);
      room.removeAttribute('data-poker-fullscreen');
      restorePage();
      if (nativeTarget() === room) void Promise.resolve(exitNative()).catch(() => {});
    };
  }, [workspace]);

  return { fullscreen, fullscreenButton, toggleFullscreen: () => toggle.current() };
};
