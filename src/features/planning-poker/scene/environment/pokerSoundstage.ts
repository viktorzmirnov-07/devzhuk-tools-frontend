import {
  BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, Group, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SphereGeometry, SRGBColorSpace, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createPreviewAvatar } from '../avatars/pokerPreviewAvatar';
import { defaultPreviewAppearance, guestPreviewAppearance } from '../../model/pokerPreviewAppearance';

type Point = [number, number, number];

// Working actors use the same scale, rig and wardrobe as the players. Ground the shoes
// from the standing pose, then fit each piece of operating equipment to the actual hands.
const crewMember = (role: 'camera' | 'sound', x: number, z: number, turn: number) => {
  const camera = role === 'camera';
  const look = camera
    ? { ...guestPreviewAppearance, garment: 'overshirt', outfit: 'slate', hat: 'cap', beard: 'stubble', skin: 'umber' } as const
    : { ...defaultPreviewAppearance, garment: 'tee', outfit: 'ochre', hat: 'headphones', skin: 'olive', hairColor: 'copper' } as const;
  const actor = createPreviewAvatar(look, look.model);
  actor.poseStanding(role);
  actor.root.updateMatrixWorld(true);
  let ground = Infinity;
  const point = new Vector3();
  actor.root.getObjectByName('Casual_Feet')!.traverseVisible(mesh => {
    if (!(mesh instanceof Mesh)) return;
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      mesh.localToWorld(mesh.getVertexPosition(i, point));
      ground = Math.min(ground, point.y);
    }
  });
  actor.root.name = camera ? 'Camera operator' : 'Boom operator';
  actor.root.position.set(x, -ground, z);
  actor.root.rotation.y = turn;
  actor.root.updateMatrixWorld(true);
  return actor;
};

