import {
  BoxGeometry, BufferAttribute, CanvasTexture, CatmullRomCurve3, Color, CylinderGeometry, Group,
  LatheGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, RepeatWrapping, SRGBColorSpace,
  TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three';
import type { BufferGeometry, Texture } from 'three';
import { mapFurnitureGrain } from '../materials/pokerMaterials';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const swatch = (size: number, paint: (ctx: CanvasRenderingContext2D) => void) => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  paint(canvas.getContext('2d')!);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.anisotropy = 4;
  return map;
};

/** A fitted counter centered on its wall. Coordinates are metres above the floor, with +Z into the room. */
export const addPokerKitchen = (wall: Group, finishAtlas: Texture) => {
  const kitchen = new Group();
  kitchen.name = 'Window coffee kitchen';
  kitchen.position.x = -.51;
  wall.add(kitchen);
  const matte = new MeshStandardMaterial({ vertexColors: true, roughness: .75 });
  const enamel = new MeshStandardMaterial({ vertexColors: true, roughness: .32 });
  const cabinetry = new MeshStandardMaterial({ vertexColors: true, roughness: .53, map: finishAtlas });
  cabinetry.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>',
      'diffuseColor.rgb *= vec3(.73) + .36 * texture2D(map, vMapUv).rgb;');
  };
  const metal = new MeshStandardMaterial({ vertexColors: true, metalness: .57, roughness: .32 });
  const batches = new Map<MeshStandardMaterial, BufferGeometry[]>();

  const place = (shape: BufferGeometry, tint: string, x: number, y: number, z: number,
    material = matte, rx = 0, ry = 0, rz = 0) => {
    const geometry = shape.index ? shape.toNonIndexed() : shape;
    if (geometry !== shape) shape.dispose();
    geometry.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
    const color = new Color(tint);
    const colors = new Float32Array(geometry.getAttribute('position').count * 3);
    for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
    const batch = batches.get(material);
    if (batch) batch.push(geometry);
    else batches.set(material, [geometry]);
  };
  const block = (tint: string, x: number, y: number, z: number, w: number, h: number, d: number,
    material = matte, bevel = 0) => {
    const shape = bevel ? new RoundedBoxGeometry(w, h, d, 1, bevel) : new BoxGeometry(w, h, d);
    place(shape, tint, x, y, z, material);
  };
  const cylinder = (tint: string, x: number, y: number, z: number, top: number, bottom: number,
    height: number, material = metal, tilt = 0) => {
    place(new CylinderGeometry(top, bottom, height, 18), tint, x, y, z, material, tilt);
  };
  const pipe = (tint: string, points: number[][], radius: number, material = metal) => {
    const path = new CatmullRomCurve3(points.map(([x, y, z]) => new Vector3(x, y, z)));
    place(new TubeGeometry(path, Math.max(4, (points.length - 1) * 4), radius, 6),
      tint, 0, 0, 0, material);
  };
  const green = '#31574e', panel = '#41665a', brass = '#c9a570', nickel = '#c1c8c4';
  const porcelain = '#f4ead5', rubber = '#292c29', walnut = '#674534';

  // Lower cabinetry. The recessed plinth leaves a continuous toe kick beneath the fronts.
  block('#3b3931', .055, .07, .41, 4.44, .14, .59);
  for (const z of [.115, .737]) block('#243f39', .055, .49, z, 4.56, .74, .035);
  for (const x of [-2.207, 2.317]) block('#243f39', x, .49, .425, .036, .74, .65);
  const cabinetFront = (x: number, y: number, w: number, h: number, handleY: number) => {
    // Varnished paint shows the board beneath it. Pick a different cut of the
    // same oak stock per cabinet while keeping the grain scaled in metres.
    const board = (tint: string, z: number, width: number, height: number, depth: number) => {
      const shape = new BoxGeometry(width, height, depth);
      mapFurnitureGrain(shape, h > .4 ? 'y' : 'x');
      const uv = shape.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        const along = (uv.getY(i) - .21) * .78, across = (uv.getX(i) - .37) * .40;
        uv.setXY(i, (.5 + along + .1 * Math.sin(x * 11 + y)) * .5,
          (.5 + across + .08 * Math.cos(x * 3.8 + y * 9)) * .5);
      }
      place(shape, tint, x, y, z, cabinetry);
    };
    board(green, .756, w, h, .038);
    board(panel, .778, w - .076, h - .077, .012);
    for (const side of [-1, 1]) block(brass, x + side * .070, handleY, .80, .020, .020, .046, metal);
    block(brass, x, handleY, .821, .165, .023, .023, metal, .007);
  };
  const left = -2.22, bay = .907;
  for (let i = 0; i < 5; i++) {
    const x = left + (i + .5) * bay;
    if (i === 0 || i === 3) {
      for (let d = 0; d < 3; d++) cabinetFront(x, .25 + .234 * d, bay - .018, .222, .30 + .234 * d);
    } else cabinetFront(x, .486, bay - .018, .70, .758);
  }

  // Terrazzo grain is projected in metres, including across the four slabs around the sink cutout.
  const stoneMap = swatch(256, ctx => {
    ctx.fillStyle = '#d8cdbc'; ctx.fillRect(0, 0, 256, 256);
    let seed = 12913;
    const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < 2700; i++) {
      const x = random() * 256, y = random() * 256, s = .4 + random() ** 2 * 1.8;
      ctx.fillStyle = ['#b7aa95', '#bcafa2', '#eae0cd', '#ccbda9', '#a9a194'][i % 5];
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + s * 1.3, y - s * .3);
      ctx.lineTo(x + s, y + s); ctx.lineTo(x - s * .6, y + s * .7); ctx.fill();
    }
  });
  const stone = new MeshStandardMaterial({ map: stoneMap, roughness: .46, vertexColors: true });
  const slab = (x0: number, x1: number, z0: number, z1: number) => {
    const shape = new BoxGeometry(x1 - x0, .055, z1 - z0).translate((x0 + x1) / 2, .8925, (z0 + z1) / 2);
    const pos = shape.getAttribute('position'), norm = shape.getAttribute('normal'), uv = shape.getAttribute('uv');
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, (norm.getX(i) ? pos.getZ(i) : pos.getX(i)) * 1.7, (norm.getY(i) ? pos.getZ(i) : pos.getY(i)) * 1.7);
    }
    place(shape, '#ffffff', 0, 0, 0, stone);
  };
  const sx = -.98, sz = .562, sinkW = .58, sinkD = .36;
  const x0 = sx - sinkW / 2, x1 = sx + sinkW / 2, z0 = sz - sinkD / 2, z1 = sz + sinkD / 2;
  slab(-2.24, x0, .10, .85); slab(x1, 2.35, .10, .85);
  slab(x0, x1, .10, z0); slab(x0, x1, z1, .85);
  block('#87938e', sx, .772, sz, sinkW, .016, sinkD, metal);
  for (const x of [x0, x1]) {
    block(nickel, x, .847, sz, .014, .154, sinkD + .015, metal);
    block(nickel, x, .923, sz, .023, .008, sinkD + .019, metal);
  }
  for (const z of [z0, z1]) {
    block(nickel, sx, .847, z, sinkW, .154, .014, metal);
    block(nickel, sx, .923, z, sinkW + .015, .008, .022, metal);
  }
  cylinder('#5e6d68', sx, .782, sz, .036, .036, .006);
  cylinder(nickel, sx, .938, .319, .036, .038, .035);
  pipe(nickel, [[sx, .95, .319], [sx, 1.14, .319], [sx, 1.20, .352], [sx, 1.21, .445], [sx, 1.168, .497]], .012);
  pipe(nickel, [[sx + .008, .984, .319], [sx + .062, 1.011, .319], [sx + .061, 1.052, .319]], .0085);

  // A low glazed tile backsplash rises from the counter.
  const tileMap = swatch(256, ctx => {
    ctx.fillStyle = '#a29c8a'; ctx.fillRect(0, 0, 256, 256);
    const tints = ['#dbd9c7', '#d0d4c2', '#dbdbc9', '#d4d6c6', '#d8d7c6'];
    for (let row = 0; row < 4; row++) for (let column = -1; column < 3; column++) {
      const x = 128 * column + (row % 2) * 64, y = row * 64;
      ctx.fillStyle = tints[(row * 3 + column + 6) % 5]; ctx.fillRect(x + 1, y + 1, 126, 62);
      ctx.fillStyle = '#ffffff54'; ctx.fillRect(x + 2, y + 1, 123, 2);
      ctx.fillStyle = '#5c66582e'; ctx.fillRect(x + 3, y + 60, 123, 2);
    }
  });
  tileMap.repeat.set(7, .58);
  const tile = new Mesh(new PlaneGeometry(4.58, .39), new MeshStandardMaterial({ map: tileMap, roughness: .39 }));
  tile.position.set(.055, 1.115, .10);
  kitchen.add(tile);
  for (const x of [-2.25, 2.36]) block(nickel, x, 1.115, .076, .012, .39, .052, metal);
  block(nickel, .055, 1.314, .076, 4.62, .010, .052, metal);

  // Two group heads sit in an open bay under a lacquered espresso boiler.
  const mx = .14, red = '#974734', ledge = .92;
  block(rubber, mx, ledge + .025, .548, .78, .05, .465, matte, .013);
  block(nickel, mx, 1.005, .554, .805, .115, .476, metal, .019);
  block('#3f4844', mx, 1.073, .628, .716, .022, .264, metal);
  for (let i = 0; i < 12; i++) block(nickel, mx - .325 + i * .059, 1.085, .628, .018, .008, .234, metal);
  block(red, mx, 1.216, .362, .8, .364, .135, enamel, .026);
  for (const side of [-1, 1]) block(red, mx + side * .386, 1.246, .457, .061, .407, .317, enamel, .026);
  block(red, mx, 1.420, .509, .824, .154, .386, enamel, .028);
  block(nickel, mx, 1.433, .699, .756, .102, .021, metal, .008);
  for (const side of [-1, 1]) {
    const x = mx + side * .163;
    cylinder(nickel, x, 1.320, .591, .072, .055, .054);
    cylinder('#414b47', x, 1.280, .599, .056, .048, .036);
    cylinder(nickel, x, 1.256, .599, .041, .026, .018);
    pipe(walnut, [[x, 1.282, .614], [x + side * .030, 1.28, .660], [x + side * .10, 1.271, .745]], .014, matte);
    for (const off of [-.040, 0, .040]) cylinder('#343f3b', x + off, 1.431, .716, .011, .011, .014, metal, Math.PI / 2);
  }
  cylinder(brass, mx, 1.434, .717, .043, .043, .018, metal, Math.PI / 2);
  cylinder(porcelain, mx, 1.434, .730, .034, .034, .010, enamel, Math.PI / 2);
  for (let i = 0; i < 9; i++) {
    const angle = (i - 4) * .51;
    place(new BoxGeometry(.0016, .005, .001), '#53635c', mx + .027 * Math.sin(angle),
      1.434 + .027 * Math.cos(angle), .736, matte, 0, 0, -angle);
  }
  pipe('#39423c', [[mx - .003, 1.431, .737], [mx + .016, 1.456, .737]], .0025, matte);
  pipe(nickel, [[mx + .334, 1.367, .604], [mx + .345, 1.298, .633], [mx + .305, 1.190, .654], [mx + .321, 1.154, .654]], .008);
  block(nickel, mx, 1.502, .483, .752, .018, .303, metal, .006);

  const cup = (x: number, y: number, z: number, handleSide: number) => {
    const profile = [[0, 0], [.033, 0], [.041, .009], [.050, .071], [.052, .086], [.048, .089], [.045, .085], [.042, .065], [.030, .019], [0, .019]];
    place(new LatheGeometry(profile.map(([r, h]) => new Vector2(r, h)), 20), porcelain, x, y, z, enamel);
    place(new TorusGeometry(.026, .006, 6, 16), porcelain, x + handleSide * .055, y + .056, z, enamel);
  };
  cylinder(porcelain, mx - .163, 1.091, .615, .066, .056, .010, enamel);
  cup(mx - .163, 1.097, .615, -1);
  cylinder('#55321e', mx - .163, 1.162, .615, .041, .041, .002, matte);
  for (const [x, z] of [[-.208, .46], [-.038, .48], [.145, .49]]) cup(mx + x, 1.511, z, 1);

  const pitcher = [[0, 0], [.049, 0], [.056, .018], [.048, .105], [.044, .134], [.040, .134], [.043, .103], [.050, .021], [0, .013]];
  place(new LatheGeometry(pitcher.map(([r, h]) => new Vector2(r, h)), 20), nickel, -.47, ledge, .57, metal);
  pipe(nickel, [[-.426, 1.027, .57], [-.389, 1.017, .57], [-.391, .973, .57], [-.424, .960, .57]], .0055);

  // Coffee grinder with a tinted bean hopper and a dosing cup beneath the spout.
  const gx = .877;
  block('#303b37', gx, .955, .52, .29, .067, .32, enamel, .013);
  block('#475449', gx, 1.108, .481, .208, .253, .192, enamel, .023);
  cylinder('#53504a', gx, 1.255, .472, .104, .095, .046);
  cylinder('#5e4a3a', gx, 1.350, .472, .125, .065, .148, enamel);
  cylinder('#363d37', gx, 1.431, .472, .137, .123, .018, enamel);
  block(nickel, gx, 1.176, .605, .112, .054, .082, metal, .008);
  cylinder(walnut, gx, 1.029, .617, .047, .043, .079, matte);
  // Two lidded ceramic coffee canisters and a folded linen beside the sink.
  for (const [x, h] of [[1.45, .219], [1.73, .167]]) {
    cylinder('#d9d6bc', x, .92 + h / 2, .475, .088, .083, h, enamel);
    cylinder(walnut, x, .927 + h, .475, .092, .092, .018, matte);
    cylinder(brass, x, .946 + h, .475, .017, .017, .020);
  }
  block('#647b71', -1.86, .927, .55, .301, .014, .207);
  block('#92a399', -1.853, .941, .55, .286, .014, .207);

  // A dark gasket separates the two enamel refrigerator doors.
  const fx = 2.816;
  block('#383d38', fx, .062, .392, .833, .124, .694);
  block('#626b61', fx, 1.035, .405, .907, 1.96, .733, enamel, .038);
  block('#3f4942', fx, 1.024, .757, .883, 1.88, .037);
  block('#d5d8c8', fx, .374, .777, .881, .570, .090, enamel, .031);
  block('#dfe1d2', fx, 1.330, .777, .881, 1.277, .091, enamel, .032);
  for (const [y, h] of [[.442, .253], [1.17, .47]]) {
    for (const sign of [-1, 1]) block('#8c958a', fx - .325, y + sign * (h / 2 - .01), .833, .032, .031, .049, metal, .005);
    block(nickel, fx - .325, y, .852, .034, h, .024, metal, .010);
  }
  for (let i = 0; i < 7; i++) block('#222e29', fx - .147 + i * .048, .086, .750, .025, .022, .012);

  // A printed notice held flat at the top by magnets, curling away from the door at the foot.
  const noticeWidth = .48, noticeHeight = .326, tilt = -.047;
  const noticeMap = swatch(512, ctx => {
    ctx.scale(1, noticeWidth / noticeHeight);
    const h = 512 * noticeHeight / noticeWidth;
    ctx.fillStyle = '#fff2cf'; ctx.fillRect(0, 0, 512, h);
    ctx.strokeStyle = '#9b382c'; ctx.lineWidth = 6; ctx.strokeRect(14, 14, 484, h - 28);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#63241f'; ctx.font = '900 94px Arial, sans-serif'; ctx.fillText('OUT OF', 256, h * .35);
    ctx.font = '900 117px Arial, sans-serif'; ctx.fillText('ORDER', 256, h * .68);
  });
  const paper = new PlaneGeometry(noticeWidth, noticeHeight, 4, 8);
  const pos = paper.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const fromTop = .5 - pos.getY(i) / noticeHeight;
    const across = pos.getX(i) / noticeWidth + .5;
    pos.setZ(i, .015 * fromTop ** 3 * (1 - across * .83));
  }
  paper.computeVertexNormals();
  const notice = new Mesh(paper, new MeshStandardMaterial({ map: noticeMap, roughness: .93 }));
  notice.name = 'Out of order fridge sign';
  notice.position.set(fx + .045, 1.56, .825);
  notice.rotation.z = tilt;
  notice.castShadow = notice.receiveShadow = true;
  kitchen.add(notice);
  for (const dx of [-.19, .19]) {
    const dy = noticeHeight / 2 - .013;
    const x = notice.position.x + dx * Math.cos(tilt) - dy * Math.sin(tilt);
    const y = notice.position.y + dx * Math.sin(tilt) + dy * Math.cos(tilt);
    cylinder('#373b35', x, y, .830, .017, .017, .009, matte, Math.PI / 2);
    cylinder('#aa4937', x, y, .836, .015, .017, .006, enamel, Math.PI / 2);
  }

  const switchX = 1.44, switchY = 1.54;
  block('#594c3d', switchX, switchY, .010, .147, .214, .017, metal, .007);
  block('#c9b587', switchX, switchY, .018, .141, .207, .015, metal, .006);
  block('#383a33', switchX, switchY, .025, .091, .121, .015, matte, .004);
  for (const y of [switchY - .084, switchY + .084]) {
    cylinder('#796849', switchX, y, .028, .006, .006, .005, metal, Math.PI / 2);
    place(new BoxGeometry(.008, .0016, .001), '#4e4637', switchX, y, .031, metal, 0, 0, .4);
  }
  const rocker = new Mesh(new RoundedBoxGeometry(.077, .109, .024, 2, .005),
    new MeshStandardMaterial({ color: '#f2e6c8', roughness: .47 }));
  rocker.name = 'Light switch rocker';
  rocker.position.set(switchX, switchY, .036);
  const locator = new Mesh(new PlaneGeometry(.032, .0055), new MeshBasicMaterial({ color: '#705a39' }));
  locator.position.set(0, .033, .0125);
  rocker.add(locator);
  kitchen.add(rocker);
  const setSwitchOff = (off: boolean) => {
    rocker.rotation.x = off ? .15 : -.15;
    locator.material.color.set(off ? '#f3ad52' : '#705a39');
  };
  setSwitchOff(false);
  // A little finger clearance around the plate lets touch players press it across the counter.
  const lightSwitch = new Mesh(new PlaneGeometry(.23, .29), new MeshBasicMaterial({ visible: false }));
  lightSwitch.name = 'Light switch';
  lightSwitch.position.set(switchX, switchY, .064);
  kitchen.add(lightSwitch);

  for (const [material, shapes] of batches) {
    const mesh = new Mesh(mergeGeometries(shapes)!, material);
    mesh.receiveShadow = mesh.castShadow = true;
    kitchen.add(mesh);
    for (const shape of shapes) shape.dispose();
  }
  return { kitchen, lightSwitch, setSwitchOff };
};
