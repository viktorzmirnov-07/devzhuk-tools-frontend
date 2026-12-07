import {
  AdditiveBlending, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, MathUtils,
  Object3D, PlaneGeometry, ShaderMaterial,
} from 'three';
import { pokerAvatarFlameDurationMs } from '../../model/pokerAvatarFlames';

const duration = pokerAvatarFlameDurationMs / 1000;
const flameCount = 12;
const smokeCount = 5;
const emberCount = 24;
const turn = Math.PI * 2;

// Each card faces the camera at its own point around the seat. The opaque avatar,
// table and furniture still occlude the parts of the effect behind them.
const vertexShader = `
  attribute float seed;
  varying vec2 vUv;
  varying float vSeed;
  void main() {
    vUv = uv;
    vSeed = seed;
    vec4 center = modelViewMatrix * instanceMatrix[3];
    vec3 up = normalize(modelViewMatrix[1].xyz);
    vec3 right = normalize(vec3(up.y + 0.0001, -up.x, 0.0));
    center.xyz += right * position.x * length(instanceMatrix[0].xyz)
      + up * position.y * length(instanceMatrix[1].xyz);
    gl_Position = projectionMatrix * center;
  }`;

const noiseShader = `
  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
  }
  float turbulence(vec2 p) {
    return noise(p) * 0.58 + noise(p * 2.14) * 0.28 + noise(p * 4.33) * 0.14;
  }`;

const flameShader = `
  ${noiseShader}
  void main() {
    float x = vUv.x * 2.0 - 1.0;
    float y = vUv.y;
    vec2 flow = vec2(x * 2.1 + vSeed, y * 4.0 - phase * 4.6);
    float eddies = turbulence(flow);
    float curl = (noise(vec2(y * 4.1 - phase * 2.8, vSeed)) - 0.5) * (0.20 + y);
    float taper = 0.67 * pow(1.0 - y, 0.85) + 0.07;
    float edge = taper - abs(x - curl) + (eddies - 0.52) * (0.26 + y * 0.67);
    float tip = (0.93 - y) * 2.3 + (eddies - 0.53) * 0.85;
    float shape = min(edge, tip);
    float base = smoothstep(0.0, 0.20, y);
    float flame = smoothstep(-0.04, 0.15, shape);
    float halo = smoothstep(-0.25, 0.10, shape) * 0.22;
    float heat = clamp(shape * 1.8 + eddies * 0.48 - y * 0.37, 0.0, 1.0);
    vec3 color = mix(vec3(0.84, 0.018, 0.003), vec3(1.0, 0.24, 0.016), smoothstep(0.0, 0.44, heat));
    color = mix(color, vec3(1.0, 0.76, 0.24), smoothstep(0.36, 0.80, heat));
    color = mix(color, vec3(1.0, 0.97, 0.71), smoothstep(0.76, 1.0, heat) * 0.94);
    gl_FragColor = vec4(color, max(halo, flame * 0.9) * base * fade);
    #include <colorspace_fragment>
  }`;

const smokeShader = `
  ${noiseShader}
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float clouds = turbulence(p * 2.25 + vec2(vSeed, -phase * 0.8));
    float wisps = smoothstep(0.20, 0.70, clouds) * (1.0 - smoothstep(0.03, 0.97, length(p)));
    gl_FragColor = vec4(vec3(0.12, 0.092, 0.075), wisps * fade * 0.39);
    #include <colorspace_fragment>
  }`;

const emberShader = `
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float halo = 1.0 - smoothstep(0.15, 1.0, length(p));
    float core = 1.0 - smoothstep(0.04, 0.43, length(vec2(p.x * 2.0, p.y)));
    vec3 color = mix(vec3(1.0, 0.15, 0.012), vec3(1.0, 0.84, 0.36), core);
    gl_FragColor = vec4(color, (halo * 0.34 + core * 0.65) * fade);
    #include <colorspace_fragment>
  }`;

