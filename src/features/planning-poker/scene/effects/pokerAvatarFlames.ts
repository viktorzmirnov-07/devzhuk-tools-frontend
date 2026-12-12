import {
  AdditiveBlending, DataTexture, Group, InstancedMesh, LinearFilter,
  Mesh, PlaneGeometry, RedFormat, RepeatWrapping, ShaderMaterial,
} from 'three';
import { pokerAvatarFlameDurationMs } from '../../model/pokerAvatarFlames';
import { deskHeight } from '../environment/pokerFurniture';

const duration = pokerAvatarFlameDurationMs / 1000;
const tileSize = 128;

// Reuse a deterministic tile across the whole plume. Four filtered samples let
// the tongues curl and break up without running a noise generator per pixel.
const noiseTile = () => {
  const bytes = new Uint8Array(tileSize ** 2);
  let seed = 43;
  for (let i = 0; i < bytes.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    bytes[i] = seed >>> 24;
  }
  const tile = new DataTexture(bytes, tileSize, tileSize, RedFormat);
  tile.minFilter = tile.magFilter = LinearFilter;
  tile.wrapS = tile.wrapT = RepeatWrapping;
  tile.needsUpdate = true;
  return tile;
};

// All motion comes from the same clock, including for a player who joins late.
// The quad faces the camera but retains world up, so the fire hugs the seat
// when looking down from the overhead camera.
const vertexShader = (particle: string) => `
  uniform float phase, heat;
  varying vec2 vUv;
  varying float seed;
  void main() {
    vUv = uv;
    float id = float(gl_InstanceID);
    seed = id * 7.137;
    vec3 anchor;
    vec2 size;
    ${particle}
    vec4 center = modelViewMatrix * vec4(anchor, 1.);
    // Keep near-plane particles out of the player's own first-person view.
    size *= smoothstep(.20, .52, -center.z);
    vec3 up = normalize(modelViewMatrix[1].xyz);
    vec3 right = normalize(vec3(up.y + .0001, -up.x, 0.));
    center.xyz += right * position.x * size.x + up * position.y * size.y;
    gl_Position = projectionMatrix * center;
  }`;

const tongueCount = 14;
const tongues = `
  float angle = id * (6.283185 / ${tongueCount}.);
  vec2 ring = vec2(cos(angle), sin(angle));
  // A low front and the longest tongues behind the shoulders keep eyes clear.
  float shoulder = abs(ring.x);
  float surge = .10 * sin(phase * 5.2 + seed) + .065 * sin(phase * 8.6 - seed * 1.7);
  float tall = .43 + .30 * shoulder - .15 * ring.y + surge;
  size = vec2(.23 + .064 * shoulder + .04 * sin(seed + phase * 4.), tall) * vec2(.7 + .3 * heat, heat);
  float base = .66 + .043 * mod(id, 3.) + .02 * sin(phase * 6. + seed);
  // Clear the elbows on the way round the seat. Front tips rise between the arms.
  float front = smoothstep(.5, .76, ring.y);
  float x = ring.x * mix(.31, .155, front);
  float z = ring.y * .18 - .045 + .12 * front;
  anchor = vec3(x, base + .5 * size.y, z);
`;

const fireShader = `
  uniform sampler2D field;

  float noise(vec2 p) {
    vec2 f = fract(p);
    return texture2D(field, (floor(p) + f * f * (3. - 2. * f) + .5) / ${tileSize}.).r - .5;
  }

  void main() {
    float x = 2. * vUv.x - 1.;
    float y = vUv.y;
    float speed = phase * (2.12 + .48 * sin(seed));
    // Broad bends lead the lifted tips, finer eddies tear off the edges.
    float curl = noise(vec2(seed, 3. * y - speed));
    float lean = sin(phase * 3. - y * 4.) * y * .16;
    float u = x - lean - curl * (.18 + .92 * y);
    vec2 flow = vec2(u * 1.6 + seed, 3.8 * y - 1.55 * speed);
    float eddies = noise(flow) + .50 * noise(flow * 2.3) + .19 * noise(flow * 5.4);
    float taper = .76 - 1.02 * y;
    float shape = taper - abs(u) + eddies * (.36 + .60 * y);
    float edge = clamp(fwidth(shape), .018, .10);
    float flame = smoothstep(-edge, .05 + edge, shape);
    float haze = .22 * smoothstep(-.4, .06, shape);
    float hot = shape + .12 * eddies - .08 * y;
    vec3 color = mix(vec3(1., .014, .001), vec3(1., .23, .008), smoothstep(.015, .18, hot));
    color = mix(color, vec3(1., .63, .035), smoothstep(.20, .33, hot));
    color = mix(color, vec3(1., .96, .54), smoothstep(.38, .56, hot));
    float profile = smoothstep(.015, .27, y + .1 * eddies)
      * (1. - smoothstep(.85, 1., max(abs(x), y)));
    gl_FragColor = vec4(color, (.58 * flame + haze) * profile * heat);
    #include <colorspace_fragment>
  }`;

