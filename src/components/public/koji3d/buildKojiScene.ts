import * as THREE from 'three';
import { createKojiTextures } from './kojiTextures';

export type KojiMood = 'morning' | 'dusk' | 'night';

export type KojiHotspotId = 'bar' | 'attic' | 'bench' | 'scooter';

export interface KojiHotspot {
  id: KojiHotspotId;
  titleID: string;
  titleEN: string;
  descID: string;
  descEN: string;
  cameraPos: [number, number, number];
  cameraTarget: [number, number, number];
}

export const KOJI_HOTSPOTS: Record<KojiHotspotId, KojiHotspot> = {
  bar: {
    id: 'bar',
    titleID: 'KOJI Espresso Bar',
    titleEN: 'KOJI Espresso Bar',
    descID: 'Arabika Malang freshly brewed — Orochi, Dawn Whisper & Matcha Miracle.',
    descEN: 'Freshly brewed Malang Arabica — Orochi, Dawn Whisper & Matcha Miracle.',
    cameraPos: [-0.2, 2.05, 5.2],
    cameraTarget: [-0.3, 1.55, -0.8],
  },
  attic: {
    id: 'attic',
    titleID: 'Jendela Loteng Ikonik',
    titleEN: 'Iconic Gable Window',
    descID: 'Siluet khas rumah Griya Shanta Blok K No. 360 di bawah kanopi rindang.',
    descEN: 'Signature silhouette of Griya Shanta Block K No. 360 beneath the canopy.',
    cameraPos: [2.4, 4.9, 8.8],
    cameraTarget: [0, 3.8, -0.4],
  },
  bench: {
    id: 'bench',
    titleID: 'Teras Komunitas & Morning Run',
    titleEN: 'Community Porch & Morning Run',
    descID: 'Titik kumpul akhir pekan sebelum Coffee Break bareng teman Malang.',
    descEN: 'Weekend meetup spot before Coffee Break with the Malang crew.',
    cameraPos: [2.9, 1.9, 4.8],
    cameraTarget: [1.05, 0.9, 1.2],
  },
  scooter: {
    id: 'scooter',
    titleID: 'Parkiran Depan Gang Asri',
    titleEN: 'Shady Street Parking',
    descID: 'Tenang, sejuk di bawah pohon besar, dan bebas macet.',
    descEN: 'Calm, cool beneath the big tree, and right off a quiet lane.',
    cameraPos: [-4.6, 2.0, 6.2],
    cameraTarget: [-1.5, 0.9, 3.1],
  },
};

export interface KojiSceneController {
  scene: THREE.Scene;
  hotspots: THREE.Object3D[];
  update: (elapsed: number, delta: number, mood: KojiMood, breeze: number) => void;
  dispose: () => void;
}

interface LeafParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  vRot: number;
  phase: number;
  scale: number;
}

interface SteamParticle {
  sprite: THREE.Sprite;
  originX: number;
  originY: number;
  originZ: number;
  life: number;
  speed: number;
  phase: number;
}

