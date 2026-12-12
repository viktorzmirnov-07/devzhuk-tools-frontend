import {
  Color, Group, LatheGeometry, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, SpotLight, Vector2,
  type Scene,
} from 'three';
import { scoreboardLampY, scoreboardZ } from '../props/pokerScoreboardCase';
import { pendantRailY } from './pokerEnvironment';
import { baseTableHalfWidth, feltHeight } from './pokerFurniture';

const drop = .43;
const turned = (profile: number[][]) =>
  new LatheGeometry(profile.map(([radius, height]) => new Vector2(radius, height)), 32);

export const makePendantLights = (scene: Scene, ceiling: Group) => {
  const fixture = new Group();
  fixture.name = 'Ceiling pendant';
  const brass = new MeshStandardMaterial({ color: 0xe2b36c, metalness: .60, roughness: .31 });
  const enamel = new MeshStandardMaterial({ color: 0x194439, metalness: .25, roughness: .24 });
  const bulbColor = new Color(0xffe1b5);
  const opalGlass = new MeshBasicMaterial({ color: bulbColor, toneMapped: false });
  const hardware = turned([[.226, -.404], [.249, -.404], [.255, -.398], [.255, -.386], [.239, -.384],
    [.041, -.262], [.055, -.26], [.055, -.247], [.033, -.244], [.033, -.222], [.012, -.215],
    [.012, -.058], [.033, -.053], [.034, -.04], [.07, -.027], [.078, -.016], [.078, 0]]);
  const shade = turned([[.243, -.389], [.245, -.38], [.22, -.373], [.166, -.352],
    [.124, -.328], [.090, -.291], [.067, -.27], [.044, -.255]]);
  const diffuser = turned([[0, -drop], [.10, -.427], [.19, -.415], [.23, -.401]]);
  fixture.add(new Mesh(hardware, brass), new Mesh(shade, enamel), new Mesh(diffuser, opalGlass));

  // Keep the sources in the room when orbiting above the cutaway ceiling.
  const lamps = [-1, 1].map(side => {
    const pendant = fixture.clone();
    ceiling.add(pendant);
    const light = new SpotLight(0xffc283, 8, 5, 1.10, .82, 2);
    scene.add(light, light.target);
    return { side, pendant, light };
  });
  const centre = new SpotLight(0xffe6c1, 3.2, 4.2, 1.02, .87, 2);
  centre.position.set(0, scoreboardLampY - .01, scoreboardZ);
  centre.target.position.set(0, feltHeight, .18);
  scene.add(centre, centre.target);

  const fit = (halfWidth: number) => {
    const extension = MathUtils.smoothstep(halfWidth, 1.5, 5);
    const spacing = Math.max(.74, halfWidth * .6);
    centre.angle = MathUtils.lerp(1.02, 1.31, extension);
    for (const { side, pendant, light } of lamps) {
      pendant.position.set(side * spacing, pendantRailY, 0);
      light.position.copy(pendant.position);
      light.position.y -= drop + .01;
      light.target.position.set(side * halfWidth * .54, feltHeight, 0);
      light.angle = MathUtils.lerp(1.10, 1.36, extension);
    }
  };
  fit(baseTableHalfWidth);
  return {
    fit,
    setIntensity(level: number) {
      for (const { light } of lamps) light.intensity = 8 * level;
      centre.intensity = 3.2 * level;
      opalGlass.color.setHex(0x72685b).lerp(bulbColor, Math.min(1, level * 1.35));
    },
  };
};
