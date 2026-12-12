import { useEffect, useRef, useState } from 'react';
import { IconButton } from '@mui/material';
import RotateLeft from '@mui/icons-material/RotateLeft';
import RotateRight from '@mui/icons-material/RotateRight';
import CenterFocusStrong from '@mui/icons-material/CenterFocusStrong';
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
      scene = await createWardrobePortrait(element, lost, () => { if (!closed) setUnavailable(false); });
      if (closed) scene.dispose();
      else setPortrait(scene);
    }).catch(lost);
    return () => { closed = true; scene?.dispose(); };
  }, []);
  useEffect(() => { portrait?.update(appearance, closeUp); }, [portrait, appearance, closeUp]);
  return <div className="wardrobe-portrait">
    <div className="wardrobe-model" ref={host} role="img" aria-label="Preview of your selected look">
      {unavailable ? <span>3D preview unavailable</span> : !portrait && <span>Loading preview…</span>}
    </div>
    {!unavailable && portrait && <div className="wardrobe-orbit" role="group" aria-label="Portrait controls">
      <IconButton title="Rotate left" aria-label="Rotate left" onClick={() => portrait.rotate(Math.PI / 4)}>
        <RotateLeft fontSize="small" />
      </IconButton>
      <IconButton title="Reset portrait" aria-label="Reset portrait" onClick={() => portrait.rotate(0)}>
        <CenterFocusStrong fontSize="small" />
      </IconButton>
      <IconButton title="Rotate right" aria-label="Rotate right" onClick={() => portrait.rotate(-Math.PI / 4)}>
        <RotateRight fontSize="small" />
      </IconButton>
    </div>}
  </div>;
};

export default PokerWardrobePortrait;