interface BirdAgent {
  group: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  radius: number;
  height: number;
  speed: number;
  angle: number;
  flapRate: number;
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _targetSkyTop = new THREE.Color();
const _targetSkyBottom = new THREE.Color();
const _targetFog = new THREE.Color();
const _targetSunColor = new THREE.Color();
const _targetHemiSky = new THREE.Color();
const _targetHemiGround = new THREE.Color();

const MOOD_PALETTES: Record<
  KojiMood,
  {
    skyTop: string;
    skyBottom: string;
    fog: string;
    fogDensity: number;
    sunColor: string;
    sunIntensity: number;
    sunPos: [number, number, number];
    hemiSky: string;
    hemiGround: string;
    hemiIntensity: number;
    rimIntensity: number;
    interiorIntensity: number;
    emissiveBoost: number;
    moteColor: string;
    moteOpacity: number;
  }
> = {
  morning: {
    skyTop: '#C9DDD6',
    skyBottom: '#F6F2E7',
    fog: '#EFECE1',
    fogDensity: 0.019,
    sunColor: '#FFF3DA',
    sunIntensity: 2.35,
    sunPos: [10, 14, 9],
    hemiSky: '#DCEAF0',
    hemiGround: '#7C8568',
    hemiIntensity: 1.05,
    rimIntensity: 0.45,
    interiorIntensity: 1.8,
    emissiveBoost: 0.42,
    moteColor: '#FFF6D6',
    moteOpacity: 0.55,
  },
  dusk: {
    skyTop: '#4A4E69',
    skyBottom: '#F2A365',
    fog: '#D99E76',
    fogDensity: 0.022,
    sunColor: '#FF9E53',
    sunIntensity: 2.1,
    sunPos: [-12, 5.5, 8],
    hemiSky: '#D99672',
    hemiGround: '#3E4234',
    hemiIntensity: 0.72,
    rimIntensity: 0.65,
    interiorIntensity: 6.2,
    emissiveBoost: 1.15,
    moteColor: '#FFD599',
    moteOpacity: 0.72,
  },
  night: {
    skyTop: '#0E171D',
    skyBottom: '#23322D',
    fog: '#17221E',
    fogDensity: 0.028,
    sunColor: '#9BB5CF',
    sunIntensity: 0.58,
    sunPos: [6, 12, -6],
    hemiSky: '#3A506B',
    hemiGround: '#1B241E',
    hemiIntensity: 0.34,
    rimIntensity: 0.32,
    interiorIntensity: 11.5,
    emissiveBoost: 1.9,
    moteColor: '#FFD166',
    moteOpacity: 0.88,
  },
};

function createCurvedLeafGeo(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(0.28, 0.25, 0.2, 0.68);
  shape.quadraticCurveTo(0.08, 0.92, 0, 1.0);
  shape.quadraticCurveTo(-0.08, 0.92, -0.2, 0.68);
  shape.quadraticCurveTo(-0.28, 0.25, 0, 0);
  const geo = new THREE.ShapeGeometry(shape, 5);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const x = pos.getX(i);
    pos.setZ(i, -y * y * 0.24 - Math.abs(x) * 0.1);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildScooter(
  bodyColor: number,
  seatColor: number,
  hasHelmet: boolean,
  softShadowTex: THREE.CanvasTexture
): THREE.Group {
  const group = new THREE.Group();

  const rubberMat = new THREE.MeshStandardMaterial({ color: 0x1d1e1f, roughness: 0.86, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xc2c6c9, roughness: 0.28, metalness: 0.85 });
  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.3, metalness: 0.25 });
  const seatMat = new THREE.MeshStandardMaterial({ color: seatColor, roughness: 0.82, metalness: 0.04 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe6e8ea, roughness: 0.18, metalness: 0.95 });
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xffd27a,
    emissiveIntensity: 0.3,
    roughness: 0.15,
  });

  // Wheels
  const wheelGeo = new THREE.TorusGeometry(0.22, 0.065, 10, 20);
  const rimGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.07, 14);
  rimGeo.rotateZ(Math.PI / 2);

  for (const z of [-0.52, 0.56]) {
    const tire = new THREE.Mesh(wheelGeo, rubberMat);
    tire.rotation.y = Math.PI / 2;
    tire.position.set(0, 0.285, z);
    tire.castShadow = true;
    group.add(tire);

    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.set(0, 0.285, z);
    group.add(rim);
  }

  // Floorboard & chassis
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.72), rubberMat);
  deck.position.set(0, 0.34, 0.02);
  deck.castShadow = true;
  group.add(deck);

  // Rear body fairing
  const rear = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.78), bodyMat);
  rear.position.set(0, 0.56, -0.34);
  rear.castShadow = true;
  group.add(rear);

  // Front shield apron
  const apron = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.62, 0.18), bodyMat);
  apron.position.set(0, 0.68, 0.44);
  apron.rotation.x = -0.18;
  apron.castShadow = true;
  group.add(apron);

  // Front mudguard
  const fender = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.34), bodyMat);
  fender.position.set(0, 0.55, 0.57);
  group.add(fender);

  // Seat
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.11, 0.62), seatMat);
  seat.position.set(0, 0.76, -0.26);
  seat.castShadow = true;
  group.add(seat);

  // Steering column & handlebars
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.42, 10), bodyMat);
  stem.position.set(0, 0.98, 0.38);
  stem.rotation.x = -0.15;
  group.add(stem);

  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.66, 8), chromeMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 1.12, 0.35);
  group.add(bar);

  // Headlamp
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.07, 14), lampMat);
  lamp.rotation.x = Math.PI / 2;
  lamp.position.set(0, 1.07, 0.46);
  group.add(lamp);

  // Chrome mirrors
  for (const sx of [-0.26, 0.26]) {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.22, 6), chromeMat);
    stalk.position.set(sx, 1.21, 0.34);
    stalk.rotation.z = sx < 0 ? 0.25 : -0.25;
    group.add(stalk);
    const mirror = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), chromeMat);
    mirror.scale.set(1.1, 0.85, 0.35);
    mirror.position.set(sx * 1.18, 1.31, 0.34);
    group.add(mirror);
  }

  // Classic white retro helmet hanging on mirror (DSCF1781 tribute!)
  if (hasHelmet) {
    const helmetMat = new THREE.MeshStandardMaterial({ color: 0xf4f2eb, roughness: 0.22, metalness: 0.1 });
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.68), helmetMat);
    helmet.position.set(-0.26, 1.28, 0.34);
    helmet.rotation.z = 0.22;
    helmet.castShadow = true;
    group.add(helmet);

    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.015, 0.12), rubberMat);
    visor.position.set(-0.28, 1.26, 0.46);
    visor.rotation.set(0.18, 0.2, 0.22);
    group.add(visor);
  }

  // Exhaust pipe
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 0.56, 8), chromeMat);
  exhaust.rotation.x = Math.PI / 2 - 0.12;
  exhaust.position.set(0.24, 0.3, -0.45);
  group.add(exhaust);

  // Kickstand
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.28, 6), rubberMat);
  stand.position.set(-0.16, 0.14, 0.0);
  stand.rotation.z = 0.35;
  group.add(stand);

  // Contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 1.75),
    new THREE.MeshBasicMaterial({ map: softShadowTex, transparent: true, opacity: 0.45, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.012;
  group.add(shadow);

  // Slight natural lean on kickstand
  group.rotation.z = 0.07;

  return group;
}

function buildTropicalPlanter(
  width: number,
  depth: number,
  height: number,
  concreteTex: THREE.CanvasTexture,
  leafGeo: THREE.BufferGeometry,
  leafCount: number
): THREE.Group {
  const group = new THREE.Group();
  const potMat = new THREE.MeshStandardMaterial({ map: concreteTex, roughness: 0.92, metalness: 0.02 });
  const soilMat = new THREE.MeshStandardMaterial({ color: 0x3b2f24, roughness: 0.98 });

  const box = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), potMat);
  box.position.y = height / 2;
  box.castShadow = true;
  box.receiveShadow = true;
  group.add(box);

  const soil = new THREE.Mesh(new THREE.BoxGeometry(width - 0.12, 0.08, depth - 0.12), soilMat);
  soil.position.y = height - 0.02;
  group.add(soil);

  const leafMat = new THREE.MeshStandardMaterial({
    color: 0x3a643d,
    roughness: 0.46,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x2e4e30, roughness: 0.8 });

  for (let i = 0; i < leafCount; i++) {
    const t = i / leafCount;
    const angle = t * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
    const r = 0.1 + Math.random() * (Math.min(width, depth) * 0.3);
    const stemH = 0.38 + Math.random() * 0.55;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.022, stemH, 6), stemMat);
    stem.position.set(Math.cos(angle) * r, height + stemH * 0.45, Math.sin(angle) * r);
    stem.rotation.z = -Math.cos(angle) * (0.28 + Math.random() * 0.25);
    stem.rotation.x = Math.sin(angle) * (0.28 + Math.random() * 0.25);
    group.add(stem);

    const leaf = new THREE.Mesh(leafGeo, leafMat);
    const sc = 0.52 + Math.random() * 0.42;
    leaf.scale.set(sc * 1.15, sc * 0.92, sc);
    leaf.position.set(
      Math.cos(angle) * (r + stemH * 0.32),
      height + stemH * 0.88,
      Math.sin(angle) * (r + stemH * 0.32)
    );
    leaf.rotation.order = 'YXZ';
    leaf.rotation.y = -angle + Math.PI / 2;
    leaf.rotation.x = 0.72 + Math.random() * 0.42;
    leaf.castShadow = true;
    group.add(leaf);
  }

  return group;
}

