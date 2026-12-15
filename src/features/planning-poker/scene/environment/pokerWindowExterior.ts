import {
  BoxGeometry, CanvasTexture, Color, CylinderGeometry, Frustum, Group, InstancedBufferAttribute, InstancedMesh,
  Matrix4, Mesh, Object3D, Path, PlaneGeometry, RepeatWrapping, ShaderMaterial, Shape, ShapeGeometry,
  SRGBColorSpace, Vector2, Vector3,
} from 'three';
import type { BufferGeometry, Camera } from 'three';
import { lowSun, skyTint, windowDirection } from '../controls/pokerDaylight';
import { makeSnowfall } from '../christmas/pokerSnowfall';
import type { ChristmasClock } from '../christmas/pokerChristmas';
import { windowCleanerVisit } from './pokerWindowCleaner';

export const loungeWindow = { x: 1.16, y: 2.34, z: -3.24, width: 3.92, height: 1.97 };

export const plasterWithWindow = (width: number, height: number, centerY: number, scale = 1) => {
  const rectangle = (path: Shape | Path, x: number, y: number, w: number, h: number) => {
    path.moveTo(x, y); path.lineTo(x + w, y); path.lineTo(x + w, y + h); path.lineTo(x, y + h); path.closePath();
  };
  const wall = new Shape();
  rectangle(wall, -width / 2, -height / 2, width, height);
  const opening = new Path();
  rectangle(opening, (loungeWindow.x - loungeWindow.width / 2) * scale,
    (loungeWindow.y - loungeWindow.height / 2) * scale - centerY, loungeWindow.width * scale, loungeWindow.height * scale);
  wall.holes.push(opening);
  const geometry = new ShapeGeometry(wall);
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, .5 + uv.getX(i) / width, .5 + uv.getY(i) / height);
  return geometry;
};

