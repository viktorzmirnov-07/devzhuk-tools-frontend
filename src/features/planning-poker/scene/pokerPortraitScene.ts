import { ACESFilmicToneMapping, DirectionalLight, HemisphereLight, OrthographicCamera, Scene, WebGLRenderer } from 'three';
import { createPreviewAvatar, loadPreviewAvatarModels, releasePreviewAvatarModels } from './avatars/pokerPreviewAvatar';
import { samePokerAppearance, type PreviewAppearance } from '../model/pokerPreviewAppearance';

/** A fitting-room portrait. Draw on demand so the editor never runs a second animation loop. */
export const createWardrobePortrait = async (host: HTMLElement, onLoss: () => void, onRestore: () => void) => {
  await loadPreviewAvatarModels();
  const releaseModels = () => window.setTimeout(releasePreviewAvatarModels, 0);
  let renderer: WebGLRenderer;
  try {
    if (!host.isConnected) throw new Error('Wardrobe closed');
    renderer = new WebGLRenderer({ alpha: true, antialias: true });
  } catch (error) {
    releaseModels();
    throw error;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0, 0);
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  host.append(renderer.domElement);
  const scene = new Scene();
  scene.add(new HemisphereLight(0xfff7eb, 0xafb7b4, 1.65));
  const key = new DirectionalLight(0xffebd8, 2.15);
  key.position.set(-2, 3, 2.8);
  const rim = new DirectionalLight(0xc6e6ed, 1.75);
  rim.position.set(2, 1.8, -1.7);
  scene.add(key, rim);
  const camera = new OrthographicCamera(-.4, .4, .4, -.4, .05, 8);
  let avatar: ReturnType<typeof createPreviewAvatar> | undefined;
  let lastLook: PreviewAppearance | undefined;
  let closeUp = false;
  const initialAngle = .26;
  let angle = initialAngle;
  let drawnWidth = 0, drawnHeight = 0;

  const draw = () => {
    if (!avatar || !host.clientHeight || !host.clientWidth) return;
    const { clientWidth: width, clientHeight: height } = host;
    if (width !== drawnWidth || height !== drawnHeight) {
      renderer.setSize(width, height, false);
      drawnWidth = width; drawnHeight = height;
    }
    const aspect = width / height;
    const tallHat = lastLook?.santaHat || lastLook?.hat === 'pom-beanie';
    const headHeight = lastLook?.santaHat ? .33 : tallHat ? .29 : .242;
    const halfHeight = closeUp ? Math.max(headHeight, .235 / aspect)
      : Math.max(lastLook?.santaHat ? .435 : .395, .315 / aspect);
    camera.left = -halfHeight * aspect;
    camera.right = halfHeight * aspect;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.updateProjectionMatrix();
    const focus = avatar.getEye();
    focus.y -= closeUp ? 0 : .145;
    if (tallHat) focus.y += lastLook?.santaHat ? .083 : .035;
    focus.z -= .112;
    camera.position.set(focus.x + Math.sin(angle) * 2.4, focus.y + .14, focus.z + Math.cos(angle) * 2.4);
    camera.lookAt(focus);
    renderer.render(scene, camera);
  };

  const resize = new ResizeObserver(() => {
    if (host.clientWidth !== drawnWidth || host.clientHeight !== drawnHeight) draw();
  });
  let frame = 0;
  const rotate = (delta: number) => {
    angle = delta ? angle + delta : initialAngle;
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; draw(); });
  };
  const canvas = renderer.domElement;
  let lastX = 0;
  canvas.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0) return;
    lastX = event.clientX;
    canvas.setPointerCapture(event.pointerId);
  };
  canvas.onpointermove = event => {
    if (!event.isPrimary || !canvas.hasPointerCapture(event.pointerId) || !drawnWidth || event.clientX === lastX) return;
    rotate((lastX - event.clientX) * Math.PI / drawnWidth);
    lastX = event.clientX;
  };
  const restore = () => { draw(); onRestore(); };
  resize.observe(host);
  renderer.domElement.addEventListener('webglcontextlost', onLoss);
  renderer.domElement.addEventListener('webglcontextrestored', restore);
  return {
    rotate,
    update(look: PreviewAppearance, face: boolean) {
      const lookChanged = !samePokerAppearance(lastLook, look);
      if (!lookChanged && face === closeUp) return;
      if (!avatar || look.model !== lastLook?.model) {
        avatar?.dispose();
        avatar = createPreviewAvatar(look, look.model);
        avatar.poseStanding();
        scene.add(avatar.root);
      } else if (lookChanged) avatar.setAppearance(look);
      lastLook = look;
      closeUp = face;
      draw();
    },
    dispose() {
      cancelAnimationFrame(frame);
      canvas.onpointerdown = canvas.onpointermove = null;
      resize.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onLoss);
      renderer.domElement.removeEventListener('webglcontextrestored', restore);
      avatar?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
      releaseModels();
    },
  };
};
