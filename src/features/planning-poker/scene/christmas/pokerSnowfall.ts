import {
  InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial,
  type Sphere, type Vector2, type Vector3,
} from 'three';
import type { ChristmasClock } from './pokerChristmas';

// A single batch of camera-facing flakes, in metres on the far side of
// the glass. The window cleaner and buildings can occlude them normally.
export const makeSnowfall = (eye: Vector3, halfSize: Vector2, bounds: Sphere, clock: ChristmasClock) => {
  const count = 1600;
  const seeds = new Float32Array(count * 4);
  let seed = 25012;
  for (let i = 0; i < seeds.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    seeds[i] = seed / 4294967296;
  }
  const geometry = new InstancedBufferGeometry();
  const quad = new PlaneGeometry(2, 2);
  geometry.setAttribute('position', quad.attributes.position);
  geometry.setIndex(quad.index);
  geometry.setAttribute('seed', new InstancedBufferAttribute(seeds, 4));
  geometry.instanceCount = count;
  geometry.boundingSphere = bounds.clone();
  const material = new ShaderMaterial({
    uniforms: { eye: { value: eye }, halfSize: { value: halfSize }, seconds: clock },
    transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: `
      attribute vec4 seed;
      uniform float seconds;
      varying vec3 point;
      varying vec2 disc;
      varying float opacity;
      void main() {
        float depth = .14 + 5.2 * seed.z * seed.z;
        vec2 field = vec2(6.,3.8) + depth * vec2(1.95,1.65);
        float t = seconds * (.65 + seed.w) + seed.x * 41.;
        vec2 drift = vec2(.16 * sin(t) + .09 * seconds, -seconds * (.24 + seed.w * .43));
        vec2 centre = (fract(seed.xy + drift / field) - .5) * field;
        float radius = .008 + .020 * seed.w * seed.w;
        mat3 basis = mat3(modelViewMatrix);
        point = vec3(centre,-depth) + position * basis * (radius / length(basis[0]));
        disc = position.xy;
        opacity = (.58 + seed.w * .4) * (1. - .085 * depth);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(point,1.);
      }`,
    fragmentShader: `
      uniform vec3 eye;
      uniform vec2 halfSize;
      varying vec3 point;
      varying vec2 disc;
      varying float opacity;
      void main() {
        vec3 ray = point - eye;
        if (eye.z <= 0. || ray.z >= 0.) discard;
        vec2 atGlass = eye.xy - ray.xy * (eye.z / ray.z);
        if (any(greaterThan(abs(atGlass), halfSize))) discard;
        float alpha = 1. - smoothstep(.12,1.,dot(disc,disc));
        gl_FragColor = vec4(.91,.96,1.,alpha * opacity);
        #include <colorspace_fragment>
      }`,
  });
  const flakes = new Mesh(geometry, material);
  flakes.name = 'Snow outside the window';
  flakes.raycast = () => {};
  return flakes;
};
