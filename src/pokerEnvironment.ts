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
    context.fillStyle = '#886247';
    context.fillRect(0, 0, 512, 512);
    const planks = ['#936e4e', '#a17a57', '#8a674a', '#9c7351', '#977456', '#866044', '#a07a58', '#906a4c'];
    for (let row = 0; row < 8; row++) {
      const y = row * 64;
      context.fillStyle = planks[row];
      context.fillRect(0, y, 512, 64);
      for (let grain = 0; grain < 36; grain++) {
        const offset = grain * 1.8;
        context.strokeStyle = grain % 3 ? '#39241618' : '#f0d3a819';
        context.lineWidth = .7;
        context.beginPath(); context.moveTo(0, y + offset);
        context.bezierCurveTo(128, y + offset + Math.sin(grain) * 4, 384, y + offset - 3, 512, y + offset);
        context.stroke();
      }
      context.fillStyle = '#3e2b2080';
      context.fillRect(0, y, 512, 1.5);
      context.fillRect(row % 2 ? 342 : 112, y, 1.5, 64);
    }
  });
  tiles.wrapS = tiles.wrapT = RepeatWrapping;
  tiles.repeat.set(16, 16);
  tiles.anisotropy = 4;
  const floor = new Mesh(new PlaneGeometry(80, 80), new MeshStandardMaterial({
    map: tiles, roughness: .72, metalness: 0,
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
    shade.addColorStop(0, '#625d59');
    shade.addColorStop(.5, '#8f8577');
    shade.addColorStop(1, '#a49782');
    context.fillStyle = shade;
    context.fillRect(0, 0, 512, 512);
    context.fillStyle = '#4a352a';
    context.fillRect(0, 394, 512, 118);
    context.strokeStyle = '#70503b';
    context.lineWidth = 2;
    for (let x = 0; x < 512; x += 32) context.strokeRect(x + 4, 404, 24, 84);
    context.fillStyle = '#292523';
    context.fillRect(0, 498, 512, 14);
  });
  const windowTexture = paintedTexture(1536, 512, context => {
    context.fillStyle = '#302f33';
    context.beginPath(); context.roundRect(0, 0, 1536, 512, 20); context.fill();
    for (let panel = 0; panel < 4; panel++) {
      const x = 18 + panel * 380;
      const diffusion = context.createLinearGradient(x, 12, x + 260, 490);
      diffusion.addColorStop(0, '#526d91');
      diffusion.addColorStop(.5, '#9a9eae');
      diffusion.addColorStop(1, '#dbbba0');
      context.fillStyle = diffusion;
      context.beginPath(); context.roundRect(x, 15, 360, 482, 9); context.fill();
      const softLight = context.createRadialGradient(x + 110, 70, 0, x + 110, 70, 330);
      softLight.addColorStop(0, '#f4e8d42d');
      softLight.addColorStop(1, '#f4e8d400');
      context.fillStyle = softLight;
      context.fillRect(x, 15, 360, 482);
      // Distant buildings and warm windows give the room a setting without extra geometry.
      for (let building = 0; building < 7; building++) {
        const bx = x + building * 53;
        const top = 290 + ((building * 73 + panel * 39) % 125);
        context.fillStyle = building % 2 ? '#48515f' : '#555c6b';
        context.fillRect(bx, top, 49, 497 - top);
        context.fillStyle = '#e6c59c';
        for (let wy = top + 13; wy < 480; wy += 23)
          for (let wx = bx + 9; wx < bx + 42; wx += 14)
            if ((wx + wy) % 5 > 1) context.fillRect(wx, wy, 4, 7);
      }
      context.fillStyle = '#302f33';
      context.fillRect(x, 255, 360, 7);
      context.strokeStyle = '#e9d2b345';
      context.lineWidth = 2;
      context.beginPath(); context.moveTo(x + 1, 17); context.lineTo(x + 359, 17); context.stroke();
    }
  });
  const walls = new MeshStandardMaterial({ map: wallTexture, roughness: .95, fog: false });
  const windows = new MeshBasicMaterial({ map: windowTexture, fog: false });
  const trim = new MeshBasicMaterial({ color: 0xc8aa77, fog: false });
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
