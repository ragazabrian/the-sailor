import * as THREE from 'three';
import { MaterialPalette } from '../graphics/ProceduralTextures';
import { ColliderBox } from '../physics/CharacterController';
import { PendulumSolver } from '../physics/PendulumSolver';
import { OceanField } from '../physics/OceanField';

export interface InteractableTarget {
  id: 'tea' | 'note' | 'radio' | 'chart' | 'hatch' | 'breaker';
  label: string;
  position: THREE.Vector3;
  waypoint: THREE.Vector3;
  maxDist: number;
}

export interface FloatingBeacon {
  id: number;
  name: string;
  mesh: THREE.Group;
  light: THREE.PointLight;
  baseX: number;
  baseZ: number;
  locked: boolean;
  ring: THREE.Mesh;
}

export interface StationBuild {
  stationRoot: THREE.Group;
  colliders: ColliderBox[];
  interactables: InteractableTarget[];
  hatchPivot: THREE.Group;
  beacons: FloatingBeacon[];
  ghostShip: THREE.Group;
  rainPoints: THREE.Points;
  steamPoints: THREE.Points;
  steamPositions: Float32Array;
  teaSteamActive: { value: boolean };
  mugLights: THREE.Mesh[];
  breakerLights: THREE.Mesh[];
  radioLed: THREE.Mesh;
  exteriorLanternLight: THREE.PointLight;
  interiorLanternLight: THREE.PointLight;
  updateParticles: (dt: number, time: number, windX: number, windZ: number, windSpeed: number, storm: number) => void;
  updateBeacons: (time: number, ocean: OceanField, storm: number) => void;
}

function makeBox(
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  castShadow = false,
  receiveShadow = true,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = castShadow;
  m.receiveShadow = receiveShadow;
  return m;
}

function buildHangingLantern(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  pendulums: PendulumSolver,
  outdoor: boolean,
  color = 0xf2944f,
  intensity = 6.5,
  distance = 11,
): THREE.PointLight {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, z);

  const cord = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.014, 0.56, 6),
    new THREE.MeshStandardMaterial({ color: 0x161b1d, roughness: 0.7, metalness: 0.8 }),
  );
  cord.position.y = -0.28;
  pivot.add(cord);

  const cage = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.13, 0.22, 8),
    new THREE.MeshStandardMaterial({ color: 0x2a2f32, wireframe: true, roughness: 0.5, metalness: 0.8 }),
  );
  cage.position.y = -0.62;
  pivot.add(cage);

  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.068, 10, 10),
    new THREE.MeshBasicMaterial({ color }),
  );
  bulb.position.y = -0.62;
  pivot.add(bulb);

  const light = new THREE.PointLight(color, intensity, distance, 1.5);
  light.position.y = -0.65;
  pivot.add(light);

  parent.add(pivot);
  pendulums.register(pivot, 0.65, outdoor, outdoor ? 1.4 : 1.9);
  return light;
}

