import { MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, TextureLoader } from 'three';
import finishUrl from '../../assets/textures/pokerJoineryFinishes.webp';
import plasterUrl from '../../assets/textures/pokerLimewash.webp';

export const roomFinish = { wood: 0, linen: 1, glass: 2, hardware: 3, mount: 4 } as const;

// The room trim is instanced. Each board gets grain at the same physical scale
// and along its long axis, even when a table extension changes the wall length.
export const createJoineryMaterial = (ready: () => void) => {
  const atlas = new TextureLoader().load(finishUrl, ready);
  atlas.colorSpace = SRGBColorSpace;
  atlas.anisotropy = 8;
  const material = new MeshStandardMaterial({ map: atlas, roughness: .66 });
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `
      #include <common>
      attribute float finishIndex;
      flat varying float vFinish;
    `).replace('#include <uv_vertex>', `
      #include <uv_vertex>
      vec3 size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
      vec3 board = size * position;
      vec2 plane = abs(normal.y) > .5 ? board.xz : abs(normal.x) > .5 ? board.zy : board.xy;
      vec2 span = abs(normal.y) > .5 ? size.xz : abs(normal.x) > .5 ? size.zy : size.xy;
      vFinish = finishIndex;
      if (vFinish < .5) {
        vMapUv = (span.x >= span.y ? plane : plane.yx) / vec2(.94, .48);
        vMapUv += vec2(.197, .323) * float(gl_InstanceID);
      } else {
        vMapUv = plane / (vFinish < 1.5 ? .21 : vFinish < 2.5 ? .18 : .32);
      }
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
      #include <common>
      flat varying float vFinish;
    `).replace('#include <map_fragment>', `
      float tile = min(vFinish, 3.);
      vec2 corner = vec2(mod(tile, 2.), floor(tile * .5));
      vec2 tileUv = (corner + mix(vec2(.002), vec2(.998), fract(vMapUv))) * .5;
      // Explicit unwrapped derivatives keep the repeating boards sharp at a tile boundary.
      vec3 detail = textureGrad(map, tileUv, dFdx(vMapUv) * .5, dFdy(vMapUv) * .5).rgb;
      diffuseColor.rgb *= vFinish > 3.5 ? vec3(1.) : vec3(.33) + detail * .96;
    `).replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor = vFinish < .5 ? .43 + .17 * (1. - detail.r) :
        vFinish < 1.5 ? .93 : vFinish < 2.5 ? .24 : vFinish < 3.5 ? .34 : .89;
    `).replace('#include <metalnessmap_fragment>', `
      #include <metalnessmap_fragment>
      metalnessFactor = (vFinish > 2.5 && vFinish < 3.5) ? .64 : .0;
    `);
  };
  return material;
};

export const createWallPlaster = (ready: () => void) => {
  const map = new TextureLoader().load(plasterUrl, ready);
  map.colorSpace = SRGBColorSpace;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.anisotropy = 8;
  return new MeshStandardMaterial({ color: '#e0d3bb', map, bumpMap: map, bumpScale: .0024, roughness: .94 });
};