export const makeSoundstage = (wall: Group, openingHalf: number) => {
  const group = new Group();
  group.name = 'Film crew soundstage';
  const camera = crewMember('camera', -.48, -.94, .35);
  const sound = crewMember('sound', .78, -.88, -.22);
  const eye = camera.getEye();
  const palm = (actor: typeof sound, side: string, knuckleIndex: number) => {
    const knuckle = actor.root.getObjectByName('Middle' + knuckleIndex + side)!.getWorldPosition(new Vector3());
    const tip = actor.root.getObjectByName('Middle' + (knuckleIndex + 2) + side)!.getWorldPosition(new Vector3());
    return knuckle.lerp(tip, .50);
  };
  const backHand = palm(sound, 'L', 1), frontHand = palm(sound, 'R', 1);

  const equipment = new Group();
  const cube = new BoxGeometry(), tube = new CylinderGeometry(1, 1, 1, 16), orb = new SphereGeometry(1, 16, 12);
  const stock = new MeshStandardMaterial({ vertexColors: true, roughness: .61, metalness: .16 });
  const light = new MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const black = '#252a32', alloy = '#8d969d', gunmetal = '#53616c', rubber = '#202228';
  const item = (parent: Group, geometry: BufferGeometry, color: string, at: Point, size: Point, glow = false) => {
    const mesh = new Mesh(geometry, glow ? light : stock);
    mesh.position.set(...at); mesh.scale.set(...size); mesh.userData.paint = new Color(color);
    parent.add(mesh);
    return mesh;
  };
  const box = (p: Group, c: string, at: Point, size: Point, glow = false) => item(p, cube, c, at, size, glow);
  const rod = (p: Group, c: string, a: Point, b: Point, radius: number) => {
    const start = new Vector3(...a), end = new Vector3(...b), delta = end.clone().sub(start);
    const mesh = item(p, tube, c, start.lerp(end, .5).toArray(), [radius, delta.length(), radius]);
    mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), delta.normalize());
  };
  const stand = (p: Group, top: number, radius: number, kino = false) => {
    rod(p, gunmetal, [0, .21, 0], [0, top, 0], kino ? .025 : .035);
    for (let i = 0; i < 3; i++) {
      const t = .27 + i * Math.PI * 2 / 3, x = Math.sin(t), z = Math.cos(t);
      const foot: Point = [x * radius, .025, z * radius];
      rod(p, alloy, [x * .04, kino ? .43 : top - .11, z * .04], foot, kino ? .013 : .022);
      if (!kino) {
        rod(p, gunmetal, [x * .06 + z * .04, top - .13, z * .06 - x * .04],
          [x * radius * .70 + z * .018, .42, z * radius * .70 - x * .018], .014);
        rod(p, gunmetal, [0, .29, 0], [foot[0] * .79, .16, foot[2] * .79], .012);
      }
      item(p, orb, rubber, foot, [.045, .025, .045]);
    }
  };
  const rig = (x: number, z: number, turn = 0) => {
    const p = new Group();
    p.position.set(x, 0, z); p.rotation.y = turn; equipment.add(p);
    return p;
  };
  const placard = (parent: Group, at: Point, w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void) => {
    const canvas = document.createElement('canvas');
    canvas.width = 768; canvas.height = 384;
    const ctx = canvas.getContext('2d')!;
    paint(ctx);
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace; map.anisotropy = 4;
    const mesh = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ map, toneMapped: false }));
    mesh.position.set(...at); parent.add(mesh);
    return mesh;
  };

  // Black-box stage with a return at either end: oblique seat views also see the
  // stage, without a line of sight through to the outside of the building.
  // Scuffed studio decking, with cable runs and soft contact under the crew and stands.
  const floorCanvas = document.createElement('canvas');
  floorCanvas.width = 1024; floorCanvas.height = 448;
  const paint = floorCanvas.getContext('2d')!;
  paint.fillStyle = '#4b5054'; paint.fillRect(0, 0, 1024, 448);
  let seed = 317;
  const noise = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
  for (let i = 0; i < 18500; i++) {
    paint.fillStyle = i % 2 ? '#c3c7c519' : '#1a1e2220';
    paint.fillRect(noise() * 1024, noise() * 448, noise() * 2 + .7, 1);
  }
  for (let i = 0; i < 130; i++) {
    const x = noise() * 1024, y = noise() * 448;
    paint.strokeStyle = i % 3 ? '#aeb1b321' : '#2025262e';
    paint.lineWidth = .7 + noise(); paint.beginPath(); paint.moveTo(x, y);
    paint.lineTo(x + noise() * 38 - 19, y + noise() * 11 - 5); paint.stroke();
  }
  for (const [x, z, rx, rz] of [[-.48, -.94, .43, .25], [.78, -.88, .38, .25], [1.4, -.63, .48, .30], [-1.58, -1.50, .45, .32], [1.58, -1.70, .45, .32]]) {
    paint.save(); paint.translate((x + 4.2) / 8.4 * 1024, (z + 3.45) / 3.46 * 448);
    paint.scale(rx * 1024 / 8.4, rz * 448 / 3.46);
    const shade = paint.createRadialGradient(0, 0, .04, 0, 0, 1);
    shade.addColorStop(0, '#12151999'); shade.addColorStop(1, '#12151900');
    paint.fillStyle = shade; paint.fillRect(-1, -1, 2, 2); paint.restore();
  }
  const floorMap = new CanvasTexture(floorCanvas);
  floorMap.colorSpace = SRGBColorSpace; floorMap.anisotropy = 4;
  const deck = new Mesh(new PlaneGeometry(8.4, 3.46), new MeshStandardMaterial({ map: floorMap, roughness: .91 }));
  deck.rotation.x = -Math.PI / 2; deck.position.set(0, -.002, -1.72); deck.receiveShadow = true; group.add(deck);
  box(equipment, '#272d36', [0, 1.85, -3.45], [8.4, 3.8, .10]);
  box(equipment, '#20262e', [0, 3.68, -1.72], [8.4, .12, 3.50]);
  for (const sign of [-1, 1]) {
    box(equipment, '#353b43', [sign * 4.16, 1.82, -1.72], [.10, 3.68, 3.5]);
    // The dark jamb and the steel runners reveal the thickness of the original room flat.
    box(equipment, '#2f3539', [sign * (openingHalf + .035), 1.50, -.14], [.062, 3, .28]);
    box(equipment, alloy, [sign * (openingHalf + .018), 1.50, -.01], [.014, 3, .025]);
  }
  for (const z of [-.13, -.32]) box(equipment, gunmetal, [0, .003, z], [openingHalf * 2, .008, .016]);
  for (let i = -4; i <= 4; i++) {
    const x = i * .81;
    rod(equipment, gunmetal, [x, 2.85, -2.8], [x + .81, 3.12, -2.8], .019);
    rod(equipment, gunmetal, [x, 3.12, -2.8], [x + .81, 2.85, -2.8], .019);
  }
  for (const y of [2.85, 3.12]) rod(equipment, alloy, [-4.12, y, -2.8], [4.12, y, -2.8], .028);
  // Drapery is gathered along its depth, so folds shade continuously from any seat.
  const curtain = new PlaneGeometry(8.3, 3.45, 192, 1);
  const pos = curtain.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    pos.setZ(i, .073 * Math.sin(x * 20) + .027 * Math.sin(x * 40 + .8));
  }
  curtain.computeVertexNormals();
  const drape = new Mesh(curtain, new MeshStandardMaterial({ color: '#36434a', roughness: .97 }));
  drape.position.set(0, 1.71, -3.30); group.add(drape);

  // Camera package with fluid head, 15 mm rails, focus rings, matte box and an EVF.
  const cam = rig(eye.x + .28, eye.z + .23, -.51);
  const y = eye.y - .225;
  stand(cam, y - .22, .44);
  box(cam, black, [0, y - .15, 0], [.24, .12, .27]);
  box(cam, gunmetal, [0, y - .078, .04], [.21, .045, .47]);
  for (const x of [-.062, .062]) rod(cam, alloy, [x, y - .075, -.20], [x, y - .075, .38], .009);
  box(cam, '#3c444b', [0, y + .039, 0], [.236, .212, .30]);
  box(cam, rubber, [0, y + .044, -.205], [.18, .17, .105]);
  for (let i = 0; i < 6; i++) box(cam, black, [.121, y + .078, -.10 + i * .028], [.009, .083, .011]);
  for (const [z, radius, color] of [[.16, .085, alloy], [.21, .095, black], [.27, .087, gunmetal], [.30, .092, black]] as const)
    rod(cam, color, [0, y + .045, z - .03], [0, y + .045, z + .03], radius);
  box(cam, black, [0, y + .05, .365], [.292, .203, .042]);
  rod(cam, '#435c68', [0, y + .055, .38], [0, y + .055, .389], .084);
  rod(cam, '#243442', [0, y + .055, .389], [0, y + .055, .396], .066);
  rod(cam, '#5c6971', [0, y + .055, .396], [0, y + .055, .399], .052);
  rod(cam, '#243844', [0, y + .055, .399], [0, y + .055, .401], .049);
  const lensCanvas = document.createElement('canvas');
  lensCanvas.width = lensCanvas.height = 256;
  const glass = lensCanvas.getContext('2d')!;
  const reflection = glass.createRadialGradient(140, 138, 9, 128, 128, 128);
  for (const [stop, tint] of [[0, '#19202d'], [.38, '#263039'], [.57, '#486076'], [.61, '#26384a'], [.88, '#182b3b'], [1, '#737c80']] as const)
    reflection.addColorStop(stop, tint);
  glass.fillStyle = reflection; glass.fillRect(0, 0, 256, 256);
  glass.fillStyle = '#bbcdd7aa'; glass.beginPath(); glass.ellipse(74, 84, 35, 15, -.43, 0, 2 * Math.PI); glass.fill();
  glass.fillStyle = '#c5d8dc88'; glass.beginPath(); glass.arc(171, 155, 8, 0, 2 * Math.PI); glass.fill();
  const lensMap = new CanvasTexture(lensCanvas);
  lensMap.colorSpace = SRGBColorSpace;
  const lens = new Mesh(new CircleGeometry(.068, 40),
    new MeshStandardMaterial({ map: lensMap, roughness: .23, metalness: .24 }));
  lens.position.set(0, y + .055, .403); cam.add(lens);
  const flag = box(cam, black, [0, y + .163, .375], [.305, .012, .14]); flag.rotation.x = -.18;
  for (const side of [-1, 1]) {
    const cheek = box(cam, '#252a2e', [side * .151, y + .05, .375], [.009, .17, .095]);
    cheek.rotation.y = side * .18;
  }
  for (const z of [-.07, .075]) rod(cam, gunmetal, [0, y + .15, z], [0, y + .22, z], .012);
  rod(cam, black, [0, y + .22, -.09], [0, y + .22, .095], .019);
  rod(cam, gunmetal, [-.045, y + .10, -.05], [-.154, y + .12, -.105], .028);
  rod(cam, black, [-.154, y + .12, -.08], [-.154, y + .12, -.218], .043);
  cam.updateMatrixWorld(true);
  const panGrip = cam.worldToLocal(palm(camera, 'R', 2));
  const followFocus = cam.worldToLocal(palm(camera, 'L', 2));
  rod(cam, gunmetal, [-.04, y - .12, -.07], panGrip.toArray(), .014);
  const knuckle = (digit: string) => cam.worldToLocal(camera.root.getObjectByName(digit + '2R')!.getWorldPosition(new Vector3()));
  const handleAxis = knuckle('Index').sub(knuckle('Pinky')).normalize();
  rod(cam, rubber, panGrip.clone().addScaledVector(handleAxis, -.055).toArray(),
    panGrip.clone().addScaledVector(handleAxis, .055).toArray(), .024);
  rod(cam, gunmetal, [.085, y - .03, .11], followFocus.toArray(), .014);
  rod(cam, '#c5c8bd', [followFocus.x - .045, followFocus.y + .01, followFocus.z + .018],
    [followFocus.x + .012, followFocus.y + .01, followFocus.z + .018], .044);
  box(cam, '#ed6744', [.086, y + .104, .152], [.029, .018, .008], true);

  // Boom grip and telescoping tube are fitted to the posed knuckles.
  const axis = frontHand.clone().sub(backHand).normalize();
  const along = (d: number): Point => frontHand.clone().addScaledVector(axis, d).toArray();
  rod(equipment, rubber, along(-backHand.distanceTo(frontHand) - .18), along(.02), .019);
  rod(equipment, gunmetal, along(0), along(.76), .016);
  rod(equipment, alloy, along(.73), along(1.12), .012);
  const tip = along(1.12);
  rod(equipment, black, tip, [tip[0], tip[1] - .10, tip[2] + .017], .012);
  const micA: Point = [tip[0] + .105, tip[1] - .126, tip[2] - .042];
  const micB: Point = [tip[0] - .10, tip[1] - .162, tip[2] + .078];
  rod(equipment, '#797d7e', micA, micB, .053);
  for (const end of [micA, micB]) item(equipment, orb, '#787d80', end, [.053, .053, .053]);

  // Barn-doored Fresnel and a diffused rectangular key light, both on folding stands.
  for (const sign of [-1, 1]) {
    const lamp = rig(sign * 1.58, sign < 0 ? -1.50 : -1.70, -sign * .51);
    const lampY = sign < 0 ? 2.04 : 2.17;
    stand(lamp, lampY - .13, .38, true);
    const lampFrame = new Group(); lampFrame.position.y = lampY; lampFrame.rotation.x = .18; lamp.add(lampFrame);
    if (sign < 0) {
      box(lampFrame, black, [0, 0, 0], [.71, .49, .16]);
      box(lampFrame, '#ede8d2', [0, 0, .089], [.65, .43, .014], true);
      for (let i = 0; i < 5; i++) box(lampFrame, '#9d9d91', [(i - 2) * .122, 0, .101], [.004, .43, .008]);
      for (let i = 0; i < 3; i++) box(lampFrame, '#9d9d91', [0, (i - 1) * .120, .101], [.65, .004, .008]);
    } else {
      rod(lampFrame, '#465465', [0, 0, -.18], [0, 0, .12], .162);
      for (const z of [-.09, -.035, .08]) rod(lampFrame, black, [0, 0, z - .012], [0, 0, z + .012], .169);
      rod(lampFrame, '#f2cb96', [0, 0, .12], [0, 0, .133], .120);
      for (const [r, z, tint] of [[.095, .136, '#edcfa1'], [.089, .139, '#f6dfba'], [.061, .142, '#eed0a0'], [.054, .145, '#fae8cd']] as const)
        rod(lampFrame, tint, [0, 0, z - .004], [0, 0, z], r);
      for (const side of [-1, 1]) {
        box(lampFrame, black, [0, side * .163, .159], [.30, .014, .113]).rotation.x = side * .30;
        box(lampFrame, black, [side * .164, 0, .16], [.014, .23, .105]).rotation.y = -side * .32;
      }
    }
    item(lamp, orb, black, [.1, .079, -.13], [.22, .079, .14]);
  }

  // An aluminum-edged flight case doubles as the assistant camera's slate stand.
  const caseRig = rig(1.40, -.63, -.27);
  box(caseRig, '#475660', [0, .245, 0], [.56, .41, .40]);
  for (const h of [.051, .357, .45]) box(caseRig, alloy, [0, h, 0], [.574, .018, .412]);
  for (const x of [-.27, .27]) for (const z of [-.195, .195]) {
    box(caseRig, alloy, [x, .25, z], [.018, .40, .016]);
    box(caseRig, black, [x * .88, .029, z * .82], [.053, .058, .05]);
  }
  for (const x of [-.16, .16]) box(caseRig, '#b9bac0', [x, .342, .209], [.045, .071, .014]);
  const slate = new Group(); slate.position.set(0, .65, .03); slate.rotation.x = -.15; caseRig.add(slate);
  box(slate, black, [0, 0, 0], [.445, .302, .022]);
  // The legible printed props are independent of the instanced colored metalwork.
  const slateFace = placard(slate, [0, 0, .012], .44, .30, c => {
    c.fillStyle = '#ece9d9'; c.fillRect(0, 0, 768, 384); c.fillStyle = '#242933'; c.fillRect(0, 0, 768, 64);
    for (let i = -1; i < 7; i++) { const x = i * 142; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 76, 0); c.lineTo(x + 33, 64); c.lineTo(x - 43, 64); c.fillStyle = '#eeeade'; c.fill(); }
    c.fillStyle = '#242933'; c.font = 'bold 34px sans-serif'; c.fillText('PROD.   PLANNING POKER', 32, 120);
    c.fillRect(22, 147, 724, 4); c.font = 'bold 23px sans-serif'; c.fillText('ROLL', 32, 185); c.fillText('SCENE', 292, 185); c.fillText('TAKE', 566, 185);
    c.font = 'bold 90px monospace'; c.fillText('A', 44, 292); c.fillText('04', 309, 292); c.fillText('3', 588, 292);
    c.fillRect(22, 310, 724, 4); c.font = 'bold 23px sans-serif'; c.fillText('INT.   /   LOUNGE', 32, 351);
  });
  const sign = placard(equipment, [.45, 2.43, -3.175], 1.03, .34, c => {
    c.fillStyle = '#272d32'; c.fillRect(0, 0, 768, 384); c.strokeStyle = '#869295'; c.lineWidth = 9; c.strokeRect(9, 9, 750, 366);
    c.fillStyle = '#d6ded7'; c.font = 'bold 58px sans-serif'; c.fillText('SOUNDSTAGE', 47, 112);
    c.fillStyle = '#efb56c'; c.font = 'bold 162px monospace'; c.fillText('04', 36, 297);
    c.fillStyle = '#d6ded7'; c.font = 'bold 34px sans-serif'; c.fillText('QUIET PLEASE', 290, 271);
  });
  // Route the camera umbilical in loose curves back to the equipment case.
  const cable: Point[] = [[-.38, .019, -.74], [-.76, .019, -.60], [-.94, .019, -.66], [-1.0, .019, -.86], [-.91, .019, -1.0], [-.49, .019, -1.04], [.06, .019, -1.32], [.65, .019, -1.48], [1.18, .019, -1.21], [1.35, .019, -.80]];
  for (let i = 1; i < cable.length; i++) rod(equipment, rubber, cable[i - 1], cable[i], .012);
  for (const x of [-.30, .50]) box(equipment, '#b5a063', [x, .004, -.31], [.14, .004, .014]);

  // Batch the static equipment. The closed room does no extra drawing or animation.
  equipment.updateMatrixWorld(true);
  const normalParts: BufferGeometry[] = [], emissiveParts: BufferGeometry[] = [];
  equipment.traverse(part => {
    if (!(part instanceof Mesh) || !part.userData.paint) return;
    const geo = part.geometry.clone().applyMatrix4(part.matrixWorld);
    const values = new Float32Array(3 * geo.getAttribute('position').count);
    for (let i = 0; i < values.length; i += 3) part.userData.paint.toArray(values, i);
    geo.setAttribute('color', new BufferAttribute(values, 3));
    (part.material === light ? emissiveParts : normalParts).push(geo);
  });
  for (const [parts, material] of [[normalParts, stock], [emissiveParts, light]] as const) {
    const mesh = new Mesh(mergeGeometries(parts)!, material);
    mesh.castShadow = mesh.receiveShadow = material === stock;
    group.add(mesh);
    for (const part of parts) part.dispose();
  }
  group.attach(slateFace); group.attach(sign); group.attach(lens);
  cube.dispose(); tube.dispose(); orb.dispose();
  group.add(camera.root, sound.root);
  wall.add(group);
  return {
    group,
    dispose() {
      // The avatar assets are shared with players; release the instances ahead of scene traversal.
      camera.dispose(); sound.dispose();
    },
  };
};