export const createPokerAvatarFlames = () => {
  const group = new Group();
  group.name = 'Poker avatar flames';
  group.visible = false;

  const card = new PlaneGeometry(1, 1);
  card.setAttribute('seed', new InstancedBufferAttribute(
    Float32Array.from({ length: emberCount }, (_, index) => index * 7.137), 1,
  ));
  const phase = { value: 0 };
  const fade = { value: 0 };
  const smokeFade = { value: 0 };
  const plume = (count: number, shader: string, opacity: typeof fade, order: number, additive = false) => {
    const material = new ShaderMaterial({
      uniforms: { phase, fade: opacity },
      vertexShader,
      fragmentShader: `uniform float phase; uniform float fade; varying vec2 vUv; varying float vSeed; ${shader}`,
      transparent: true, depthWrite: false, toneMapped: false,
      ...(additive ? { blending: AdditiveBlending } : {}),
    });
    const mesh = new InstancedMesh(card, material, count);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    // The room's object picker should see through the cosmetic particles.
    mesh.raycast = () => {};
    group.add(mesh);
    return mesh;
  };

  const smoke = plume(smokeCount, smokeShader, smokeFade, 0);
  const flames = plume(flameCount, flameShader, fade, 1);
  const embers = plume(emberCount, emberShader, fade, 2, true);
  const meshes = [smoke, flames, embers];
  const pose = new Object3D();
  let age = 0;
  let drawnPhase = -1;
  const stop = () => { group.visible = false; };

  const place = (
    mesh: InstancedMesh, index: number, angle: number, radiusX: number, radiusZ: number,
    height: number, width: number, length: number,
  ) => {
    pose.position.set(Math.cos(angle) * radiusX, height, Math.sin(angle) * radiusZ);
    pose.scale.set(width, length, 1);
    pose.updateMatrix();
    mesh.setMatrixAt(index, pose.matrix);
  };

  const update = (deltaSeconds: number, animate = true) => {
    if (!group.visible) return false;
    age += Math.max(0, deltaSeconds);
    if (age >= duration) {
      stop();
      return false;
    }

    phase.value = animate ? age : .83;
    fade.value = animate
      ? MathUtils.smoothstep(age, 0, .22) * (1 - MathUtils.smoothstep(age, duration - .81, duration))
      : 1;
    smokeFade.value = animate
      ? MathUtils.smoothstep(age, .18, .65) * (1 - MathUtils.smoothstep(age, duration - .46, duration))
      : .77;
    if (drawnPhase === phase.value) return true;
    drawnPhase = phase.value;
    for (let index = 0; index < flameCount; index++) {
      const angle = index * turn / flameCount;
      const flicker = Math.sin(phase.value * 6.8 + index * 2.34);
      const pulse = Math.sin(phase.value * 10.3 + index * 4.41);
      // Taller tongues sit to either side of the head, leaving its silhouette readable.
      const length = .40 + .26 * Math.abs(Math.cos(angle)) + flicker * .055 + pulse * .03;
      const base = .72 + (index % 3) * .032;
      place(flames, index, angle, .26, .20, base + length * .47,
        .30 + (index % 3) * .026 + pulse * .02, length);
    }
    for (let index = 0; index < smokeCount; index++) {
      const rise = (phase.value * .46 + index / smokeCount) % 1;
      const size = Math.sin(rise * Math.PI) * (.18 + rise * .28);
      place(smoke, index, index * 2.4 + rise, .18 + rise * .24, .19 + rise * .17,
        1.19 + rise * .57, size * .91, size);
    }
    for (let index = 0; index < emberCount; index++) {
      const speed = .58 + (index % 5) * .14;
      const rise = (phase.value * speed + index / emberCount) % 1;
      const radius = .24 + rise * .22;
      const size = (.018 + (index % 4) * .006) * Math.sin(rise * Math.PI);
      place(embers, index, index * 2.4 + rise * 1.5, radius, radius * .8,
        .86 + rise * (.70 + (index % 3) * .10), size, size * (1.35 + speed * .74));
    }
    for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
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
      for (const mesh of meshes) {
        mesh.dispose();
        mesh.material.dispose();
      }
      card.dispose();
    },
  };
};
