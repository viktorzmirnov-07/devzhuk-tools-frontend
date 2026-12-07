import { useEffect, useRef, useState } from 'react';
import type { createWardrobePortrait } from '../../scene/pokerPortraitScene';
import type { PreviewAppearance } from '../../model/pokerPreviewAppearance';

const PokerWardrobePortrait = ({ appearance, closeUp }: { appearance: PreviewAppearance; closeUp: boolean }) => {
  const host = useRef<HTMLDivElement>(null);
  const [portrait, setPortrait] = useState<Awaited<ReturnType<typeof createWardrobePortrait>> | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    const element = host.current;
    if (!element || !window.WebGL2RenderingContext) { setUnavailable(true); return; }
    let closed = false;
    let scene: Awaited<ReturnType<typeof createWardrobePortrait>> | undefined;
    const lost = () => { if (!closed) setUnavailable(true); };
    void import('../../scene/pokerPortraitScene').then(async ({ createWardrobePortrait }) => {
      if (closed) return;
      scene = await createWardrobePortrait(element, lost);
      if (closed) scene.dispose();
      else setPortrait(scene);
    }).catch(lost);
    return () => { closed = true; scene?.dispose(); };
  }, []);
  useEffect(() => { portrait?.update(appearance, closeUp); }, [portrait, appearance, closeUp]);
  return <div className="wardrobe-portrait" ref={host} role="img" aria-label="Preview of your selected look">
    {unavailable ? <span>3D preview unavailable</span> : !portrait && <span>Loading preview…</span>}
  </div>;
};

export default PokerWardrobePortrait;