export function buildStation(
  scene: THREE.Scene,
  mats: MaterialPalette,
  pendulums: PendulumSolver,
  isDoorOpen: () => boolean,
): StationBuild {
  const stationRoot = new THREE.Group();
  scene.add(stationRoot);

  const colliders: ColliderBox[] = [];
  const interactables: InteractableTarget[] = [];

  // ----- SUPPORT PILINGS INTO THE SEA -----
  const pilingMat = mats.darkIron;
  for (const px of [-4.2, 4.2]) {
    for (const pz of [-5.2, 3.2]) {
      const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 8, 12), pilingMat);
      piling.position.set(px, -4.0, pz);
      stationRoot.add(piling);
    }
  }

  // ----- INTERIOR FLOOR (Galley + Radio + Breaker Bay) -----
  const floor = makeBox(9.2, 0.22, 6.6, mats.deckSteel, 0, -0.11, 0.65, false, true);
  stationRoot.add(floor);

  // ----- INTERIOR CEILING -----
  const ceiling = makeBox(9.2, 0.18, 6.6, mats.darkIron, 0, 3.1, 0.65, false, false);
  stationRoot.add(ceiling);

  // ----- INTERIOR WALLS -----
  // South wall
  stationRoot.add(makeBox(9.2, 3.1, 0.22, mats.tealBulkhead, 0, 1.55, 3.85));
  colliders.push({ minX: -4.6, maxX: 4.6, minZ: 3.65, maxZ: 4.0 });

  // East wall
  stationRoot.add(makeBox(0.22, 3.1, 6.6, mats.tealBulkhead, 4.5, 1.55, 0.65));
  colliders.push({ minX: 4.35, maxX: 4.7, minZ: -2.65, maxZ: 3.9 });

  // West wall
  stationRoot.add(makeBox(0.22, 3.1, 6.6, mats.tealBulkhead, -4.5, 1.55, 0.65));
  colliders.push({ minX: -4.7, maxX: -4.35, minZ: -2.65, maxZ: 3.9 });

  // North wall (with doorway opening between x=-0.7 and x=0.7)
  stationRoot.add(makeBox(3.85, 3.1, 0.22, mats.tealBulkhead, -2.62, 1.55, -2.55));
  stationRoot.add(makeBox(3.85, 3.1, 0.22, mats.tealBulkhead, 2.62, 1.55, -2.55));
  stationRoot.add(makeBox(1.5, 0.8, 0.22, mats.tealBulkhead, 0, 2.7, -2.55));
  colliders.push({ minX: -4.6, maxX: -0.72, minZ: -2.72, maxZ: -2.38 });
  colliders.push({ minX: 0.72, maxX: 4.6, minZ: -2.72, maxZ: -2.38 });

  // ----- BULKHEAD HATCH DOOR (Animated Pivot) -----
  const hatchPivot = new THREE.Group();
  hatchPivot.position.set(-0.7, 0, -2.55);
  const hatchMesh = makeBox(1.38, 2.24, 0.14, mats.darkIron, 0.69, 1.12, 0, true, true);
  const hatchWheel = new THREE.Mesh(
    new THREE.TorusGeometry(0.18, 0.025, 8, 16),
    mats.rustYellow,
  );
  hatchWheel.position.set(1.05, 1.15, 0.11);
  hatchPivot.add(hatchMesh, hatchWheel);
  stationRoot.add(hatchPivot);

  colliders.push({
    id: 'hatch_door',
    minX: -0.72,
    maxX: 0.72,
    minZ: -2.7,
    maxZ: -2.4,
    active: () => !isDoorOpen(),
  });

  interactables.push({
    id: 'hatch',
    label: 'Open bulkhead hatch',
    position: new THREE.Vector3(0, 1.2, -2.45),
    waypoint: new THREE.Vector3(0, 1.62, -1.3),
    maxDist: 2.8,
  });

  // ----- GALLEY COUNTER (South-West Area) -----
  const counterBase = makeBox(2.9, 0.88, 0.85, mats.tealBulkhead, -1.6, 0.44, 3.25);
  const counterTop = makeBox(2.98, 0.06, 0.92, mats.stainless, -1.6, 0.91, 3.25);
  const cuttingBoard = makeBox(0.75, 0.035, 0.52, mats.wood, -1.3, 0.96, 3.22);
  stationRoot.add(counterBase, counterTop, cuttingBoard);
  colliders.push({ minX: -3.1, maxX: -0.1, minZ: 2.75, maxZ: 3.75 });

  // Electric stove coil
  const burner = new THREE.Mesh(
    new THREE.TorusGeometry(0.11, 0.018, 8, 20),
    new THREE.MeshBasicMaterial({ color: 0xff4922 }),
  );
  burner.rotation.x = Math.PI / 2;
  burner.position.set(-2.35, 0.955, 3.22);
  stationRoot.add(burner);

  // Kettle
  const kettle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.115, 0.19, 14),
    mats.stainless,
  );
  kettle.position.set(-2.35, 1.06, 3.22);
  stationRoot.add(kettle);

  // Two enamel mugs (blue-grey & cream)
  const mug1 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.052, 0.11, 14),
    new THREE.MeshStandardMaterial({ color: 0x45616d, roughness: 0.3, metalness: 0.1 }),
  );
  mug1.position.set(-1.42, 1.03, 3.2);
  const mug2 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.052, 0.11, 14),
    new THREE.MeshStandardMaterial({ color: 0xded7c3, roughness: 0.32, metalness: 0.05 }),
  );
  mug2.position.set(-1.18, 1.03, 3.24);
  stationRoot.add(mug1, mug2);

  // Tea surface indicators (glow slightly once poured)
  const teaDisc1 = new THREE.Mesh(
    new THREE.CircleGeometry(0.048, 12),
    new THREE.MeshBasicMaterial({ color: 0x3b1f0d }),
  );
  teaDisc1.rotation.x = -Math.PI / 2;
  teaDisc1.position.set(-1.42, 1.086, 3.2);
  teaDisc1.visible = false;
  const teaDisc2 = teaDisc1.clone();
  teaDisc2.position.set(-1.18, 1.086, 3.24);
  stationRoot.add(teaDisc1, teaDisc2);

  // Framed handwritten note above galley backsplash
  const noteFrame = makeBox(0.46, 0.56, 0.03, mats.crewNote, -1.3, 1.82, 3.72);
  stationRoot.add(noteFrame);

  interactables.push({
    id: 'tea',
    label: 'Pour two mugs of tea',
    position: new THREE.Vector3(-1.55, 1.05, 3.2),
    waypoint: new THREE.Vector3(-1.4, 1.62, 1.85),
    maxDist: 2.8,
  });

  interactables.push({
    id: 'note',
    label: 'Read Callum’s note',
    position: new THREE.Vector3(-1.3, 1.82, 3.65),
    waypoint: new THREE.Vector3(-1.25, 1.62, 2.0),
    maxDist: 2.7,
  });

  // Mess table & booth benches (South-East)
  stationRoot.add(makeBox(1.5, 0.08, 0.9, mats.wood, 1.9, 0.78, 2.4));
  stationRoot.add(makeBox(0.12, 0.78, 0.12, mats.darkIron, 1.9, 0.39, 2.4));
  colliders.push({ minX: 1.1, maxX: 2.7, minZ: 1.9, maxZ: 2.9 });

  // ----- RADIO CONSOLE (East Wall) -----
  stationRoot.add(makeBox(0.85, 0.85, 1.85, mats.tealBulkhead, 3.92, 0.425, -0.35));
  const radioBody = makeBox(0.55, 0.44, 0.96, mats.darkIron, 3.95, 1.07, -0.35);
  const radioFace = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.42), mats.radioFace);
  radioFace.rotation.y = -Math.PI / 2;
  radioFace.position.set(3.67, 1.07, -0.35);
  const radioLed = new THREE.Mesh(
    new THREE.SphereGeometry(0.032, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xe28955 }),
  );
  radioLed.position.set(3.66, 1.21, -0.68);
  stationRoot.add(radioBody, radioFace, radioLed);
  colliders.push({ minX: 3.45, maxX: 4.45, minZ: -1.35, maxZ: 0.65 });

  // Sea chart on East Wall
  const chartMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 1.02), mats.seaChart);
  chartMesh.rotation.y = -Math.PI / 2;
  chartMesh.position.set(4.36, 1.88, -0.35);
  stationRoot.add(chartMesh);

  interactables.push({
    id: 'radio',
    label: 'Tune shortwave receiver',
    position: new THREE.Vector3(3.7, 1.12, -0.35),
    waypoint: new THREE.Vector3(2.45, 1.62, -0.35),
    maxDist: 2.75,
  });

  interactables.push({
    id: 'chart',
    label: 'Inspect nautical chart',
    position: new THREE.Vector3(4.3, 1.88, -0.35),
    waypoint: new THREE.Vector3(2.6, 1.62, -0.35),
    maxDist: 3.1,
  });

  // ----- CONTROL BREAKER BAY (West Wall · Act IV) -----
  stationRoot.add(makeBox(0.65, 2.05, 1.35, mats.darkIron, -4.08, 1.025, -0.4));
  colliders.push({ minX: -4.45, maxX: -3.68, minZ: -1.15, maxZ: 0.35 });

  const breakerLights: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.14, 0.14),
      new THREE.MeshBasicMaterial({ color: 0xe2553a }),
    );
    lamp.position.set(-3.73, 1.48, -0.78 + i * 0.38);
    stationRoot.add(lamp);
    breakerLights.push(lamp);
  }

  interactables.push({
    id: 'breaker',
    label: 'Control breaker panel',
    position: new THREE.Vector3(-3.75, 1.35, -0.4),
    waypoint: new THREE.Vector3(-2.4, 1.62, -0.4),
    maxDist: 2.8,
  });

  // ----- EXTERIOR STORM CATWALK (North Deck) -----
  const catwalk = makeBox(11.4, 0.18, 4.4, mats.wetGrate, 0, -0.09, -4.85, false, true);
  stationRoot.add(catwalk);

  // Rusted yellow safety railings along North, West, and East edges
  const railHeight = 1.08;
  stationRoot.add(makeBox(11.4, 0.06, 0.06, mats.rustYellow, 0, railHeight, -7.0));
  stationRoot.add(makeBox(11.4, 0.04, 0.04, mats.rustYellow, 0, 0.56, -7.0));
  stationRoot.add(makeBox(0.06, 0.06, 4.4, mats.rustYellow, -5.68, railHeight, -4.85));
  stationRoot.add(makeBox(0.06, 0.06, 4.4, mats.rustYellow, 5.68, railHeight, -4.85));

  for (let rx = -5.68; rx <= 5.7; rx += 1.9) {
    stationRoot.add(makeBox(0.06, railHeight, 0.06, mats.rustYellow, rx, railHeight / 2, -7.0));
  }
  colliders.push({ minX: -6.0, maxX: 6.0, minZ: -7.15, maxZ: -6.65 });
  colliders.push({ minX: -5.95, maxX: -5.45, minZ: -7.1, maxZ: -2.6 });
  colliders.push({ minX: 5.45, maxX: 5.95, minZ: -7.1, maxZ: -2.6 });

  // Orange-and-white lifebuoy hanging on port railing
  const buoy = new THREE.Mesh(
    new THREE.TorusGeometry(0.32, 0.085, 10, 22),
    new THREE.MeshStandardMaterial({ color: 0xd95f2c, roughness: 0.55 }),
  );
  buoy.position.set(-2.9, 0.65, -6.92);
  stationRoot.add(buoy);

  // Overhead gantry mast above doorway
  stationRoot.add(makeBox(0.18, 3.2, 0.18, mats.darkIron, -1.8, 1.6, -6.9));
  stationRoot.add(makeBox(0.18, 3.2, 0.18, mats.darkIron, 1.8, 1.6, -6.9));
  stationRoot.add(makeBox(3.8, 0.16, 0.16, mats.darkIron, 0, 3.15, -6.9));

  // Hanging caged marine lanterns (Verlet pendulums)
  const interiorLanternLight = buildHangingLantern(stationRoot, -0.35, 3.02, 1.15, pendulums, false, 0xf59d56, 8.2, 12);
  buildHangingLantern(stationRoot, 2.55, 3.02, -0.35, pendulums, false, 0xe8a56d, 5.2, 8.5);
  const exteriorLanternLight = buildHangingLantern(stationRoot, 0, 3.1, -6.75, pendulums, true, 0xf2873d, 10.5, 18);

  // ----- 3 PHANTOM HARBOR BEACONS (Act III Sighting Targets) -----
  const beaconSpecs = [
    { id: 0, name: 'WEST SHOAL · 332°', x: -34, z: -56, color: 0xe2553a },
    { id: 1, name: 'NORTH CHANNEL · 002°', x: 3, z: -74, color: 0xf4a442 },
    { id: 2, name: 'EAST BUOY · 036°', x: 42, z: -58, color: 0x45c4a2 },
  ];

  const beacons: FloatingBeacon[] = beaconSpecs.map((spec) => {
    const g = new THREE.Group();
    g.position.set(spec.x, -3.5, spec.z);

    const tower = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.9, 5.2, 8),
      mats.darkIron,
    );
    tower.position.y = 2.4;
    g.add(tower);

    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.65, 12, 12),
      new THREE.MeshBasicMaterial({ color: spec.color }),
    );
    bulb.position.y = 5.4;
    g.add(bulb);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.15, 0.08, 8, 24),
      new THREE.MeshBasicMaterial({ color: spec.color, transparent: true, opacity: 0.65 }),
    );
    ring.position.y = 5.4;
    g.add(ring);

    const light = new THREE.PointLight(spec.color, 18, 45, 1.3);
    light.position.y = 5.6;
    g.add(light);

    scene.add(g);
    return {
      id: spec.id,
      name: spec.name,
      mesh: g,
      light,
      baseX: spec.x,
      baseZ: spec.z,
      locked: false,
      ring,
    };
  });

  // ----- GHOST FREIGHTER SILHOUETTE -----
  const ghostShip = new THREE.Group();
  const hullMat = new THREE.MeshBasicMaterial({ color: 0x050a0d, transparent: true, opacity: 0.88 });
  const hull = new THREE.Mesh(new THREE.BoxGeometry(28, 5.5, 6.2), hullMat);
  hull.position.y = 1.4;
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(6.5, 8.2, 5.4), hullMat);
  bridge.position.set(8.5, 7.2, 0);
  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 4.2, 10), hullMat);
  funnel.position.set(7.2, 12.6, 0);
  ghostShip.add(hull, bridge, funnel);
  ghostShip.position.set(-48, -3.5, -108);
  scene.add(ghostShip);

  // Soft radial sprite texture for rain & steam particles (no harsh squares)
  const spriteCanvas = document.createElement('canvas');
  spriteCanvas.width = 32;
  spriteCanvas.height = 32;
  const sCtx = spriteCanvas.getContext('2d')!;
  const grad = sCtx.createRadialGradient(16, 16, 1, 16, 16, 15);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(210,228,238,0.55)');
  grad.addColorStop(1, 'rgba(210,228,238,0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 32, 32);
  const softSpriteTex = new THREE.CanvasTexture(spriteCanvas);

  // Elongated soft streak sprite for driving rain
  const rainSpriteCanvas = document.createElement('canvas');
  rainSpriteCanvas.width = 16;
  rainSpriteCanvas.height = 64;
  const rCtx = rainSpriteCanvas.getContext('2d')!;
  const rGrad = rCtx.createLinearGradient(0, 0, 0, 64);
  rGrad.addColorStop(0, 'rgba(180,205,220,0)');
  rGrad.addColorStop(0.45, 'rgba(190,215,230,0.85)');
  rGrad.addColorStop(1, 'rgba(180,205,220,0)');
  rCtx.fillStyle = rGrad;
  rCtx.fillRect(6, 0, 4, 64);
  const rainSpriteTex = new THREE.CanvasTexture(rainSpriteCanvas);

  // ----- DIAGONAL RAIN PARTICLE FIELD -----
  const rainCount = 1200;
  const rainPos = new Float32Array(rainCount * 3);
  const respawnRain = (idx: number, randomY: boolean) => {
    let x = (Math.random() - 0.5) * 44;
    let z = -26 + Math.random() * 34;
    // Keep rain outside the station interior footprint
    if (x > -4.85 && x < 4.85 && z > -2.8 && z < 4.2) {
      z = -2.95 - Math.random() * 18;
    }
    rainPos[idx] = x;
    rainPos[idx + 1] = randomY ? Math.random() * 14 : 11 + Math.random() * 4;
    rainPos[idx + 2] = z;
  };
  for (let i = 0; i < rainCount; i++) {
    respawnRain(i * 3, true);
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.PointsMaterial({
    color: 0xaec2cf,
    map: rainSpriteTex,
    size: 0.42,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const rainPoints = new THREE.Points(rainGeo, rainMat);
  scene.add(rainPoints);

  // ----- KETTLE STEAM PARTICLE SYSTEM -----
  const steamCount = 48;
  const steamPositions = new Float32Array(steamCount * 3);
  for (let i = 0; i < steamCount; i++) {
    steamPositions[i * 3] = -2.35 + (Math.random() - 0.5) * 0.08;
    steamPositions[i * 3 + 1] = 1.15 + Math.random() * 0.8;
    steamPositions[i * 3 + 2] = 3.22 + (Math.random() - 0.5) * 0.08;
  }
  const steamGeo = new THREE.BufferGeometry();
  steamGeo.setAttribute('position', new THREE.BufferAttribute(steamPositions, 3));
  const steamMat = new THREE.PointsMaterial({
    color: 0xdedbd0,
    map: softSpriteTex,
    size: 0.16,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const steamPoints = new THREE.Points(steamGeo, steamMat);
  stationRoot.add(steamPoints);

  const teaSteamActive = { value: false };

  return {
    stationRoot,
    colliders,
    interactables,
    hatchPivot,
    beacons,
    ghostShip,
    rainPoints,
    steamPoints,
    steamPositions,
    teaSteamActive,
    mugLights: [teaDisc1, teaDisc2],
    breakerLights,
    radioLed,
    exteriorLanternLight,
    interiorLanternLight,
    updateParticles(dt, time, windX, windZ, windSpeed, storm) {
      // Rain advection
      rainMat.opacity = 0.2 + storm * 0.42;
      const rArr = rainGeo.attributes.position.array as Float32Array;
      const fallSpeed = 12.5 + storm * 6.5;
      for (let i = 0; i < rainCount; i++) {
        const idx = i * 3;
        rArr[idx] += windX * windSpeed * 0.35 * dt;
        rArr[idx + 1] -= fallSpeed * dt;
        rArr[idx + 2] += windZ * windSpeed * 0.35 * dt;
        const insideInterior =
          rArr[idx] > -4.75 && rArr[idx] < 4.75 && rArr[idx + 2] > -2.65 && rArr[idx + 2] < 4.05 && rArr[idx + 1] < 3.25;
        if (rArr[idx + 1] < -2.5 || insideInterior) {
          respawnRain(i * 3, false);
        }
      }
      rainGeo.attributes.position.needsUpdate = true;

      // Kettle steam buoyancy
      const sArr = steamGeo.attributes.position.array as Float32Array;
      for (let i = 0; i < steamCount; i++) {
        const idx = i * 3;
        sArr[idx + 1] += (0.38 + (i % 5) * 0.05) * dt;
        sArr[idx] += Math.sin(time * 2.1 + i) * 0.06 * dt;
        sArr[idx + 2] += Math.cos(time * 1.7 + i) * 0.05 * dt;
        if (sArr[idx + 1] > 2.05) {
          const toMug = teaSteamActive.value && i % 2 === 0;
          sArr[idx] = toMug ? (i % 4 === 0 ? -1.42 : -1.18) : -2.35;
          sArr[idx + 1] = toMug ? 1.1 : 1.16;
          sArr[idx + 2] = toMug ? 3.22 : 3.22;
        }
      }
      steamGeo.attributes.position.needsUpdate = true;
    },
    updateBeacons(time, ocean, storm) {
      for (const b of beacons) {
        const sample = ocean.sample(b.baseX, b.baseZ, time, storm);
        b.mesh.position.y = sample.height - 0.35;
        b.mesh.rotation.z = Math.atan2(sample.nx, sample.ny) * 0.45;
        b.mesh.rotation.x = -Math.atan2(sample.nz, sample.ny) * 0.45;
        const pulse = b.locked ? 0.55 : 0.75 + 0.65 * Math.pow(Math.max(0, Math.sin(time * 2.2 + b.id * 1.9)), 3);
        b.light.intensity = b.locked ? 10 : 22 * pulse;
        b.ring.visible = !b.locked;
        b.ring.lookAt(0, 1.6, -4);
      }
      // Slow ghostly drift across the horizon
      ghostShip.position.x = Math.sin(time * 0.025) * 62;
      ghostShip.position.y = ocean.sample(ghostShip.position.x, ghostShip.position.z, time, storm).height - 0.4;
    },
  };
}