export function buildKojiScene(maxAnisotropy: number, isSoftwareGl: boolean): KojiSceneController {
  const scene = new THREE.Scene();
  const textures = createKojiTextures(maxAnisotropy);
  const disposables: Array<{ dispose: () => void }> = [textures];
  const hotspots: THREE.Object3D[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  scene.fog = new THREE.FogExp2(MOOD_PALETTES.morning.fog, MOOD_PALETTES.morning.fogDensity);

  // Sky Gradient Dome
  const skyUniforms = {
    topColor: { value: new THREE.Color(MOOD_PALETTES.morning.skyTop) },
    bottomColor: { value: new THREE.Color(MOOD_PALETTES.morning.skyBottom) },
  };
  const skyMat = trackMat(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: skyUniforms,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        varying vec3 vWorldPos;
        void main() {
          float h = clamp(normalize(vWorldPos).y * 1.4 + 0.12, 0.0, 1.0);
          gl_FragColor = vec4(mix(bottomColor, topColor, smoothstep(0.0, 1.0, h)), 1.0);
        }
      `,
    })
  );
  const skyDome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(90, 24, 16)), skyMat);
  scene.add(skyDome);

  // Lighting Rig (Balanced 3-point + Warm Interior Lights)
  const hemiLight = new THREE.HemisphereLight(
    MOOD_PALETTES.morning.hemiSky,
    MOOD_PALETTES.morning.hemiGround,
    MOOD_PALETTES.morning.hemiIntensity
  );
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(
    MOOD_PALETTES.morning.sunColor,
    MOOD_PALETTES.morning.sunIntensity
  );
  sunLight.position.set(...MOOD_PALETTES.morning.sunPos);
  sunLight.castShadow = !isSoftwareGl;
  if (!isSoftwareGl) {
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 1;
    sunLight.shadow.camera.far = 42;
    sunLight.shadow.camera.left = -15;
    sunLight.shadow.camera.right = 15;
    sunLight.shadow.camera.top = 13;
    sunLight.shadow.camera.bottom = -8;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.03;
  }
  scene.add(sunLight);

  const rimLight = new THREE.DirectionalLight(0xc2d8e8, MOOD_PALETTES.morning.rimIntensity);
  rimLight.position.set(-10, 7, -10);
  scene.add(rimLight);

  const barLight = new THREE.PointLight(0xffb866, MOOD_PALETTES.morning.interiorIntensity, 10, 1.7);
  barLight.position.set(-0.35, 2.25, -0.75);
  scene.add(barLight);

  const porchLight = new THREE.PointLight(0xffc97a, MOOD_PALETTES.morning.interiorIntensity * 0.72, 9, 1.7);
  porchLight.position.set(1.2, 2.45, 1.25);
  scene.add(porchLight);

  const atticLight = new THREE.PointLight(0xffb347, MOOD_PALETTES.morning.interiorIntensity * 0.45, 5, 1.8);
  atticLight.position.set(0, 4.1, -0.2);
  scene.add(atticLight);

  // Shared Materials
  const whiteStuccoMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.stuccoColor,
      bumpMap: textures.stuccoBump,
      bumpScale: 0.018,
      roughness: 0.88,
      metalness: 0.02,
    })
  );
  const darkTimberMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1b201d, roughness: 0.72, metalness: 0.12 })
  );
  const darkRoofMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.roofColor,
      bumpMap: textures.roofBump,
      bumpScale: 0.055,
      roughness: 0.82,
      metalness: 0.06,
      side: THREE.DoubleSide,
    })
  );
  const concreteMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.concreteColor, roughness: 0.94, metalness: 0.02 })
  );
  const woodMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.woodColor, roughness: 0.62, metalness: 0.04 })
  );
  const blackSteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1c211e, roughness: 0.46, metalness: 0.72 })
  );
  const windowGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf7e1b5,
      emissive: 0xffad42,
      emissiveIntensity: MOOD_PALETTES.morning.emissiveBoost,
      roughness: 0.25,
      metalness: 0.1,
    })
  );

  // --- GROUND & NEIGHBORHOOD STREET (NO BOXED VOID) ---
  const roadMat = trackMat(
    new THREE.MeshStandardMaterial({ map: textures.asphaltColor, roughness: 0.96, metalness: 0.02 })
  );
  const baseGround = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(140, 140)), roadMat);
  baseGround.rotation.x = -Math.PI / 2;
  baseGround.position.y = 0;
  baseGround.receiveShadow = true;
  scene.add(baseGround);

  // Sidewalk / concrete apron ramp leading up to KOJI gate
  const apron = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(11.6, 0.06, 2.75)), concreteMat);
  apron.position.set(0, 0.03, 3.35);
  apron.receiveShadow = true;
  scene.add(apron);

  // Courtyard terrace floor inside gate
  const courtyard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.2, 0.08, 3.4)), concreteMat);
  courtyard.position.set(0, 0.04, 0.35);
  courtyard.receiveShadow = true;
  scene.add(courtyard);

  // Subtle green grass verge strips
  const grassMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4c6844, roughness: 0.98 }));
  const leftVerge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(20, 0.05, 4.2)), grassMat);
  leftVerge.position.set(-15.5, 0.025, 0.4);
  leftVerge.receiveShadow = true;
  scene.add(leftVerge);

  const rightVerge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(20, 0.05, 4.2)), grassMat);
  rightVerge.position.set(16.2, 0.025, 0.4);
  rightVerge.receiveShadow = true;
  scene.add(rightVerge);

  // --- MAIN KOJI SPACE HOUSE (Faithful to flag_0966be8e.jpg & DSCF1778 / DSCF1781) ---
  const house = new THREE.Group();
  scene.add(house);

  // Main ground-floor white stucco body (with recessed coffee bar alcove)
  const backWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.4, 3.25, 0.36)), whiteStuccoMat);
  backWall.position.set(0, 1.7, -3.2);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  house.add(backWall);

  const leftRoomWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 3.25, 3.5)), whiteStuccoMat);
  leftRoomWall.position.set(-4.0, 1.7, -1.6);
  leftRoomWall.castShadow = true;
  leftRoomWall.receiveShadow = true;
  house.add(leftRoomWall);

  const rightRoomWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 3.25, 3.5)), whiteStuccoMat);
  rightRoomWall.position.set(4.0, 1.7, -1.6);
  rightRoomWall.castShadow = true;
  rightRoomWall.receiveShadow = true;
  house.add(rightRoomWall);

  // Front facade piers flanking the wide coffee bar opening & side window
  const frontPierLeft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.9, 3.25, 0.38)), whiteStuccoMat);
  frontPierLeft.position.set(-3.25, 1.7, 0.02);
  frontPierLeft.castShadow = true;
  frontPierLeft.receiveShadow = true;
  house.add(frontPierLeft);

  const frontPierMid = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 3.25, 0.38)), whiteStuccoMat);
  frontPierMid.position.set(1.75, 1.7, 0.02);
  frontPierMid.castShadow = true;
  frontPierMid.receiveShadow = true;
  house.add(frontPierMid);

  const frontPierRight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.75, 3.25, 0.38)), whiteStuccoMat);
  frontPierRight.position.set(3.85, 1.7, 0.02);
  frontPierRight.castShadow = true;
  frontPierRight.receiveShadow = true;
  house.add(frontPierRight);

  // Wall below right terrace window
  const rightWinSillWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.4, 1.05, 0.38)), whiteStuccoMat);
  rightWinSillWall.position.set(2.85, 0.6, 0.02);
  rightWinSillWall.castShadow = true;
  rightWinSillWall.receiveShadow = true;
  house.add(rightWinSillWall);

  // Dark upper header lintel above front bar opening
  const lintel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.5, 0.68, 0.42)), whiteStuccoMat);
  lintel.position.set(0, 2.98, 0.02);
  lintel.castShadow = true;
  lintel.receiveShadow = true;
  house.add(lintel);

  // Dark charcoal skirting plinth
  const plinth = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.52, 0.28, 0.44)), darkTimberMat);
  plinth.position.set(0, 0.22, 0.02);
  house.add(plinth);

  // Gable triangle wall (matching flag_0966be8e.jpg & DSCF1781)
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-4.35, 0);
  gableShape.lineTo(4.35, 0);
  gableShape.lineTo(0, 2.95);
  gableShape.closePath();
  const gableGeo = trackGeo(new THREE.ExtrudeGeometry(gableShape, { depth: 3.4, bevelEnabled: false }));
  const gableMesh = new THREE.Mesh(gableGeo, whiteStuccoMat);
  gableMesh.position.set(0, 3.22, -3.28);
  gableMesh.castShadow = true;
  gableMesh.receiveShadow = true;
  house.add(gableMesh);

  // Signature Pitched Dark Clay Tile Roof (Left & Right slopes)
  const slopeLength = 5.45;
  const slopeDepth = 4.65;
  const slopeAngle = Math.atan2(2.95, 4.35);

  const leftSlope = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(slopeLength, 0.22, slopeDepth)), darkRoofMat);
  leftSlope.position.set(-2.35, 4.62, -1.32);
  leftSlope.rotation.z = slopeAngle;
  leftSlope.castShadow = true;
  leftSlope.receiveShadow = true;
  house.add(leftSlope);

  const rightSlope = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(slopeLength, 0.22, slopeDepth)), darkRoofMat);
  rightSlope.position.set(2.35, 4.62, -1.32);
  rightSlope.rotation.z = -slopeAngle;
  rightSlope.castShadow = true;
  rightSlope.receiveShadow = true;
  house.add(rightSlope);

  // Signature Black Painted Timber Fascia / Bargeboard along front gable edge (DSCF1781 exact look!)
  const fasciaLeft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.6, 0.28, 0.16)), darkTimberMat);
  fasciaLeft.position.set(-2.38, 4.55, 0.96);
  fasciaLeft.rotation.z = slopeAngle;
  fasciaLeft.castShadow = true;
  house.add(fasciaLeft);

  const fasciaRight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.6, 0.28, 0.16)), darkTimberMat);
  fasciaRight.position.set(2.38, 4.55, 0.96);
  fasciaRight.rotation.z = -slopeAngle;
  fasciaRight.castShadow = true;
  house.add(fasciaRight);

  // Ridge cap beam & ornamental gable peak finial (exact flag_0966be8e.jpg silhouette!)
  const ridgeCap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.24, 4.75)), darkTimberMat);
  ridgeCap.position.set(0, 6.26, -1.32);
  house.add(ridgeCap);

  const peakCrown = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.56, 0.28)), darkTimberMat);
  peakCrown.position.set(0, 6.45, 0.96);
  peakCrown.castShadow = true;
  house.add(peakCrown);

  // Secondary Stepped Rear-Right Gable (seen in flag_0966be8e.jpg & DSCF1781!)
  const rearGableGroup = new THREE.Group();
  rearGableGroup.position.set(1.9, 3.6, -2.7);
  const rearTri = new THREE.Mesh(
    trackGeo(new THREE.ExtrudeGeometry(gableShape, { depth: 2.2, bevelEnabled: false })),
    whiteStuccoMat
  );
  rearTri.scale.set(0.72, 0.92, 1);
  rearTri.position.set(0, 0, -2.1);
  rearGableGroup.add(rearTri);
  const rSlopeL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.8, 0.18, 2.7)), darkRoofMat);
  rSlopeL.position.set(-1.55, 1.38, -0.9);
  rSlopeL.rotation.z = slopeAngle;
  rSlopeL.castShadow = true;
  rearGableGroup.add(rSlopeL);
  const rSlopeR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.8, 0.18, 2.7)), darkRoofMat);
  rSlopeR.position.set(1.55, 1.38, -0.9);
  rSlopeR.rotation.z = -slopeAngle;
  rSlopeR.castShadow = true;
  rearGableGroup.add(rSlopeR);
  const rCrown = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.52, 0.24)), darkTimberMat);
  rCrown.position.set(0, 2.86, 0.35);
  rearGableGroup.add(rCrown);
  house.add(rearGableGroup);

  // --- SIGNATURE PENTAGON ATTIC WINDOW (Exact match to flag_0966be8e.jpg!) ---
  const atticShape = new THREE.Shape();
  atticShape.moveTo(0, 0.72);
  atticShape.lineTo(0.62, 0.22);
  atticShape.lineTo(0.56, -0.45);
  atticShape.lineTo(-0.56, -0.45);
  atticShape.lineTo(-0.62, 0.22);
  atticShape.closePath();

  const atticFrame = new THREE.Mesh(
    trackGeo(new THREE.ExtrudeGeometry(atticShape, { depth: 0.14, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.02 })),
    darkTimberMat
  );
  atticFrame.position.set(0, 4.18, 0.11);
  house.add(atticFrame);

  const atticGlass = new THREE.Mesh(trackGeo(new THREE.ShapeGeometry(atticShape)), windowGlowMat);
  atticGlass.scale.set(0.84, 0.84, 1);
  atticGlass.position.set(0, 4.17, 0.28);
  house.add(atticGlass);

  // Mullion triangular dividers inside pentagon window
  const mulV = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.045, 0.96, 0.04)), darkTimberMat);
  mulV.position.set(0, 4.15, 0.3);
  house.add(mulV);
  for (const ang of [-0.62, 0.62]) {
    const mulD = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, 0.78, 0.04)), darkTimberMat);
    mulD.position.set(ang * 0.36, 4.02, 0.3);
    mulD.rotation.z = ang;
    house.add(mulD);
  }

  // --- Side Awning Roofs with Timber Brackets (matching flag_0966be8e.jpg) ---
  const rightAwning = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 0.14, 1.3)), darkRoofMat);
  rightAwning.position.set(2.95, 2.75, 0.62);
  rightAwning.rotation.x = 0.42;
  rightAwning.castShadow = true;
  house.add(rightAwning);
  for (const bx of [2.25, 3.65]) {
    const bracket = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.1, 0.72, 0.1)), darkTimberMat);
    bracket.position.set(bx, 2.38, 0.42);
    bracket.rotation.x = 0.56;
    house.add(bracket);
  }

  const leftAwning = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.2, 0.14, 1.25)), darkRoofMat);
  leftAwning.position.set(-3.35, 2.75, 0.62);
  leftAwning.rotation.x = 0.4;
  leftAwning.castShadow = true;
  house.add(leftAwning);

  // --- OPEN INDUSTRIAL COFFEE BAR INTERIOR ---
  const interiorBackMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b2c22, roughness: 0.92 }));
  const intBack = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(5.2, 2.9)), interiorBackMat);
  intBack.position.set(-0.3, 1.5, -2.95);
  house.add(intBack);

  // Backlit KOJI Menu Board
  const menuPlane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.75, 0.88)),
    trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.menuBoard,
        emissiveMap: textures.menuBoard,
        emissive: 0xffd299,
        emissiveIntensity: 0.68,
        roughness: 0.4,
      })
    )
  );
  menuPlane.position.set(-0.35, 2.02, -2.86);
  house.add(menuPlane);

  // Warm Oak Coffee Counter
  const counterBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 0.96, 0.78)), woodMat);
  counterBase.position.set(-0.4, 0.56, -0.92);
  counterBase.castShadow = true;
  counterBase.receiveShadow = true;
  house.add(counterBase);

  const counterTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.32, 0.08, 0.9)), darkTimberMat);
  counterTop.position.set(-0.4, 1.08, -0.9);
  counterTop.receiveShadow = true;
  house.add(counterTop);

  // Metallic Espresso Machine
  const chromeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd8dce0, roughness: 0.2, metalness: 0.92 }));
  const espresso = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.62, 0.42, 0.46)), chromeMat);
  espresso.position.set(-1.15, 1.33, -0.92);
  espresso.castShadow = true;
  house.add(espresso);
  const espressoHead = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.5, 0.14, 0.2)), darkTimberMat);
  espressoHead.position.set(-1.15, 1.24, -0.66);
  house.add(espressoHead);

  // Bar frame & Right Window frame
  const barTopBeam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.7, 0.12, 0.44)), darkTimberMat);
  barTopBeam.position.set(-0.45, 2.66, 0.02);
  house.add(barTopBeam);

  const rightWinGlass = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.4, 1.38)), windowGlowMat);
  rightWinGlass.position.set(2.85, 1.82, 0.08);
  house.add(rightWinGlass);

  const rightWinFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.5, 0.08, 0.14)), darkTimberMat);
  rightWinFrame.position.set(2.85, 1.12, 0.14);
  house.add(rightWinFrame);

  // Hanging Edison Pendant Lights inside Coffee Bar + Terrace
  const bulbMeshes: THREE.Mesh[] = [];
  const bulbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffe4ad,
      emissive: 0xffa834,
      emissiveIntensity: 1.5,
      roughness: 0.15,
    })
  );
  const bulbCoords: Array<[number, number, number]> = [
    [-1.15, 2.15, -0.6],
    [-0.35, 2.22, -0.6],
    [0.45, 2.15, -0.6],
    [0.4, 2.38, 1.0],
    [2.1, 2.38, 1.0],
  ];
  for (const [bx, by, bz] of bulbCoords) {
    const cord = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.01, 0.01, 0.65, 6)), blackSteelMat);
    cord.position.set(bx, by + 0.32, bz);
    house.add(cord);
    const bulb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.075, 10, 10)), bulbMat);
    bulb.position.set(bx, by, bz);
    bulbMeshes.push(bulb);
    house.add(bulb);
  }

  // --- ICONIC KOJI GREEN SIGNBOARD (flag_0966be8e.jpg left logo bar) ---
  const signMesh = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.95, 0.64, 0.08)),
    trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.kojiSign,
        roughness: 0.38,
        metalness: 0.25,
      })
    )
  );
  signMesh.position.set(-3.28, 2.12, 0.26);
  signMesh.castShadow = true;
  house.add(signMesh);

  // --- ANIMATED RIPPLING "Coffee Break" FLAG BANNER ---
  const flagPole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.03, 0.03, 1.65, 8)), blackSteelMat);
  flagPole.rotation.z = -0.35;
  flagPole.position.set(4.15, 2.95, 0.65);
  house.add(flagPole);

  const flagGeo = trackGeo(new THREE.PlaneGeometry(1.55, 0.66, 16, 4));
  const flagBaseZ = new Float32Array(flagGeo.attributes.position.count);
  for (let i = 0; i < flagGeo.attributes.position.count; i++) {
    flagBaseZ[i] = flagGeo.attributes.position.getZ(i);
  }
  const flagMesh = new THREE.Mesh(
    flagGeo,
    trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.coffeeBreakFlag,
        roughness: 0.85,
        side: THREE.DoubleSide,
      })
    )
  );
  flagMesh.position.set(4.92, 3.05, 0.86);
  flagMesh.rotation.y = -0.22;
  flagMesh.castShadow = true;
  house.add(flagMesh);

  // --- BLACK EXPANDED WIRE-MESH SLIDING FENCE (Authentic DSCF1781 detail!) ---
  const fenceGroup = new THREE.Group();
  fenceGroup.position.set(0, 0.08, 2.02);
  scene.add(fenceGroup);

  const meshMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e2220,
      alphaMap: textures.meshFenceAlpha,
      alphaTest: 0.35,
      roughness: 0.55,
      metalness: 0.65,
      side: THREE.DoubleSide,
    })
  );

  const addFencePanel = (x: number, w: number, h: number) => {
    const panel = new THREE.Group();
    panel.position.x = x;
    const screen = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w - 0.08, h - 0.08)), meshMat);
    screen.position.y = h / 2;
    screen.castShadow = true;
    panel.add(screen);
    const top = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, 0.055, 0.055)), blackSteelMat);
    top.position.y = h;
    panel.add(top);
    const bot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, 0.055, 0.055)), blackSteelMat);
    bot.position.y = 0.04;
    panel.add(bot);
    for (const sx of [-w / 2, w / 2]) {
      const post = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, h + 0.06, 0.06)), blackSteelMat);
      post.position.set(sx, h / 2, 0);
      post.castShadow = true;
      panel.add(post);
    }
    fenceGroup.add(panel);
  };

  addFencePanel(-3.3, 2.55, 1.48);
  addFencePanel(2.9, 3.2, 1.48);
  // Sliding center gate slightly ajar inviting visitors inside
  addFencePanel(-0.85, 2.2, 1.48);

  // --- CONCRETE PLANTER BOXES & LUSH TROPICAL FOLIAGE ---
  const leafGeo = trackGeo(createCurvedLeafGeo());

  const rightPlanter = buildTropicalPlanter(1.75, 0.72, 0.72, textures.concreteColor, leafGeo, 14);
  rightPlanter.position.set(2.85, 0.08, 1.38);
  scene.add(rightPlanter);

  const leftPlanter = buildTropicalPlanter(1.5, 0.68, 0.72, textures.concreteColor, leafGeo, 12);
  leftPlanter.position.set(-3.15, 0.08, 1.38);
  scene.add(leftPlanter);

  // Giant tropical plants along left neighbor concrete wall (DSCF1773 & DSCF1774!)
  const leftWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.8, 2.55, 0.34)), concreteMat);
  leftWall.position.set(-7.6, 1.28, 1.65);
  leftWall.castShadow = true;
  leftWall.receiveShadow = true;
  scene.add(leftWall);

  const bigWallPlants = buildTropicalPlanter(4.2, 1.0, 0.45, textures.concreteColor, leafGeo, 20);
  bigWallPlants.position.set(-7.2, 0.02, 2.35);
  bigWallPlants.scale.set(1.25, 1.6, 1.25);
  scene.add(bigWallPlants);

  // --- GIANT SHADY FRONT TREE + RIGHT FRAMING TREE (InstancedMesh Canopy!) ---
  const barkMat = trackMat(new THREE.MeshStandardMaterial({ map: textures.barkColor, roughness: 0.94 }));
  const canopyGroup = new THREE.Group();
  scene.add(canopyGroup);

  const buildTreeTrunk = (base: THREE.Vector3, branches: THREE.Vector3[][]) => {
    for (const pts of branches) {
      const curve = new THREE.CatmullRomCurve3(pts.map((p) => p.clone().add(base)));
      const radiusBottom = pts === branches[0] ? 0.32 : 0.16;
      const geo = trackGeo(new THREE.TubeGeometry(curve, 14, radiusBottom, 8, false));
      const mesh = new THREE.Mesh(geo, barkMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);
    }
  };

  // Hero front-left tree (DSCF1778 & DSCF1781 exact placement!)
  buildTreeTrunk(new THREE.Vector3(-2.65, 0, 2.75), [
    [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.08, 1.8, -0.05),
      new THREE.Vector3(0.32, 3.6, -0.1),
      new THREE.Vector3(0.85, 5.4, -0.2),
    ],
    [
      new THREE.Vector3(0.28, 3.5, -0.1),
      new THREE.Vector3(-0.95, 4.9, 0.25),
      new THREE.Vector3(-2.2, 6.2, 0.4),
    ],
    [
      new THREE.Vector3(0.45, 4.2, -0.15),
      new THREE.Vector3(1.85, 5.6, 0.0),
      new THREE.Vector3(3.1, 6.6, -0.2),
    ],
  ]);

  // Right framing giant canopy tree (flag_0966be8e.jpg!)
  buildTreeTrunk(new THREE.Vector3(5.9, 0, 1.5), [
    [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(-0.1, 2.1, 0.05),
      new THREE.Vector3(-0.35, 4.4, 0.0),
      new THREE.Vector3(-1.1, 6.3, -0.2),
    ],
    [
      new THREE.Vector3(-0.3, 4.2, 0),
      new THREE.Vector3(0.95, 5.6, 0.3),
      new THREE.Vector3(2.2, 6.5, 0.1),
    ],
  ]);

  // Utility Pole + Overhead Catenary Wires (Authentic Indonesian Griya Shanta street!)
  const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 8.2, 10)), blackSteelMat);
  pole.position.set(-3.35, 4.1, 2.95);
  pole.castShadow = true;
  scene.add(pole);

  const wireMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x1a1c1b }));
  const addCable = (a: [number, number, number], b: [number, number, number], sag: number) => {
    const mid: [number, number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - sag, (a[2] + b[2]) / 2];
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(...a),
      new THREE.Vector3(...mid),
      new THREE.Vector3(...b),
    ]);
    const cable = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(curve, 18, 0.015, 4, false)), wireMat);
    scene.add(cable);
  };
  addCable([-18, 7.6, 3.2], [-3.35, 7.5, 2.95], 0.55);
  addCable([-3.35, 7.5, 2.95], [18, 7.8, 3.1], 0.85);
  addCable([-3.35, 6.8, 2.95], [0.4, 5.4, 0.1], 0.38);

  // Instanced foliage cards for natural billowing komorebi canopy
  const foliageMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })
  );
  const foliageClusterGeo = trackGeo(new THREE.DodecahedronGeometry(0.68, 1));
  const foliageCount = 148;
  const foliageMesh = new THREE.InstancedMesh(foliageClusterGeo, foliageMat, foliageCount);
  foliageMesh.castShadow = !isSoftwareGl;
  foliageMesh.receiveShadow = true;

  const foliageCenters: Array<{ pos: THREE.Vector3; radius: number; count: number }> = [
    { pos: new THREE.Vector3(-2.4, 6.2, 2.9), radius: 2.35, count: 46 },
    { pos: new THREE.Vector3(0.4, 6.9, 2.3), radius: 1.9, count: 28 },
    { pos: new THREE.Vector3(5.2, 6.7, 1.4), radius: 2.55, count: 48 },
    { pos: new THREE.Vector3(-10.5, 5.2, -3.5), radius: 2.6, count: 14 },
    { pos: new THREE.Vector3(12.2, 5.6, -4.5), radius: 2.8, count: 12 },
  ];
  const greenPalette = [0x3d6241, 0x4c774d, 0x2f5235, 0x628c5c, 0x3b5e3c];
  let fi = 0;
  for (const c of foliageCenters) {
    for (let j = 0; j < c.count && fi < foliageCount; j++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = Math.cbrt(Math.random()) * c.radius;
      _dummy.position.set(
        c.pos.x + r * Math.sin(phi) * Math.cos(theta) * 1.35,
        c.pos.y + r * Math.cos(phi) * 0.68,
        c.pos.z + r * Math.sin(phi) * Math.sin(theta) * 1.05
      );
      _dummy.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      const sc = 0.58 + Math.random() * 0.68;
      _dummy.scale.set(sc * 1.25, sc * 0.72, sc * 1.1);
      _dummy.updateMatrix();
      foliageMesh.setMatrixAt(fi, _dummy.matrix);
      _color.setHex(greenPalette[Math.floor(Math.random() * greenPalette.length)]);
      foliageMesh.setColorAt(fi, _color);
      fi++;
    }
  }
  foliageMesh.instanceMatrix.needsUpdate = true;
  if (foliageMesh.instanceColor) foliageMesh.instanceColor.needsUpdate = true;
  foliageMesh.computeBoundingSphere();
  canopyGroup.add(foliageMesh);

  // --- STREET PROPS: 2 Classic Scooters (with white helmet!) ---
  const blackScooter = buildScooter(0x1e2124, 0x161617, true, textures.softShadow);
  blackScooter.position.set(-1.7, 0.06, 3.15);
  blackScooter.rotation.y = 1.22;
  scene.add(blackScooter);

  const creamScooter = buildScooter(0xd9cab2, 0x5c3d28, false, textures.softShadow);
  creamScooter.position.set(2.45, 0.06, 3.35);
  creamScooter.rotation.y = -1.1;
  scene.add(creamScooter);

  // --- OUTDOOR TERRACE BENCH, COFFEE TABLE, CUPS & MEGAPHONE EASTER EGG ---
  const terraceProps = new THREE.Group();
  terraceProps.position.set(1.1, 0.08, 1.25);
  scene.add(terraceProps);

  const benchSeat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.42, 0.07, 0.42)), woodMat);
  benchSeat.position.set(0, 0.44, -0.15);
  benchSeat.castShadow = true;
  benchSeat.receiveShadow = true;
  terraceProps.add(benchSeat);

  for (const lx of [-0.56, 0.56]) {
    const leg = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 0.44, 0.36)), blackSteelMat);
    leg.position.set(lx, 0.22, -0.15);
    leg.castShadow = true;
    terraceProps.add(leg);
  }

  // Low wooden coffee stool/table
  const tableTop = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.05, 16)), woodMat);
  tableTop.position.set(0.05, 0.4, 0.38);
  tableTop.castShadow = true;
  terraceProps.add(tableTop);
  const tableLeg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.04, 0.06, 0.4, 8)), blackSteelMat);
  tableLeg.position.set(0.05, 0.2, 0.38);
  terraceProps.add(tableLeg);

  // 2 Ceramic Coffee Cups on table
  const cupMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf4f0e6, roughness: 0.28 }));
  for (const cx of [-0.07, 0.14]) {
    const cup = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.048, 0.038, 0.095, 12)), cupMat);
    cup.position.set(cx, 0.47, 0.38 + (cx > 0 ? 0.05 : -0.04));
    terraceProps.add(cup);
  }

  // Playful Megaphone Easter Egg (nod to the user's real morning run briefing!)
  const megaGroup = new THREE.Group();
  megaGroup.position.set(-0.46, 0.54, -0.12);
  megaGroup.rotation.set(0.08, 0.5, 0.14);
  const megaCone = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(0.11, 0.26, 14, 1, true)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xf5f2ea, roughness: 0.35, side: THREE.DoubleSide }))
  );
  megaCone.rotation.z = -Math.PI / 2;
  megaGroup.add(megaCone);
  const megaRim = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.11, 0.012, 8, 16)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xe8751a, roughness: 0.4 }))
  );
  megaRim.rotation.y = Math.PI / 2;
  megaRim.position.x = 0.13;
  megaGroup.add(megaRim);
  const megaHandle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.035, 0.12, 0.035)), blackSteelMat);
  megaHandle.position.set(-0.08, -0.06, 0);
  megaGroup.add(megaHandle);
  terraceProps.add(megaGroup);

  // --- NEIGHBORING GRIYA SHANTA HOUSE (Mint stucco + terracotta roof, DSCF1784!) ---
  const neighbor = new THREE.Group();
  neighbor.position.set(8.8, 0, -1.6);
  const mintMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc2d5cd, roughness: 0.9 }));
  const terracottaMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb96a4d, roughness: 0.85 }));
  const nBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.8, 3.6, 5.2)), mintMat);
  nBody.position.y = 1.8;
  nBody.castShadow = true;
  nBody.receiveShadow = true;
  neighbor.add(nBody);
  const nRoof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(5.2, 2.3, 4)), terracottaMat);
  nRoof.rotation.y = Math.PI / 4;
  nRoof.position.y = 4.72;
  nRoof.castShadow = true;
  neighbor.add(nRoof);
  scene.add(neighbor);

  // Subtle Left Distant House Silhouette so alley continues naturally
  const leftHouse = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(6.2, 4.1, 5.0)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xd8d3c8, roughness: 0.92 }))
  );
  leftHouse.position.set(-10.2, 2.05, -2.5);
  leftHouse.receiveShadow = true;
  scene.add(leftHouse);
  const leftHouseRoof = new THREE.Mesh(
    trackGeo(new THREE.ConeGeometry(4.8, 1.9, 4)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x4b4742, roughness: 0.9 }))
  );
  leftHouseRoof.rotation.y = Math.PI / 4;
  leftHouseRoof.position.set(-10.2, 5.02, -2.5);
  scene.add(leftHouseRoof);

  // --- 4D DRIFTING LEAVES (InstancedMesh) ---
  const fallingLeafGeo = trackGeo(new THREE.PlaneGeometry(0.16, 0.08));
  const fallingLeafMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65, side: THREE.DoubleSide })
  );
  const leafCount = 26;
  const fallingLeavesMesh = new THREE.InstancedMesh(fallingLeafGeo, fallingLeafMat, leafCount);
  fallingLeavesMesh.frustumCulled = false;
  const leafData: LeafParticle[] = [];
  const leafTints = [0x5e835c, 0x7b9f74, 0xe8751a, 0x3b6340];
  for (let i = 0; i < leafCount; i++) {
    leafData.push({
      x: (Math.random() - 0.5) * 14,
      y: 0.8 + Math.random() * 6.5,
      z: 0.5 + Math.random() * 4.5,
      vx: -0.35 - Math.random() * 0.4,
      vy: -0.32 - Math.random() * 0.25,
      vz: (Math.random() - 0.5) * 0.2,
      rotX: Math.random() * Math.PI,
      rotY: Math.random() * Math.PI,
      rotZ: Math.random() * Math.PI,
      vRot: 0.8 + Math.random() * 1.4,
      phase: Math.random() * Math.PI * 2,
      scale: 0.7 + Math.random() * 0.7,
    });
    _color.setHex(leafTints[i % leafTints.length]);
    fallingLeavesMesh.setColorAt(i, _color);
  }
  if (fallingLeavesMesh.instanceColor) fallingLeavesMesh.instanceColor.needsUpdate = true;
  scene.add(fallingLeavesMesh);

  // --- 4D RISING COFFEE STEAM SPRITES (Espresso bar + Terrace cup) ---
  const steamParticles: SteamParticle[] = [];
  const steamOrigins: Array<[number, number, number]> = [
    [-1.1, 1.58, -0.75],
    [-0.95, 1.58, -0.72],
    [1.03, 0.58, 1.62],
    [1.24, 0.58, 1.66],
  ];
  for (let i = 0; i < 12; i++) {
    const o = steamOrigins[i % steamOrigins.length];
    const mat = trackMat(
      new THREE.SpriteMaterial({
        map: textures.particleGlow,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(o[0], o[1], o[2]);
    scene.add(sprite);
    steamParticles.push({
      sprite,
      originX: o[0],
      originY: o[1],
      originZ: o[2],
      life: (i % 3) / 3,
      speed: 0.28 + (i % 3) * 0.06,
      phase: i * 1.1,
    });
  }

  // --- 4D FLOATING POLLEN / GOLDEN DUST / FIREFLIES ---
  const moteCount = 60;
  const motePos = new Float32Array(moteCount * 3);
  const moteBase = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    const x = (Math.random() - 0.5) * 16;
    const y = 0.6 + Math.random() * 5.8;
    const z = -1.2 + Math.random() * 6.5;
    motePos[i * 3] = x;
    motePos[i * 3 + 1] = y;
    motePos[i * 3 + 2] = z;
    moteBase[i * 3] = x;
    moteBase[i * 3 + 1] = y;
    moteBase[i * 3 + 2] = z;
  }
  const moteGeo = trackGeo(new THREE.BufferGeometry());
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = trackMat(
    new THREE.PointsMaterial({
      map: textures.particleGlow,
      color: MOOD_PALETTES.morning.moteColor,
      size: 0.22,
      transparent: true,
      opacity: MOOD_PALETTES.morning.moteOpacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const motes = new THREE.Points(moteGeo, moteMat);
  scene.add(motes);

  // --- 4D GLIDING MORNING BIRDS HIGH ABOVE ROOFTOPS ---
  const birds: BirdAgent[] = [];
  const wingGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.025, 0.14));
  wingGeo.translate(0.16, 0, 0);
  const birdMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x262e29 }));
  for (let i = 0; i < 5; i++) {
    const g = new THREE.Group();
    const lWing = new THREE.Mesh(wingGeo, birdMat);
    lWing.rotation.y = Math.PI;
    const rWing = new THREE.Mesh(wingGeo, birdMat);
    g.add(lWing, rWing);
    scene.add(g);
    birds.push({
      group: g,
      leftWing: lWing,
      rightWing: rWing,
      radius: 7.5 + i * 1.9,
      height: 8.6 + (i % 3) * 1.15,
      speed: 0.18 + (i % 3) * 0.045,
      angle: i * 1.25,
      flapRate: 4.5 + (i % 2) * 1.2,
    });
  }

  // --- INTERACTIVE 5D RAYCAST HOTSPOT PROXIES (Layer 1) ---
  const addHotspot = (id: KojiHotspotId, size: [number, number, number], pos: [number, number, number]) => {
    const mesh = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(...size)),
      trackMat(new THREE.MeshBasicMaterial({ visible: false }))
    );
    mesh.position.set(...pos);
    mesh.layers.set(1);
    mesh.userData = { hotspotId: id };
    scene.add(mesh);
    hotspots.push(mesh);
  };
  addHotspot('bar', [3.2, 1.9, 1.4], [-0.4, 1.55, -0.5]);
  addHotspot('attic', [1.6, 1.6, 0.9], [0, 4.18, 0.25]);
  addHotspot('bench', [1.9, 1.2, 1.2], [1.1, 0.72, 1.3]);
  addHotspot('scooter', [1.6, 1.4, 1.9], [-1.7, 0.75, 3.15]);

  // Smooth runtime state
  let curFogDensity = MOOD_PALETTES.morning.fogDensity;
  const _curSunPos = new THREE.Vector3(...MOOD_PALETTES.morning.sunPos);
  const _targetSunPos = new THREE.Vector3(...MOOD_PALETTES.morning.sunPos);

  const update = (elapsed: number, delta: number, mood: KojiMood, breeze: number) => {
    const pal = MOOD_PALETTES[mood];
    const k = Math.min(1, delta * 2.4);

    // Smooth atmospheric sky/lighting transition
    skyUniforms.topColor.value.lerp(_targetSkyTop.set(pal.skyTop), k);
    skyUniforms.bottomColor.value.lerp(_targetSkyBottom.set(pal.skyBottom), k);

    const fog = scene.fog as THREE.FogExp2;
    fog.color.lerp(_targetFog.set(pal.fog), k);
    curFogDensity = THREE.MathUtils.lerp(curFogDensity, pal.fogDensity, k);
    fog.density = curFogDensity;

    sunLight.color.lerp(_targetSunColor.set(pal.sunColor), k);
    sunLight.intensity = THREE.MathUtils.lerp(sunLight.intensity, pal.sunIntensity, k);
    _targetSunPos.set(...pal.sunPos);
    _curSunPos.lerp(_targetSunPos, k);
    sunLight.position.copy(_curSunPos);

    hemiLight.color.lerp(_targetHemiSky.set(pal.hemiSky), k);
    hemiLight.groundColor.lerp(_targetHemiGround.set(pal.hemiGround), k);
    hemiLight.intensity = THREE.MathUtils.lerp(hemiLight.intensity, pal.hemiIntensity, k);
    rimLight.intensity = THREE.MathUtils.lerp(rimLight.intensity, pal.rimIntensity, k);

    const flicker = 1 + Math.sin(elapsed * 2.4) * 0.04;
    barLight.intensity = THREE.MathUtils.lerp(barLight.intensity, pal.interiorIntensity * flicker, k);
    porchLight.intensity = THREE.MathUtils.lerp(porchLight.intensity, pal.interiorIntensity * 0.72 * flicker, k);
    atticLight.intensity = THREE.MathUtils.lerp(atticLight.intensity, pal.interiorIntensity * 0.45, k);
    windowGlowMat.emissiveIntensity = THREE.MathUtils.lerp(
      windowGlowMat.emissiveIntensity,
      pal.emissiveBoost,
      k
    );
    bulbMat.emissiveIntensity = mood === 'morning' ? 0.65 : mood === 'dusk' ? 1.8 : 2.6;

    moteMat.color.lerp(_targetSunColor.set(pal.moteColor), k);
    moteMat.opacity = THREE.MathUtils.lerp(moteMat.opacity, pal.moteOpacity, k);

    // Subtle tree canopy breeze sway
    const windAmp = 0.012 + breeze * 0.036;
    canopyGroup.rotation.z = Math.sin(elapsed * (0.7 + breeze * 1.1)) * windAmp;
    canopyGroup.rotation.x = Math.cos(elapsed * (0.55 + breeze * 0.8)) * windAmp * 0.6;

    // Animated waving Coffee Break fabric banner
    const fPos = flagGeo.attributes.position;
    for (let i = 0; i < fPos.count; i++) {
      const fx = fPos.getX(i);
      const pinWeight = THREE.MathUtils.clamp((fx + 0.775) / 1.55, 0, 1);
      const wave =
        Math.sin(elapsed * (2.6 + breeze * 3.8) - fx * 3.8) * (0.04 + breeze * 0.1) * pinWeight;
      fPos.setZ(i, flagBaseZ[i] + wave);
    }
    fPos.needsUpdate = true;

    // Gentle bulb sway in breeze
    for (let i = 0; i < bulbMeshes.length; i++) {
      bulbMeshes[i].position.x = bulbCoords[i][0] + Math.sin(elapsed * 1.4 + i) * 0.015 * (0.4 + breeze);
    }

    // Falling drifting canopy leaves
    const windPush = 0.45 + breeze * 1.7;
    for (let i = 0; i < leafCount; i++) {
      const l = leafData[i];
      l.x += (l.vx * windPush + Math.sin(elapsed * 1.6 + l.phase) * 0.25) * delta;
      l.y += l.vy * delta;
      l.z += l.vz * delta;
      l.rotX += l.vRot * delta;
      l.rotY += l.vRot * 0.7 * delta;
      if (l.y < 0.08 || l.x < -8.5) {
        l.x = 1.5 + Math.random() * 6.5;
        l.y = 5.6 + Math.random() * 2.2;
        l.z = 0.8 + Math.random() * 3.4;
      }
      _dummy.position.set(l.x, l.y, l.z);
      _dummy.rotation.set(l.rotX, l.rotY, l.rotZ);
      _dummy.scale.setScalar(l.scale);
      _dummy.updateMatrix();
      fallingLeavesMesh.setMatrixAt(i, _dummy.matrix);
    }
    fallingLeavesMesh.instanceMatrix.needsUpdate = true;

    // Rising coffee steam puffs
    for (const s of steamParticles) {
      s.life += s.speed * delta;
      if (s.life > 1) s.life = 0;
      const drift = Math.sin(elapsed * 1.5 + s.phase + s.life * 2.2) * (0.08 + breeze * 0.16);
      s.sprite.position.set(
        s.originX + drift + breeze * s.life * 0.25,
        s.originY + s.life * 0.78,
        s.originZ
      );
      const sc = 0.16 + s.life * 0.34;
      s.sprite.scale.set(sc, sc, 1);
      (s.sprite.material as THREE.SpriteMaterial).opacity =
        Math.sin(s.life * Math.PI) * (mood === 'night' ? 0.38 : 0.28);
    }

    // Floating dust / firefly motes
    const mp = moteGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < moteCount; i++) {
      const bx = moteBase[i * 3];
      const by = moteBase[i * 3 + 1];
      const bz = moteBase[i * 3 + 2];
      mp.setXYZ(
        i,
        bx + Math.sin(elapsed * 0.45 + i) * 0.35,
        by + Math.cos(elapsed * 0.38 + i * 1.7) * 0.28,
        bz + Math.sin(elapsed * 0.3 + i * 2.1) * 0.28
      );
    }
    mp.needsUpdate = true;

    // Gliding neighborhood birds
    for (const b of birds) {
      b.angle += b.speed * delta;
      b.group.position.set(
        Math.cos(b.angle) * b.radius,
        b.height + Math.sin(elapsed * 1.1 + b.angle) * 0.35,
        Math.sin(b.angle) * b.radius * 0.55 - 2.0
      );
      b.group.rotation.y = -b.angle;
      const flap = Math.sin(elapsed * b.flapRate + b.radius) * 0.48;
      b.leftWing.rotation.z = -flap;
      b.rightWing.rotation.z = flap;
      b.group.visible = mood !== 'night';
    }
  };

  return {
    scene,
    hotspots,
    update,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
