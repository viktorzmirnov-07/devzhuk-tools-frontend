import { CanvasTexture, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, TextureLoader, Vector2 } from 'three';
import finishUrl from '../../assets/textures/pokerJoineryFinishes.webp';
import plasterUrl from '../../assets/textures/pokerLimewash.webp';
import parquetColor from '../../assets/textures/pokerParquetColor.webp';
import parquetNormal from '../../assets/textures/pokerParquetNormal.webp';
import parquetRoughness from '../../assets/textures/pokerParquetRoughness.webp';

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
        vMapUv = (span.x >= span.y ? plane : plane.yx) / vec2(1.18, .38);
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
      // Bring out the cathedral grain in dark walnut without boosting the brass or glass.
      diffuseColor.rgb *= vFinish < .5 ? vec3(.14) + detail * 1.22 :
        vFinish > 3.5 ? vec3(1.) : vec3(.33) + detail * .96;
    `).replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor = vFinish < .5 ? .34 + .22 * (1. - detail.r) :
        vFinish < 1.5 ? .93 : vFinish < 2.5 ? .28 : vFinish < 3.5 ? .32 : .89;
    `).replace('#include <metalnessmap_fragment>', `
      #include <metalnessmap_fragment>
      metalnessFactor = (vFinish > 2.5 && vFinish < 3.5) ? .64 : .0;
    `);
  };
  return material;
};

// Each scallop nests between the two fans below. Bake the print once so distant
// linework fades into the paper's base colour through normal texture mipmaps.
export const clubWallpaper = (width: number, height: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const pi = Math.PI;
  ctx.fillStyle = '#294f4b';
  ctx.fillRect(0, 0, 256, 256);
  for (let row = 0; row <= 4; row++) {
    for (let column = 0; column <= 2; column++) {
      ctx.save();
      ctx.translate(128 * column + 64 * (row % 2), 64 * row);
      ctx.beginPath();
      ctx.arc(0, 0, 64, pi, 2 * pi);
      ctx.arc(64, 64, 64, -pi / 2, -pi, true);
      ctx.arc(-64, 64, 64, 0, -pi / 2, true);
      ctx.clip();
      ctx.strokeStyle = '#3e6154';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let spoke = -4; spoke <= 4; spoke++) {
        const angle = spoke * pi / 11;
        ctx.moveTo(0, 36);
        ctx.lineTo(55 * Math.sin(angle), -55 * Math.cos(angle));
      }
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 55, pi, 2 * pi);
      ctx.stroke();
      ctx.strokeStyle = '#636e54';
      ctx.beginPath();
      ctx.arc(0, 0, 61, pi, 2 * pi);
      ctx.stroke();
      ctx.fillStyle = '#937a4e';
      ctx.beginPath();
      ctx.moveTo(0, -16); ctx.lineTo(4, -5); ctx.lineTo(0, 6); ctx.lineTo(-4, -5);
      ctx.fill();
      ctx.restore();
    }
  }
  const paper = new CanvasTexture(canvas);
  paper.colorSpace = SRGBColorSpace;
  paper.wrapS = paper.wrapT = RepeatWrapping;
  // Two fans per tile, each about 34 cm wide.
  paper.repeat.set(width / .675, height / .675);
  paper.anisotropy = 4;
  return paper;
};

export const createWallPlaster = (ready: () => void) => {
  const plaster = new TextureLoader().load(plasterUrl, ready);
  plaster.colorSpace = SRGBColorSpace;
  plaster.wrapS = plaster.wrapT = RepeatWrapping;
  plaster.anisotropy = 4;
  const paper = clubWallpaper(1.35, 1.35);
  return new MeshStandardMaterial({ map: paper, bumpMap: plaster, bumpScale: .0018, roughness: .88 });
};

