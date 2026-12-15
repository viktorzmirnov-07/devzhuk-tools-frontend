import {
  BufferGeometry, CylinderGeometry, Float32BufferAttribute, Mesh, PointLight, ShaderMaterial,
} from 'three';
import { Trimmings } from './pokerTrimmings';
import type { ChristmasClock } from './pokerChristmas';

// Each flame is a tapering series of rings set among the logs. Sway and
// stretch the tips on the GPU, keeping the base seated in the grate.
const fire = (clock: ChristmasClock) => {
  const positions: number[] = [], detail: number[] = [], indices: number[] = [];
  for (let i = 0; i < 24; i++) {
    const phase = i * 2.4;
    const row = Math.floor(i / 8);
    const x = ((i % 8) - 3.5) * .10 + Math.sin(phase) * .035;
    const height = (.32 + .17 * Math.cos(phase) + .10 * (1 - Math.abs(x) * 2)) * (1 - row * .21);
    const rings = 7, sides = 7;
    for (let j = 0; j <= rings; j++) {
      const t = j / rings;
      const radius = (.075 + .021 * Math.sin(phase)) * (1 - t) ** .78;
      const start = positions.length / 3;
      for (let k = 0; k < sides; k++) {
        const angle = k * 2 * Math.PI / sides;
        positions.push(x + Math.sin(angle) * radius, .208 + t * height, .214 + row * .048 + Math.cos(angle) * radius * .59);
        detail.push(t, phase, row);
        if (j === rings) continue;
        const a = start + k, b = start + (k + 1) % sides;
        indices.push(a, b, a + sides, b, b + sides, a + sides);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('flame', new Float32BufferAttribute(detail, 3));
  geometry.setIndex(indices);
  const material = new ShaderMaterial({
    uniforms: { seconds: clock }, toneMapped: false,
    vertexShader: `
      attribute vec3 flame;
      uniform float seconds;
      varying float heat;
      void main() {
        vec3 p = position;
        float t = flame.x;
        float wave = seconds * 3.3 + flame.y;
        p.x += .046 * t * sin(wave - t * 6.) + .035 * t * t * sin(wave * .65);
        p.y += t * (.035 * cos(wave * 1.6) + .049 * sin(wave));
        heat = (1.-t) * .65 + flame.z * .22 + .06 * cos(wave);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
      }`,
    fragmentShader: `
      varying float heat;
      void main() {
        vec3 amber = mix(vec3(1.,.044,.002),vec3(1.,.44,.009),smoothstep(.0,.58,heat));
        gl_FragColor = vec4(mix(amber,vec3(1.,.96,.52),smoothstep(.42,1.,heat)),1.);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'Flames in the grate';
  return mesh;
};

export const makeFireplace = (clock: ChristmasClock) => {
  const trim = new Trimmings();
  const green = '#183e38', moulding = '#2a5246', bronze = '#a86d37', brass = '#dba258', iron = '#292626';
  // The library's lower shelf doubles as the mantel. Keep the firebox
  // recessed behind the bronze surround, clear of the moving book above.
  trim.box([0,.53,.13], [1.55,.98,.063], '#29151a');
  trim.box([0,.062,.325], [1.94,.124,.65], '#382624');
  trim.box([0,.125,.33], [1.98,.036,.66], green);
  trim.box([0,.101,.649], [1.89,.015,.008], brass);
  for (let row = 0; row < 7; row++) for (let j = -3; j <= 3; j++) {
    const x = .21 * j + .105 * (row % 2);
    trim.box([x, .201 + row * .117, .168], [.20,.106,.025], (row + j) % 3 ? '#45231d' : '#663026');
  }
  trim.box([0,1.13,.224], [1.75,.367,.35], green);
  trim.box([0,1.311,.219], [1.825,.07,.429], moulding);
  trim.box([0,1.265,.41], [1.80,.016,.022], brass);
  trim.box([0,.948,.327], [1.34,.054,.154], bronze);
  trim.box([0,.977,.406], [1.33,.012,.013], brass);
  for (const side of [-1, 1]) {
    const x = side * .703;
    trim.box([x,.57,.248], [.384,.88,.31], green);
    trim.box([x,.177,.261], [.418,.085,.35], moulding);
    trim.box([x,.997,.261], [.418,.097,.35], moulding);
    trim.box([x,.934,.307], [.39,.022,.245], brass);
    trim.box([side * .522,.531,.411], [.041,.782,.017], bronze);
    for (let i = -1; i <= 1; i++)
      trim.box([x + i * .074,.568,.410], [.035,.693,.02], moulding);
    trim.box([side * .489,.266,.380], [.026,.267,.035], iron);
    trim.bead([side * .489,.399,.380], .031, brass);
  }
  const log = new CylinderGeometry(.066, .068, .70, 9);
  trim.shape(log, '#512718', [-.064,.22,.326], [1,1,1], [0,.088,1.41]);
  trim.shape(log, '#3e1b14', [.068,.249,.308], [1,1,1], [0,-.113,1.76]);
  log.dispose();
  for (let i = -4; i <= 4; i++) {
    trim.box([i * .104,.236,.402], [.016,.168,.025], iron);
    trim.light([i * .104,.235,.357], .044, '#ff5208');
  }
  for (const y of [.18,.303]) trim.box([0,y,.405], [1,.023,.033], iron);
  const hearth = trim.assemble('Christmas fireplace', clock, .64);
  hearth.position.x = -1.70;
  const glow = new PointLight(0xff7128, 1.65, 2.6, 2);
  glow.position.set(0,.52,.55);
  hearth.add(fire(clock), glow);
  return { hearth, glow };
};