const sparks = `
  float rise = fract(id * .618 + phase * (.62 + .14 * mod(id, 5.)));
  float angle = id * 2.4 + rise * .75 + .25 * sin(seed + phase * 6.);
  float radius = .22 + rise * (.23 + .11 * sin(seed));
  float width = (.017 + mod(id, 4.) * .008) * sin(3.14159 * rise);
  size = vec2(width, width * (1.4 + .6 * cos(seed + phase * 11.)));
  anchor = vec3(cos(angle) * radius, .83 + rise * (.63 + mod(id, 3.) * .14), sin(angle) * radius * .85);
`;

const sparkShader = `
  void main() {
    vec2 p = vUv * 2. - 1.;
    p.x += .33 * p.y * sin(phase * 7. + seed);
    float halo = 1. - smoothstep(.05, 1., length(p));
    float core = 1. - smoothstep(.09, .55, length(p * vec2(1.7, 1.)));
    gl_FragColor = vec4(mix(vec3(1., .09, .002), vec3(1., .83, .31), core), (.43 * halo + core) * heat);
    #include <colorspace_fragment>
  }`;

// Local warmth without another dynamic light or a shadow map refresh.
const glow = `
  float angle = 1.5708 * id + .7854;
  anchor = vec3(.26 * cos(angle), .89 + .09 * heat, .30 * sin(angle) + .035);
  size = vec2(.75, .93) * (.93 + .07 * sin(seed + phase * 6.));
`;

const glowShader = `
  void main() {
    vec2 p = 2. * vUv - 1.;
    float light = max(0., 1. - dot(p, p));
    float flicker = .22 + .042 * sin(phase * 8. + seed) + .026 * sin(phase * 13. - seed);
    gl_FragColor = vec4(1., .125, .008, light * light * flicker * heat);
    #include <colorspace_fragment>
  }`;

export const createPokerAvatarFlames = () => {
  const group = new Group();
  group.name = 'Poker avatar flames';
  group.visible = false;

  const card = new PlaneGeometry(1, 1);
  const phase = { value: 0 };
  const heat = { value: 0 };
  const field = { value: noiseTile() };
  const plume = (count: number, particle: string, shader: string, order: number) => {
    const material = new ShaderMaterial({
      uniforms: { phase, heat, field },
      vertexShader: vertexShader(particle),
      fragmentShader: `
        uniform float phase, heat;
        varying vec2 vUv;
        varying float seed;
        ${shader}`,
      transparent: true, depthWrite: false, toneMapped: false,
      ...(order > 1 ? { blending: AdditiveBlending } : {}),
    });
    const mesh = new InstancedMesh(card, material, count);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    mesh.raycast = () => {};
    group.add(mesh);
    return mesh;
  };

  const meshes = [
    plume(tongueCount, tongues, fireShader, 1),
    plume(4, glow, glowShader, 2),
    plume(38, sparks, sparkShader, 3),
  ];

  const reflection = new Mesh(new PlaneGeometry(.78, .54), new ShaderMaterial({
    uniforms: { phase, heat }, transparent: true, depthWrite: false, toneMapped: false,
    blending: AdditiveBlending,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform float phase, heat;
      varying vec2 vUv;
      void main() {
        vec2 p = 2. * vUv - 1.;
        float warmth = .27 + .05 * sin(phase * 9.) + .04 * sin(phase * 14.);
        float edge = 1. - smoothstep(.0, 1., dot(p,p));
        gl_FragColor = vec4(1., .14, .01, warmth * heat * edge);
        #include <colorspace_fragment>
      }`,
  }));
  reflection.rotation.x = -Math.PI / 2;
  reflection.position.set(0, deskHeight + .00045, .45);
  reflection.raycast = () => {};
  group.add(reflection);

  let age = 0;
  const stop = () => { group.visible = false; };
  const update = (deltaSeconds: number, animate = true) => {
    if (!group.visible) return false;
    age += Math.max(0, deltaSeconds);
    if (age >= duration) {
      stop();
      return false;
    }

    phase.value = animate ? age : .83;
    heat.value = animate ? Math.min(1, age / .30, (duration - age) / 1.05) : 1;
    return true;
  };

  return {
    group,
    start(elapsedSeconds = 0) {
      age = Math.max(0, elapsedSeconds);
      group.visible = true;
      update(0);
    },
    update,
    stop,
    dispose() {
      stop();
      group.removeFromParent();
      reflection.geometry.dispose();
      reflection.material.dispose();
      for (const mesh of meshes) {
        mesh.dispose();
        mesh.material.dispose();
      }
      card.dispose();
      field.value.dispose();
    },
  };
};