// One 512px sheet for the fluted walnut (top), buttoned backrest and plain seat.
export const paintBanquette = (ctx: CanvasRenderingContext2D, leather: 'claret' | 'teal') => {
  const wood = ['#663d27', '#764832', '#673c2b', '#804d34', '#6e422b'];
  for (let i = 0; i < 64; i++) {
    const x = i * 8;
    ctx.fillStyle = '#301e18'; ctx.fillRect(x, 0, 8, 256);
    ctx.fillStyle = wood[i % wood.length]; ctx.fillRect(x + 2, 0, 6, 256);
    ctx.fillStyle = '#996544'; ctx.fillRect(x + 2, 0, 1, 256);
  }
  const shadow = ctx.createLinearGradient(0, 0, 0, 256);
  shadow.addColorStop(0, '#130a0670'); shadow.addColorStop(.08, '#130a0600');
  shadow.addColorStop(.39, '#130a0600'); shadow.addColorStop(.52, '#130a06aa');
  ctx.fillStyle = shadow; ctx.fillRect(0, 0, 512, 256);
  const [light, mid, dark, seam] = leather === 'claret'
    ? ['#a74634', '#833124', '#59221d', '#58211db0']
    : ['#347e78', '#1d5957', '#12353b', '#0a2c30b0'];
  for (const x of [0, 256]) {
    const hide = ctx.createRadialGradient(x + 128, 372, 18, x + 128, 380, 165);
    hide.addColorStop(0, light); hide.addColorStop(.78, mid); hide.addColorStop(1, dark);
    ctx.fillStyle = hide; ctx.fillRect(x, 256, 256, 256);
    ctx.strokeStyle = '#d6956577'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(x + 13, 269, 230, 230, 17); ctx.stroke();
  }
  // The seams and recessed leather buttons share the same mip chain as the hide.
  ctx.strokeStyle = seam;
  for (const [x, y] of [[64, 316], [192, 316], [64, 452], [192, 452]]) {
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(128, 384);
    ctx.moveTo(x, y); ctx.lineTo(128, y < 384 ? 270 : 498);
    ctx.moveTo(x, y); ctx.lineTo(x < 128 ? 14 : 242, 384); ctx.stroke();
  }
  for (const [x, y] of [[64, 316], [192, 316], [128, 384], [64, 452], [192, 452]]) {
    const dimple = ctx.createRadialGradient(x, y, 4, x, y, 28);
    dimple.addColorStop(0, '#220b09ea'); dimple.addColorStop(1, '#330f0b00');
    ctx.fillStyle = dimple; ctx.fillRect(x - 28, y - 28, 56, 56);
    ctx.fillStyle = '#b46a42'; ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
  }
};

export const clubParquet = (ready: () => void) => {
  const tileSize = 2.64;
  const loader = new TextureLoader();
  const load = (url: string) => {
    const map = loader.load(url, ready);
    map.wrapS = map.wrapT = RepeatWrapping;
    map.anisotropy = 8;
    // Keep the herringbone under the table fixed when the room grows.
    map.center.set(.5, .5);
    return map;
  };
  const map = load(parquetColor), normalMap = load(parquetNormal), roughnessMap = load(parquetRoughness);
  map.colorSpace = SRGBColorSpace;
  const material = new MeshStandardMaterial({
    color: '#b48065', map, normalMap, normalScale: new Vector2(.64, .64), roughnessMap, roughness: .8,
  });
  const halfSize = new Vector2();
  // Follow the room perimeter with a dark border and a maple inlay. The strip
  // lives on the parquet itself, so no extra meshes or coplanar faces are needed.
  material.onBeforeCompile = shader => {
    shader.uniforms.floorHalfSize = { value: halfSize };
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
      #include <common>
      uniform vec2 floorHalfSize;
    `).replace('#include <map_fragment>', `
      #include <map_fragment>
      vec2 inset = floorHalfSize - abs(vMapUv - .5) * ${tileSize};
      float margin = min(inset.x, inset.y);
      float blur = max(.001, fwidth(margin) * .5);
      float stripe = 1. - smoothstep(.007 - blur, .007 + blur, abs(margin - .22));
      diffuseColor.rgb *= .47 + .53 * smoothstep(.25 - blur, .25 + blur, margin);
      diffuseColor.rgb += stripe * vec3(.24, .132, .05);
    `);
  };
  return {
    material,
    fit(width: number, depth: number) {
      halfSize.set(width / 2, depth / 2);
      for (const texture of [map, normalMap, roughnessMap]) texture.repeat.set(width / tileSize, depth / tileSize);
    },
  };
};
