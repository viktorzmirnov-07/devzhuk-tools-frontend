import {
  BoxGeometry, BufferGeometry, Color, Float32BufferAttribute, Group, LatheGeometry, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Vector2,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { dealerZ, floorHeight } from '../environment/pokerFurniture';

export const scoreboardZ = dealerZ - .40;
export const scoreboardTop = floorHeight + 2.61;
const caseY = scoreboardTop - .245;
const lensDrop = .267;
export const scoreboardLampY = caseY - lensDrop;
export const scoreboardWidth = 1.27;
const body = scoreboardWidth / 2 - .025;
const corner = .081;
const brass = '#edbb71', bronze = '#a86d36', green = '#143a32', dark = '#0b211f';

// Successive chamfered rings form the cabinet, its stepped cornice and the
// inset lid. Each band has its own normals so the brass catches the light.
const jacket = () => {
  const positions: number[] = [], colors: number[] = [];
  const ring = (radius: number, y: number) => {
    const b = radius * (1 - corner / body);
    return [[-b, y, radius], [b, y, radius], [radius, y, b], [radius, y, -b],
      [b, y, -radius], [-b, y, -radius], [-radius, y, -b], [-radius, y, b]];
  };
  let previous = ring(0, -.207);
  const band = (radius: number, y: number, tint: string) => {
    const current = ring(radius, y);
    const color = new Color(tint).toArray();
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      positions.push(...previous[i], ...previous[j], ...current[j], ...previous[i], ...current[j], ...current[i]);
      for (let n = 0; n < 6; n++) colors.push(...color);
    }
    previous = current;
  };
  band(.54, -.207, dark);
  band(.55, -.207, bronze);
  band(.595, -.207, green);
  band(.622, -.201, bronze);
  band(.628, -.192, brass);
  band(.628, -.181, bronze);
  band(body, -.174, brass);
  band(body, .174, dark);
  band(.635, .18, bronze);
  band(.635, .19, brass);
  band(.626, .203, bronze);
  band(.604, .205, brass);
  band(.575, .231, green);
  band(.57, .234, brass);
  band(.51, .234, dark);
  band(.49, .245, green);
  band(0, .245, green);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
};

const turned = (profile: number[][], segments = 32) =>
  new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), segments);

export const createScoreboardCase = (ceilingY: number) => {
  const board = new Group();
  board.name = 'Overhead scoreboard';
  board.position.set(0, caseY, scoreboardZ);
  const metal = new MeshStandardMaterial({ vertexColors: true, metalness: .48, roughness: .32 });
  const stock: BufferGeometry[] = [jacket()];
  const add = (geometry: BufferGeometry, tint: string) => {
    const part = geometry.toNonIndexed();
    geometry.dispose();
    part.deleteAttribute('uv');
    const color = new Color(tint);
    const rgb = new Float32Array(part.attributes.position.count * 3);
    for (let i = 0; i < rgb.length; i += 3) color.toArray(rgb, i);
    part.setAttribute('color', new Float32BufferAttribute(rgb, 3));
    stock.push(part);
  };
  const assemble = (name: string) => {
    const mesh = new Mesh(mergeGeometries(stock)!, metal);
    for (const piece of stock) piece.dispose();
    stock.length = 0;
    mesh.name = name;
    mesh.receiveShadow = true;
    board.add(mesh);
    return mesh;
  };
  const panels: PlaneGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const angle = i * Math.PI / 2;
    panels.push(new PlaneGeometry(2 * (body - corner) - .012, .346)
      .translate(0, 0, body + .001).rotateY(angle));
    const distance = (2 * body - corner) / Math.SQRT2;
    for (const x of [-.043, 0, .043]) {
      const central = x === 0;
      add(new BoxGeometry(central ? .025 : .009, .353, .008)
        .translate(x, 0, distance).rotateY(angle + Math.PI / 4), central ? bronze : brass);
    }
  }
  // Stepped canopy, a brass bezel, and a shallow opal lens below the case.
  add(turned([[.225, .245], [.215, .255], [.153, .255], [.128, .268], [0, .268]]), bronze);
  add(turned([[.174, .254], [.174, .261], [.119, .263], [.094, .281], [0, .281]]), brass);
  add(turned([[.365, -.215], [.385, -.226], [.413, -.226], [.438, -.206]], 48), bronze);
  add(turned([[.38, -.225], [.382, -.232], [.417, -.232], [.42, -.222]], 48), brass);
  const cabinet = assemble('Enamel case and brass trim');
  const anchor = ceilingY - board.position.y;
  add(turned([[.084, .28], [.07, .313], [.042, .316], [.042, .335], [.022, .34],
    [.022, anchor - .125], [.056, anchor - .116], [.058, anchor - .099], [.145, anchor - .082],
    [.145, anchor - .067], [.123, anchor - .063], [.123, anchor], [0, anchor]]), brass);
  const suspension = assemble('Ceiling mount');
  const glass = new MeshBasicMaterial({ color: '#ffe1b5', toneMapped: false });
  const lens = new Mesh(turned([[0, -lensDrop], [.16, -.264], [.29, -.25], [.38, -.226], [.39, -.22]], 48), glass);
  lens.name = 'Opal downlight';
  board.add(lens);
  const screens = mergeGeometries(panels)!;
  for (const panel of panels) panel.dispose();
  const lit = new Color('#ffe1b5');
  return {
    board, screens, suspension,
    setLamp(level: number) { glass.color.setHex(0x736d62).lerp(lit, level); },
    dispose() {
      board.removeFromParent();
      cabinet.geometry.dispose();
      suspension.geometry.dispose();
      lens.geometry.dispose();
      screens.dispose();
      metal.dispose();
      glass.dispose();
    },
  };
};