// One repeating, mipmapped sheet per facade style. Alpha leaves the building's masonry visible.
const facadeWindows = (glassTower: boolean) => {
  const canvas = document.createElement('canvas');
  canvas.width = 384; canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const glazing = ['#708990', '#8c9b9c', '#5c747c', '#afada1', '#587783', '#81969a'];
  if (!glassTower) {
    ctx.fillStyle = '#4e392c26';
    for (let row = 0; row < 32; row++) {
      ctx.fillRect(0, row * 8, canvas.width, 1);
      for (let x = row % 2 ? 8 : 0; x < canvas.width; x += 16) ctx.fillRect(x, row * 8 + 1, 1, 7);
    }
  }
  for (let row = 0; row < 4; row++) for (let col = 0; col < 6; col++) {
    const x = col * 64, y = row * 64;
    const inset = glassTower ? 1 : 11, top = glassTower ? 2 : 10, w = 64 - 2 * inset, h = glassTower ? 50 : 36;
    const left = x + inset, upper = y + top;
    ctx.fillStyle = glassTower ? '#485a61' : '#80776c'; ctx.fillRect(left - 2, upper - 2, w + 4, h + 6);
    ctx.fillStyle = '#414f52'; ctx.fillRect(left, upper, w, h);
    const pattern = (row * 7 + col * 5) % 13;
    const lit = pattern === 1 || pattern === 4 || pattern === 9;
    const glass = ctx.createLinearGradient(left, upper, left + w * .7, upper + h);
    glass.addColorStop(0, lit ? '#ffd78c' : glazing[pattern % glazing.length]);
    glass.addColorStop(1, lit ? '#e4954b' : '#485c67');
    ctx.fillStyle = glass; ctx.fillRect(left + 2, upper + 2, w - 4, h - 5);
    ctx.fillStyle = glassTower ? '#879b9c' : '#aaa090';
    ctx.fillRect(left + w * .50, upper, 1.8, h);
    ctx.fillRect(left, upper + (glassTower ? h * .74 : h * .28), w, 1.5);
    if (!glassTower) {
      ctx.fillStyle = '#bdb1a0'; ctx.fillRect(left - 4, upper + h, w + 8, 2.5);
      if (pattern % 4 === 0) {
        ctx.fillStyle = '#c4bba6'; ctx.fillRect(left + 2, upper + 2, w * .44, h * .36);
      }
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
};

type BuildingPiece = [x: number, y: number, z: number, w: number, h: number, d: number, color: string, facade?: number, yaw?: number, tilt?: number];

// The courtyard, roof details, and distant towers all stand at actual depths. Restrict their fragments
// to rays through the aperture so they stay behind the glass even in a cutaway orbit view.
export const buildWindowExterior = (parent: Object3D) => {
  const root = new Group();
  root.name = 'City outside the window';
  root.position.set(loungeWindow.x, loungeWindow.y, loungeWindow.z);
  parent.add(root);
  const eye = new Vector3(), lastEye = new Vector3(Infinity, 0, 0);
  const halfSize = new Vector2(loungeWindow.width / 2, loungeWindow.height / 2);
  const aperture = new Frustum(), projection = new Matrix4(), view = new Matrix4();
  // Both shaders share one palette. Interpolate in linear light only when the room clock changes.
  const horizon = new Color(), zenith = new Color(), clouds = new Color(), haze = new Color();
  const ambient = new Color(), sun = new Color(), lamps = { value: 0 };
  const sunDirection = new Vector3(), sunlight = { value: 0 };
  const winter = { value: false };
  const setDaylight = (daylight: number, dusk: number, azimuth = 0) => {
    const time = { daylight, dusk, azimuth };
    const warmth = lowSun(time);
    const gold = new Color(azimuth > 0 ? 0xffc48b : 0xffdeb1);
    horizon.copy(skyTint(0x344263, 0xe7f0ff, 0xffae79, time)).lerp(gold, warmth);
    zenith.copy(skyTint(0x0c1837, 0x5199df, 0x394780, time));
    clouds.copy(skyTint(0x435375, 0xfffdfa, 0xffc7ad, time));
    haze.copy(skyTint(0x182b4f, 0xb6d5f1, 0xab7383, time)).lerp(gold, .54 * warmth);
    ambient.copy(skyTint(0x334574, 0xb7d2ef, 0x826288, time)).lerp(gold, .35 * warmth);
    sun.copy(skyTint(0x263957, 0xffedc9, 0xff9858, time)).lerp(gold, warmth);
    sunDirection.copy(windowDirection(time));
    sunlight.value = Math.min(1, daylight + dusk);
    lamps.value = Math.min(1, 1 - daylight + dusk * .2);
  };
  setDaylight(.15, .55);

  const sky = new ShaderMaterial({
    uniforms: { eye: { value: eye }, horizon: { value: horizon }, zenith: { value: zenith },
      clouds: { value: clouds }, haze: { value: haze }, ambient: { value: ambient },
      sunDirection: { value: sunDirection }, sunlight, winter },
    depthWrite: false, toneMapped: false,
    vertexShader: `
      varying vec3 ray;
      uniform vec3 eye;
      void main() {
        ray = position - eye;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform vec3 eye, horizon, zenith, clouds, haze, ambient, sunDirection;
      uniform float sunlight;
      uniform bool winter;
      varying vec3 ray;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.545); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main() {
        vec3 dir = normalize(ray);
        float high = smoothstep(-.06, .58, dir.y);
        vec3 color = mix(horizon, zenith, high);
        if (dir.y > -.02) {
          vec2 p = dir.xz/(.23+max(dir.y,0.)) * vec2(3.,6.);
          float cloud = noise(p)*.67 + noise(p*2.1)*.33;
          float facing = dot(dir,sunDirection);
          color += sunlight * vec3(1.,.79,.52) * (.28*smoothstep(.94,1.,facing)+smoothstep(.99972,.99996,facing));
          if (sunlight < .25) {
            vec2 star = dir.xy * 88.;
            float sparkle = smoothstep(.968,1.,hash(floor(star))) * (1.-smoothstep(.0,.18,length(fract(star)-.5)));
            color += vec3(.64,.77,1.) * sparkle * (.25-sunlight)*3. * high;
          }
          color = mix(color, clouds, smoothstep(.46,.76,cloud)*smoothstep(-.02,.14,dir.y)*.66);
        } else {
          // Project the courtyard onto the pane instead of drawing a 92 m slab behind the room.
          vec3 yard = eye + dir * ((-9.04-eye.y)/dir.y);
          if (yard.z > -40. && abs(yard.x)<46.) {
            color = mix(winter ? ambient*1.25 : ambient*.26,haze,smoothstep(3.,43.,-yard.z)*.66);
          }
        }
        gl_FragColor = vec4(color,1.);
        #include <colorspace_fragment>
      }`,
  });
  const skyOpening = new Mesh(new PlaneGeometry(loungeWindow.width, loungeWindow.height), sky);
  skyOpening.name = 'Sky through the lounge window';
  skyOpening.geometry.computeBoundingSphere();
  // The pane is closer than every outside prop. Draw its sky before the lift
  // so its color cannot paint over the cleaner through the glass.
  skyOpening.renderOrder = -1;
  root.add(skyOpening);

  const masonry = facadeWindows(false), curtainWall = facadeWindows(true);
  const finish = new ShaderMaterial({
    uniforms: { eye: { value: eye }, halfSize: { value: halfSize }, masonry: { value: masonry },
      curtainWall: { value: curtainWall }, haze: { value: haze }, ambient: { value: ambient },
      sun: { value: sun }, sunDirection: { value: sunDirection }, lamps, winter },
    toneMapped: false,
    vertexShader: `
      attribute float facade;
      varying vec3 wallPoint, tint, faceNormal, local;
      varying float type, belowRoof;
      void main() {
        vec4 point = instanceMatrix * vec4(position,1.);
        wallPoint = point.xyz; tint = instanceColor;
        faceNormal = normalize(mat3(instanceMatrix) * normal);
        local = position * vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
        type = facade;
        belowRoof = (.5-position.y) * length(instanceMatrix[1].xyz);
        gl_Position = projectionMatrix * modelViewMatrix * point;
      }`,
    fragmentShader: `
      uniform vec3 eye, ambient, sun, haze, sunDirection;
      uniform float lamps;
      uniform bool winter;
      uniform vec2 halfSize;
      uniform sampler2D masonry, curtainWall;
      varying vec3 wallPoint, tint, faceNormal, local;
      varying float type, belowRoof;
      void main() {
        vec3 ray = wallPoint-eye;
        if (eye.z <= 0. || ray.z >= 0.) discard;
        vec2 atGlass = eye.xy - ray.xy*(eye.z/ray.z);
        if (any(greaterThan(abs(atGlass),halfSize))) discard;
        vec3 n = normalize(faceNormal), surface = tint;
        float lit = 0.;
        if (type > .5 && abs(n.y)<.6) {
          vec2 uv = vec2(abs(n.x)>.6 ? local.z : local.x,local.y)/vec2(2.45,2.35);
          vec4 pane = type > 1.5 ? texture2D(curtainWall,uv) : texture2D(masonry,uv);
          lit = smoothstep(.16,.42,pane.r-pane.b) * pane.a;
          vec3 glazing = mix(pane.rgb, vec3(.27,.44,.60), lit * (1.-lamps));
          surface = mix(tint,glazing,pane.a);
        }
        float exposure = max(dot(n,sunDirection),0.);
        vec3 color = surface*(ambient + sun*exposure + lamps*lit*1.14);
        if (winter) {
          // The same accumulation catches the parapets, tank and pitched roofs.
          float edge = .023 + .012 * sin(wallPoint.x * 8. + wallPoint.z * 6.);
          float snow = max(smoothstep(.42,.8,n.y), 1.-smoothstep(edge,edge+.025,belowRoof));
          color = mix(color * vec3(.69,.83,1.) + vec3(.012,.026,.053), color, lit);
          color = mix(color, ambient * vec3(1.08,1.04,1.) + sun * .19 + vec3(.04,.057,.083), snow);
        }
        color = mix(color,haze,smoothstep(3.,43.,-wallPoint.z)*.66);
        gl_FragColor = vec4(color,1.);
        #include <colorspace_fragment>
      }`,
  });

  const blocks: BuildingPiece[] = [], round: BuildingPiece[] = [];
  const solid = (...piece: BuildingPiece) => blocks.push(piece);
  const ground = -9;
  const building = (x: number, z: number, w: number, d: number, roof: number, color: string, glass = false) => {
    solid(x,(roof + ground)/2,z,w,roof-ground,d,color,glass ? 2 : 1);
    solid(x,roof+.055,z,w+.10,.11,d+.10,glass ? '#8d9c9e' : '#aaa194');
    solid(x,roof+.13,z,w-.22,.07,d-.22,'#727a78');
  };
  const skylight = (x: number, y: number, z: number) => {
    solid(x,y+.07,z,1.12,.14,.65,'#a49c8a');
    solid(x,y+.18,z,1.0,.13,.55,'#78939a');
    for (const dx of [-.38,0,.38]) solid(x+dx,y+.25,z,.035,.026,.57,'#b0ae9f');
  };

  // Opposite the lounge are two masonry lofts with parapets, clerestories and a rooftop tank.
  building(-3.8,-6.8,5.6,3.6,-.77,'#a47261');
  building(4.5,-8.3,4.6,3.7,-.37,'#b69a7d');
  for (const [x,z,w,d,y] of [[-3.8,-6.8,5.6,3.6,-.77],[4.5,-8.3,4.6,3.7,-.37]]) {
    for (const s of [-1,1]) {
      solid(x,y+.24,z+s*d*.48,w,.24,.09,'#b8a594');
      solid(x+s*w*.48,y+.24,z,.09,.24,d,'#c0ad96');
    }
    skylight(x-.78,y+.17,z+.42);
    solid(x+.6,y+.36,z-.4,.8,.4,.58,'#8e9189');
    for (const off of [-.24,-.12,0,.12,.24]) solid(x+.6+off,y+.36,z-.10,.048,.27,.026,'#575f5c');
    solid(x,y-.13,z+d/2+.03,w+.12,.095,.16,'#ccad90');
    for (let pier = -2; pier <= 2; pier++) solid(x+pier*w/5,y-2.67,z+d/2+.025,.11,4.92,.11,'#bb9278');
  }
  const tankX = -2.6, tankZ = -7.3;
  for (const dx of [-.37,.37]) for (const dz of [-.32,.32]) solid(tankX+dx,-.02,tankZ+dz,.075,.98,.075,'#555851');
  round.push([tankX,.74,tankZ,.61,.82,.61,'#9b7557']);
  // Timber staves, iron hoops, crossbracing and a shallow pitched canopy.
  for (let i = 0; i < 24; i++) {
    const angle = i*Math.PI/12;
    solid(tankX+Math.sin(angle)*.609,.74,tankZ+Math.cos(angle)*.609,.014,.79,.015,'#79604d');
  }
  for (const side of [-1,1]) solid(tankX,.01,tankZ+side*.32,.040,.99,.055,'#59635e',0,0,side*.74);
  for (const y of [.40,.85,1.13]) round.push([tankX,y,tankZ,.624,.048,.624,'#67695d']);
  round.push([tankX,1.18,tankZ,.67,.07,.67,'#58675f']);
  const pitched: BuildingPiece[] = [[tankX,1.31,tankZ,.67,.22,.67,'#7b8980']];

  const stone = ['#a29483','#9f8380','#9ba3a1','#b2a08b','#b39680','#9b9d91'];
  let seed = 42;
  const random = () => { seed = (1664525 * seed + 1013904223) >>> 0; return seed / 4294967296; };
  for (let row = 0; row < 3; row++) {
    const z = [-15,-24,-34][row], spacing = [3.4,4.15,4.8][row];
    for (let i = -8; i <= 8; i++) {
      const x = i*spacing + (random()-.5)*.8, depth = 2.2 + random()*1.9;
      const roof = -.6 + random()*(row===0 ? 3.15 : row===1 ? 4.8 : 6.6);
      const color = stone[Math.floor(random()*stone.length)];
      const glass = row > 0 && Math.abs(i + row) % 3 === 1;
      const width = spacing*(.62 + random()*.31);
      building(x,z,width,depth,roof,color,glass);
      // Stepped mechanical penthouses, chimneys, and a few skyline antennas break up the roofline.
      solid(x-width*.13,roof+.39,z,width*.48,.55,depth*.60,'#89918b');
      if (row === 0 && i % 2 === 0) {
        for (let floor = 0; floor < 5; floor++) {
          const y = roof - .7 - floor * .65;
          solid(x+width*.25,y,z+depth/2+.12,width*.34,.065,.33,'#c2b6a1');
          solid(x+width*.25,y+.15,z+depth/2+.26,width*.34,.125,.030,'#627a7b');
        }
      }
      if ((i+row)%3===0) {
        const stack = row===0 ? .48 : .74;
        solid(x+width*.30,roof+stack/2+.12,z+.24,.18,stack,.20,'#8d7263');
      }
      if (row > 0 && i%4===0) solid(x-.3,roof+1.18,z,.042,1.85,.042,'#6f7777');
    }
  }
  // Two stepped landmarks give the skyline a recognizable profile as the player moves.
  building(4.9,-29,2.05,1.85,5.5,'#6e8d95',true);
  solid(4.9,6.05,-29,1.55,1.05,1.52,'#86989b',2);
  solid(4.9,6.91,-29,.86,.69,.95,'#939f9e',2);
  solid(4.9,8.00,-29,.046,1.72,.046,'#6f7879');
  building(-8.0,-22,2.35,1.95,4.15,'#beafa0');
  solid(-8.0,4.55,-22,1.90,.73,1.70,'#bab3a0',1);
  solid(-8.0,5.07,-22,1.33,.38,1.30,'#b6ad9e');
  pitched.push([-8.0,5.64,-22,.74,.80,.72,'#859b92',0,Math.PI/4]);
  const batch = (name: string, geometry: BufferGeometry, pieces: BuildingPiece[]) => {
    const mesh = new InstancedMesh(geometry,finish,pieces.length);
    mesh.name = name;
    const pose = new Object3D(), types = new InstancedBufferAttribute(new Float32Array(pieces.length),1);
    geometry.computeBoundingBox();
    const instances = pieces.map(([x,y,z,w,h,d,tint,facade=0,yaw=0,tilt=0]) => {
      pose.position.set(x,y,z); pose.scale.set(w,h,d); pose.rotation.set(0,yaw,tilt); pose.updateMatrix();
      const bounds = geometry.boundingBox!.clone().applyMatrix4(pose.matrix);
      return { bounds, matrix: pose.matrix.clone(), color: new Color(tint), facade };
    });
    const slots = new Int32Array(instances.length).fill(-1);
    geometry.setAttribute('facade', types);
    // The skyline can only contribute pixels inside this window, even though its geometry spans several blocks.
    mesh.boundingSphere = skyOpening.geometry.boundingSphere!.clone();
    // Opaque room geometry has populated depth before these fragments run.
    mesh.renderOrder = 3;
    root.add(mesh);
    return {
      cull() {
        let count = 0, changed = false;
        for (let i = 0; i < instances.length; i++) {
          const item = instances[i];
          if (!aperture.intersectsBox(item.bounds)) continue;
          if (slots[count] !== i) {
            slots[count] = i;
            mesh.setMatrixAt(count, item.matrix);
            mesh.setColorAt(count, item.color);
            types.setX(count, item.facade);
            changed = true;
          }
          count++;
        }
        mesh.count = count;
        mesh.visible = count > 0;
        if (changed) {
          mesh.instanceMatrix.needsUpdate = true;
          mesh.instanceColor!.needsUpdate = true;
          types.needsUpdate = true;
        }
      },
      dispose() { mesh.dispose(); geometry.dispose(); },
    };
  };
  const skyline = batch('Lofts and skyline',new BoxGeometry(),blocks);
  const tanks = batch('Roof tank and steel hoops',new CylinderGeometry(1,1,1,16),round);
  const roofs = batch('Pitched roofs',new CylinderGeometry(.025,1,1,12),pitched);
  const cleaner = windowCleanerVisit(root, halfSize, { ambient, sun, sunDirection });
  let flakes: ReturnType<typeof makeSnowfall> | undefined;
  const setWinter = (clock: ChristmasClock | null) => {
    if (flakes) {
      flakes.removeFromParent();
      flakes.geometry.dispose();
      flakes.material.dispose();
      flakes = undefined;
    }
    winter.value = !!clock;
    if (clock) {
      flakes = makeSnowfall(eye, halfSize, skyOpening.geometry.boundingSphere!, clock);
      root.add(flakes);
    }
  };
  return {
    pane: skyOpening, cleaner, setDaylight, setWinter,
    updateExterior(camera: Camera) {
      root.worldToLocal(camera.getWorldPosition(eye));
      if (eye.equals(lastEye)) return;
      lastEye.copy(eye);
      root.visible = eye.z > 0;
      if (!root.visible) return;
      // The pane is the near plane of an asymmetric frustum. Reject whole buildings
      // before submission, keeping per-pixel clipping only for the ones on its edges.
      projection.makePerspective(-halfSize.x - eye.x, halfSize.x - eye.x,
        halfSize.y - eye.y, -halfSize.y - eye.y, eye.z, eye.z + 50);
      aperture.setFromProjectionMatrix(projection.multiply(view.makeTranslation(-eye.x, -eye.y, -eye.z)));
      skyline.cull(); tanks.cull(); roofs.cull();
    },
    dispose() {
      setWinter(null);
      cleaner.dispose();
      root.removeFromParent();
      skyline.dispose(); tanks.dispose(); roofs.dispose();
      skyOpening.geometry.dispose(); sky.dispose(); finish.dispose(); masonry.dispose(); curtainWall.dispose();
    },
  };
};
