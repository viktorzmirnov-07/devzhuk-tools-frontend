import {
  CanvasTexture, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry,
  RepeatWrapping, SRGBColorSpace,
} from 'three';
import type { Scene } from 'three';

function paintedTexture(width: number, height: number, paint: (context: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Unable to draw the poker room');
  paint(context);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** A continuous architectural backdrop; inward-facing walls never obstruct an outside camera. */
export function makePokerEnvironment(scene: Scene): void {
  const tiles = paintedTexture(512, 512, context => {
    context.fillStyle = '#1a2b34';
    context.fillRect(0, 0, 512, 512);
    context.fillStyle = '#182831';
    context.fillRect(0, 0, 256, 256);
    context.fillRect(256, 256, 256, 256);
    context.strokeStyle = '#243740';
    context.lineWidth = 1.5;
    for (const edge of [0, 256, 512]) {
      context.beginPath(); context.moveTo(edge, 0); context.lineTo(edge, 512); context.stroke();
      context.beginPath(); context.moveTo(0, edge); context.lineTo(512, edge); context.stroke();
    }
  });
  tiles.wrapS = tiles.wrapT = RepeatWrapping;
  tiles.repeat.set(16, 16);
  const floor = new Mesh(new PlaneGeometry(80, 80), new MeshStandardMaterial({
    map: tiles, roughness: .92, metalness: .02,
  }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -.07;
  floor.receiveShadow = true;
  scene.add(floor);

  const shadowTexture = paintedTexture(256, 256, context => {
    const glow = context.createRadialGradient(128, 128, 38, 128, 128, 125);
    glow.addColorStop(0, '#030c1190');
    glow.addColorStop(.65, '#030c1140');
    glow.addColorStop(1, '#030c1100');
    context.fillStyle = glow;
    context.fillRect(0, 0, 256, 256);
  });
  const shadow = new Mesh(new PlaneGeometry(12, 8), new MeshBasicMaterial({
    map: shadowTexture, transparent: true, depthWrite: false,
  }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -.055;
  scene.add(shadow);

  const wallTexture = paintedTexture(512, 512, context => {
    const shade = context.createLinearGradient(0, 0, 0, 512);
    shade.addColorStop(0, '#101c24');
    shade.addColorStop(.5, '#172b34');
    shade.addColorStop(1, '#203640');
    context.fillStyle = shade;
    context.fillRect(0, 0, 512, 512);
    context.fillStyle = '#101e26';
    context.fillRect(0, 493, 512, 19);
  });
  const windowTexture = paintedTexture(1536, 512, context => {
    context.fillStyle = '#0c1a22';
    context.beginPath(); context.roundRect(0, 0, 1536, 512, 20); context.fill();
    for (let panel = 0; panel < 4; panel++) {
      const x = 18 + panel * 380;
      const diffusion = context.createLinearGradient(x, 12, x + 260, 490);
      diffusion.addColorStop(0, '#4c737b');
      diffusion.addColorStop(.4, '#304e5b');
      diffusion.addColorStop(1, '#1d3441');
      context.fillStyle = diffusion;
      context.beginPath(); context.roundRect(x, 15, 360, 482, 9); context.fill();
      const softLight = context.createRadialGradient(x + 110, 70, 0, x + 110, 70, 330);
      softLight.addColorStop(0, '#c3f5e72d');
      softLight.addColorStop(1, '#c3f5e700');
      context.fillStyle = softLight;
      context.fillRect(x, 15, 360, 482);
      context.strokeStyle = '#9ad8d12b';
      context.lineWidth = 2;
      context.beginPath(); context.moveTo(x + 1, 17); context.lineTo(x + 359, 17); context.stroke();
    }
  });
  const walls = new MeshBasicMaterial({ map: wallTexture, fog: false });
  const windows = new MeshBasicMaterial({ map: windowTexture, fog: false });
  const trim = new MeshBasicMaterial({ color: 0x497a79, fog: false });
  const panelGeometry = new PlaneGeometry(20, 7);
  const windowGeometry = new PlaneGeometry(15.2, 4.0);
  const trimGeometry = new PlaneGeometry(18, .035);

  for (const [x, z, turn] of [[0, -10, 0], [10, 0, -Math.PI / 2], [0, 10, Math.PI], [-10, 0, Math.PI / 2]]) {
    const wall = new Group();
    wall.position.set(x, 3.43, z);
    wall.rotation.y = turn;
    wall.add(new Mesh(panelGeometry, walls));
    const window = new Mesh(windowGeometry, windows);
    window.position.set(0, .38, .025);
    wall.add(window);
    const lightStrip = new Mesh(trimGeometry, trim);
    lightStrip.position.set(0, -2.28, .03);
    wall.add(lightStrip);
    scene.add(wall);
  }
}
