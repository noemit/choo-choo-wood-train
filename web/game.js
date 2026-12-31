import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// --- Warm Wooden Toy Audio Synthesizer (Web Audio API) ---
class ToySound {
  constructor() {
    this.ctx = null;
    this.lastChugBucket = -1;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      if (!this._iosPrimed) {
        this._iosPrimed = true;
        const buf = this.ctx.createBuffer(1, 1, 22050);
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.connect(this.ctx.destination);
        src.start(0);
      }
    }
  }

  // Warm two-tone wooden train whistle ("Choo-Choo!")
  playWhistle() {
    this.unlock();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._whistleBlast(now, 0.28);
    this._whistleBlast(now + 0.34, 0.42);
  }

  _whistleBlast(start, dur) {
    const ctx = this.ctx;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.001, start);
    master.gain.linearRampToValueAtTime(0.22, start + 0.04);
    master.gain.setValueAtTime(0.20, start + dur - 0.07);
    master.gain.exponentialRampToValueAtTime(0.001, start + dur);
    master.connect(ctx.destination);

    // Classic wooden whistle chord: D5 + F#5 + A5
    for (const [freq, vol] of [[587.33, 0.55], [739.99, 0.35], [880.0, 0.25]]) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq * 0.985, start);
      osc.frequency.linearRampToValueAtTime(freq, start + 0.05);
      const g = ctx.createGain();
      g.gain.value = vol;
      osc.connect(g);
      g.connect(master);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    }
  }

  // Tactile wooden block clack when adding or removing track
  playClack(pitch = 1.0) {
    this.unlock();
    if (!this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(210 * pitch, now + 0.065);
    g.gain.setValueAtTime(0.26, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  // Cheerful rising/falling wooden chime when raising or lowering a bridge
  playBridgePop(raised = true) {
    this.unlock();
    if (!this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const notes = raised ? [392.0, 523.25, 659.25] : [523.25, 392.0];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.055;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.22, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  // Soft wooden chug synced to Blood WASM chug_phase
  maybeChug(chugPhase, speed) {
    if (!this.ctx || Math.abs(speed) < 0.15) return;
    const bucket = Math.floor(chugPhase / Math.PI);
    if (bucket !== this.lastChugBucket) {
      this.lastChugBucket = bucket;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const bufferSize = Math.floor(ctx.sampleRate * 0.055);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = (bucket % 2 === 0) ? 720 : 540;
      filter.Q.value = 2.4;
      const gain = ctx.createGain();
      gain.gain.value = 0.07 * Math.min(1.0, Math.abs(speed) / 2.5);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(now);
    }
  }
}

// --- Procedural Warm Beechwood Table Texture ---
function makeWoodTableTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ebd4b0';
  ctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 2) {
    const wave = Math.sin(y * 0.045) * 8 + Math.sin(y * 0.13) * 4;
    const alpha = 0.04 + 0.03 * Math.sin(y * 0.09);
    ctx.fillStyle = `rgba(165, 115, 62, ${alpha})`;
    ctx.fillRect(0, y, 512, 2 + (wave > 0 ? 1 : 0));
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// --- Main Game Bootstrap ---
async function main() {
  // Register offline-capable PWA service worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
  // Prevent iOS Safari pinch-to-zoom page gestures and long-press context menus
  document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
  document.addEventListener('gesturechange', (e) => e.preventDefault(), { passive: false });
  document.addEventListener('contextmenu', (e) => e.preventDefault());

  const sound = new ToySound();
  window.addEventListener('touchstart', () => sound.unlock(), { once: true, passive: true });
  const playBtn = document.getElementById('play-btn');
  const splash = document.getElementById('splash');
  const btnStart = document.getElementById('btn-start');
  const btnStop = document.getElementById('btn-stop');
  const btnToot = document.getElementById('btn-toot');
  const btnCrazy = document.getElementById('btn-crazy');

  // 1. Load Blood-compiled WebAssembly engine
  const wasmResp = await fetch('./train_engine.wasm');
  const wasmBytes = await wasmResp.arrayBuffer();
  const { instance } = await WebAssembly.instantiate(wasmBytes, {});
  const wasm = instance.exports;
  if (typeof wasm.__wasm_call_ctors === 'function') {
    wasm.__wasm_call_ctors();
  }
  const gameHandle = wasm.game_init();

  // 2. Load Bloodshot-generated 3D GLB models
  const loader = new GLTFLoader();
  const assetNames = [
    'locomotive',
    'car_cargo',
    'car_passenger',
    'car_caboose',
    'track_straight',
    'track_curve',
    'tree',
    'station',
    'bridge',
  ];
  const models = {};
  await Promise.all(
    assetNames.map(async (name) => {
      const gltf = await loader.loadAsync(`./assets/${name}.glb`);
      gltf.scene.traverse((obj) => {
        if (obj.isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
        }
      });
      models[name] = gltf.scene;
    })
  );

  // 3. Setup Three.js Sunny Playroom Scene
  const wrap = document.getElementById('canvas-wrap');
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  wrap.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#dceeff');
  scene.fog = new THREE.Fog('#dceeff', 26, 58);

  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 100);
  function fitCameraToAspect() {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    camera.aspect = aspect;
    // Widen FOV gently in portrait (e.g. iPad Mini vertical) so the whole wood table fits cleanly
    camera.fov = aspect < 1.0 ? Math.min(58, 42 / Math.max(0.68, aspect)) : 42;
    camera.updateProjectionMatrix();
  }
  fitCameraToAspect();
  camera.position.set(5.5, 11.2, 10.6);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.rotateSpeed = 0.65;
  controls.zoomSpeed = 0.8;
  controls.enablePan = false;
  controls.touches = {
    ONE: THREE.TOUCH.ROTATE,
    TWO: THREE.TOUCH.DOLLY_ROTATE,
  };
  controls.maxPolarAngle = Math.PI * 0.42;
  controls.minPolarAngle = 0.25;
  controls.minDistance = 6.5;
  controls.maxDistance = 24.0;
  controls.target.set(0.0, 0.2, 0.0);

  // Warm Sunny Playroom Lights
  const hemi = new THREE.HemisphereLight('#fff9eb', '#d4b483', 1.15);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight('#fff4db', 1.9);
  sun.position.set(10, 16, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 42;
  sun.shadow.camera.left = -13;
  sun.shadow.camera.right = 13;
  sun.shadow.camera.top = 13;
  sun.shadow.camera.bottom = -13;
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  const fill = new THREE.DirectionalLight('#b7dcff', 0.55);
  fill.position.set(-9, 7, -7);
  scene.add(fill);

  // Wooden Play Table + Soft Meadow Mat (covers full 9x7 track grid cleanly)
  const tableGeo = new THREE.BoxGeometry(22, 0.6, 17);
  const tableMat = new THREE.MeshStandardMaterial({
    map: makeWoodTableTexture(),
    roughness: 0.65,
    metalness: 0.02,
  });
  const tableMesh = new THREE.Mesh(tableGeo, tableMat);
  tableMesh.position.set(0, -0.305, 0);
  tableMesh.receiveShadow = true;
  scene.add(tableMesh);

  const matGeo = new THREE.BoxGeometry(19.6, 0.02, 14.8);
  const matMesh = new THREE.Mesh(
    matGeo,
    new THREE.MeshStandardMaterial({ color: '#c8e3a8', roughness: 0.92 })
  );
  matMesh.position.set(0, -0.005, 0);
  matMesh.receiveShadow = true;
  scene.add(matMesh);

  // Scene Groups
  const trackGroup = new THREE.Group();
  const trainGroup = new THREE.Group();
  const propGroup = new THREE.Group();
  const steamGroup = new THREE.Group();
  const rippleGroup = new THREE.Group();
  scene.add(trackGroup, trainGroup, propGroup, steamGroup, rippleGroup);

  // --- Steam Puff Particles ---
  const steamPuffs = [];
  const steamGeo = new THREE.SphereGeometry(0.12, 12, 10);
  const steamMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.9,
    transparent: true,
    opacity: 0.85,
  });

  function spawnSteam(x, y, z, big = false) {
    const mesh = new THREE.Mesh(steamGeo, steamMat.clone());
    mesh.position.set(
      x + (Math.random() - 0.5) * 0.06,
      y,
      z + (Math.random() - 0.5) * 0.06
    );
    mesh.scale.setScalar(big ? 1.15 : 0.72);
    steamGroup.add(mesh);
    steamPuffs.push({
      mesh,
      age: 0,
      life: big ? 1.15 : 0.85,
      vy: big ? 1.35 : 0.95,
      vx: (Math.random() - 0.5) * 0.35,
      vz: (Math.random() - 0.5) * 0.35,
    });
  }

  function burstWhistleSteam() {
    const lx = wasm.game_car_pose(gameHandle, 0, 0);
    const ly = wasm.game_car_pose(gameHandle, 0, 1);
    const lz = wasm.game_car_pose(gameHandle, 0, 2);
    const yaw = wasm.game_car_pose(gameHandle, 0, 3);
    const sx = lx + Math.sin(yaw) * 0.40;
    const sz = lz + Math.cos(yaw) * 0.40;
    for (let k = 0; k < 5; k++) {
      spawnSteam(sx, ly + 0.96 + k * 0.05, sz, true);
    }
  }

  // --- Subtle Tap Feedback Ring ---
  const ripples = [];
  const ringGeo = new THREE.RingGeometry(0.35, 0.52, 28);
  ringGeo.rotateX(-Math.PI / 2);

  function spawnRipple(x, z, colorHex) {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(ringGeo, mat);
    mesh.position.set(x, 0.16, z);
    rippleGroup.add(mesh);
    ripples.push({ mesh, age: 0, life: 0.42 });
  }

  // --- Raised Wooden Bridge Mesh Builder (matches Bloodshot beechwood & red paint) ---
  const BRIDGE_H = 0.96;
  const matBridgeWood = new THREE.MeshStandardMaterial({ color: '#e2ba84', roughness: 0.46, metalness: 0.02 });
  const matBridgeGroove = new THREE.MeshStandardMaterial({ color: '#c28e56', roughness: 0.55, metalness: 0.02 });
  const matBridgeRed = new THREE.MeshStandardMaterial({ color: '#e03630', roughness: 0.28, metalness: 0.05 });

  function edgeOff(dir) {
    if (dir === 0) return [0, -1];
    if (dir === 1) return [1, 0];
    if (dir === 2) return [0, 1];
    return [-1, 0];
  }

  function evalBridgeY(mode, u, segLen) {
    if (mode === 1) {
      return [BRIDGE_H * Math.sin(u * Math.PI), (BRIDGE_H * Math.PI * Math.cos(u * Math.PI)) / segLen];
    } else if (mode === 2) {
      return [BRIDGE_H * (3 * u * u - 2 * u * u * u), (BRIDGE_H * (6 * u - 6 * u * u)) / segLen];
    } else if (mode === 3) {
      return [BRIDGE_H, 0];
    } else if (mode === 4) {
      return [BRIDGE_H * (1 - (3 * u * u - 2 * u * u * u)), (-BRIDGE_H * (6 * u - 6 * u * u)) / segLen];
    }
    return [0, 0];
  }

  function buildRaisedBridgeGroup(kind, cx, cz, entryDir, exitDir, mode) {
    const grp = new THREE.Group();
    const segLen = kind < 0.5 ? 2.0 : Math.PI * 0.5;
    const [ex0, ez0] = edgeOff(entryDir);
    const [ex1, ez1] = edgeOff(exitDir);
    const p0x = cx + ex0, p0z = cz + ez0;
    const p1x = cx + ex1, p1z = cz + ez1;

    const steps = 10;
    const sliceLen = (segLen / steps) * 1.12;
    const deckGeo = new THREE.BoxGeometry(0.84, 0.14, sliceLen);
    const grooveGeo = new THREE.BoxGeometry(0.11, 0.02, sliceLen);
    const railGeo = new THREE.BoxGeometry(0.08, 0.16, sliceLen);

    let pivotX = cx + ex0 + ex1;
    let pivotZ = cz + ez0 + ez1;
    let a0 = Math.atan2(p0z - pivotZ, p0x - pivotX);
    let a1 = Math.atan2(p1z - pivotZ, p1x - pivotX);
    let da = a1 - a0;
    if (da > Math.PI) da -= 2 * Math.PI;
    if (da < -Math.PI) da += 2 * Math.PI;

    for (let s = 0; s < steps; s++) {
      const u = (s + 0.5) / steps;
      const [bh, dhds] = evalBridgeY(mode, u, segLen);
      const pitch = Math.atan2(dhds, 1.0);
      let x, z, yaw;
      if (kind < 0.5) {
        x = p0x + (p1x - p0x) * u;
        z = p0z + (p1z - p0z) * u;
        yaw = Math.atan2(p1x - p0x, p1z - p0z);
      } else {
        const a = a0 + da * u;
        x = pivotX + Math.cos(a);
        z = pivotZ + Math.sin(a);
        yaw = Math.atan2(-Math.sin(a) * da, Math.cos(a) * da);
      }

      const slice = new THREE.Group();
      slice.position.set(x, bh + 0.04, z);
      slice.rotation.order = 'YXZ';
      slice.rotation.y = yaw;
      slice.rotation.x = -pitch;

      const deck = new THREE.Mesh(deckGeo, matBridgeWood);
      deck.castShadow = true;
      deck.receiveShadow = true;
      slice.add(deck);

      // Two recessed wooden wheel groove stripes
      for (const gx of [-0.22, 0.22]) {
        const gMesh = new THREE.Mesh(grooveGeo, matBridgeGroove);
        gMesh.position.set(gx, 0.068, 0);
        slice.add(gMesh);
      }

      // Bright cherry-red wooden bridge railings on both sides
      for (const rx of [-0.41, 0.41]) {
        const rail = new THREE.Mesh(railGeo, matBridgeRed);
        rail.position.set(rx, 0.13, 0);
        rail.castShadow = true;
        slice.add(rail);
      }

      grp.add(slice);

      // Chunky beechwood support piers wide enough for the underpass track to pass cleanly between them!
      const placePier =
        (mode === 1 && (s === 2 || s === 7)) ||
        (mode === 2 && s === 7) ||
        (mode === 4 && s === 2) ||
        (mode === 3 && (s === 2 || s === 7));
      if (placePier && bh > 0.24) {
        const pierH = bh + 0.04;
        const pierGeo = new THREE.BoxGeometry(0.18, pierH, 0.24);
        for (const px of [-0.52, 0.52]) {
          const pier = new THREE.Mesh(pierGeo, matBridgeWood);
          const wx = x + Math.cos(yaw) * px;
          const wz = z - Math.sin(yaw) * px;
          pier.position.set(wx, pierH * 0.5, wz);
          pier.rotation.y = yaw;
          pier.castShadow = true;
          pier.receiveShadow = true;
          grp.add(pier);
        }
        // Wooden cross-beam tie connecting the two piers right under the bridge deck
        const beam = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.12, 0.22), matBridgeWood);
        beam.position.set(x, pierH - 0.06, z);
        beam.rotation.y = yaw;
        beam.castShadow = true;
        grp.add(beam);
      }
    }
    return grp;
  }

  // --- Sync World from Blood WASM ---
  let propMeshes = [];
  let lastTrackVersion = -1;

  function syncWorldFromWasm() {
    const ver = wasm.game_track_version(gameHandle);
    if (ver === lastTrackVersion) return;
    lastTrackVersion = ver;

    // Rebuild tracks + raised wooden bridges
    trackGroup.clear();
    const tn = wasm.game_track_count(gameHandle);
    for (let i = 0; i < tn; i++) {
      const kind = wasm.game_track_info(gameHandle, i, 0);
      const x = wasm.game_track_info(gameHandle, i, 1);
      const z = wasm.game_track_info(gameHandle, i, 2);
      const rot = wasm.game_track_info(gameHandle, i, 3);
      const bridgeMode = Math.round(wasm.game_track_info(gameHandle, i, 4));
      const entryDir = Math.round(wasm.game_track_info(gameHandle, i, 5));
      const exitDir = Math.round(wasm.game_track_info(gameHandle, i, 6));

      if (bridgeMode > 0) {
        const bg = buildRaisedBridgeGroup(kind, x, z, entryDir, exitDir, bridgeMode);
        bg.traverse((obj) => { obj.userData.trackCoord = { x, z }; });
        trackGroup.add(bg);
      } else {
        const piece = (kind < 0.5 ? models.track_straight : models.track_curve).clone(true);
        piece.position.set(x, 0, z);
        piece.rotation.y = rot;
        piece.traverse((obj) => { obj.userData.trackCoord = { x, z }; });
        trackGroup.add(piece);
      }
    }

    // Add ground-level underpass tracks beneath every bridge (+ auto-connectors to nearby tracks!)
    const un = wasm.game_under_count(gameHandle);
    for (let i = 0; i < un; i++) {
      const uKind = wasm.game_under_info(gameHandle, i, 0);
      const ux = wasm.game_under_info(gameHandle, i, 1);
      const uz = wasm.game_under_info(gameHandle, i, 2);
      const uRot = wasm.game_under_info(gameHandle, i, 3);
      const uPiece = (uKind < 0.5 ? models.track_straight : models.track_curve).clone(true);
      uPiece.position.set(ux, 0, uz);
      uPiece.rotation.y = uRot;
      trackGroup.add(uPiece);
    }

    // Rebuild golden-ratio houses & pine groves
    propGroup.clear();
    propMeshes = [];
    const pn = wasm.game_prop_count(gameHandle);
    for (let i = 0; i < pn; i++) {
      const kind = Math.round(wasm.game_prop_info(gameHandle, i, 0));
      const mesh = (kind === 1 ? models.station : models.tree).clone(true);
      propGroup.add(mesh);
      propMeshes.push(mesh);
    }
  }

  // Rebuild train meshes dynamically (car count can change in Crazy Mode!)
  const carKindToModel = ['locomotive', 'car_cargo', 'car_passenger', 'car_caboose'];
  let trainMeshes = [];

  function syncTrainMeshes() {
    const count = wasm.game_car_count(gameHandle);
    if (trainMeshes.length === count) return;
    trainGroup.clear();
    trainMeshes = [];
    for (let i = 0; i < count; i++) {
      const kind = Math.round(wasm.game_car_pose(gameHandle, i, 4));
      const car = models[carKindToModel[kind] || 'car_cargo'].clone(true);
      trainGroup.add(car);
      trainMeshes.push(car);
    }
  }

  syncTrainMeshes();
  syncWorldFromWasm();

  // --- Algorithmic Live Cinematic Camera Director ("Mom's Crazy Mode") ---
  const crazyDirector = {
    active: false,
    shotType: 0,
    shotTimer: 0,
    shotDuration: 5.5,
    side: 1,
    dist: 3.6,
    height: 1.9,
    orbitStart: 0,
    orbitDir: 1,
    tripodPos: new THREE.Vector3(),
    smoothPos: new THREE.Vector3(),
    smoothLook: new THREE.Vector3(),
    initialized: false,

    enter() {
      this.active = true;
      this.initialized = false;
      controls.enabled = false;
      btnCrazy.classList.add('active');
      this.pickNextShot(true);
    },

    exit() {
      if (!this.active) return;
      this.active = false;
      controls.enabled = true;
      btnCrazy.classList.remove('active');
      fitCameraToAspect();
      camera.position.set(5.5, 11.2, 10.6);
      controls.target.set(0.0, 0.2, 0.0);
    },

    pickNextShot(first = false) {
      // 6 algorithmic shot types, never repeating back-to-back:
      // 0: Cab Ride (driver POV), 1: Side Drone Sweep, 2: Trackside Railfan Pass-By,
      // 3: Rising Hero Crane Orbit, 4: Caboose Chase, 5: Reverse Nose Glide
      const totalTypes = 6;
      let next = first
        ? (Math.random() < 0.5 ? 0 : 1)
        : (this.shotType + 1 + Math.floor(Math.random() * (totalTypes - 1))) % totalTypes;
      this.shotType = next;
      this.shotTimer = 0;
      this.shotDuration = 4.2 + Math.random() * 3.4;
      this.side = Math.random() < 0.5 ? 1 : -1;
      this.dist = 2.6 + Math.random() * 2.2;
      this.height = 1.25 + Math.random() * 1.45;
      this.orbitStart = Math.random() * Math.PI * 2;
      this.orbitDir = Math.random() < 0.5 ? 1 : -1;

      // For Trackside Railfan Pass-By (type 2), plant tripod ahead on the track!
      if (this.shotType === 2) {
        const aheadDist = 4.6 + Math.random() * 2.4;
        const ax = wasm.game_eval_ahead(gameHandle, aheadDist, 0);
        const az = wasm.game_eval_ahead(gameHandle, aheadDist, 2);
        const ayaw = wasm.game_eval_ahead(gameHandle, aheadDist, 3);
        // Perpendicular offset beside the track
        const perpX = Math.cos(ayaw) * this.side * (1.7 + Math.random() * 0.9);
        const perpZ = -Math.sin(ayaw) * this.side * (1.7 + Math.random() * 0.9);
        this.tripodPos.set(ax + perpX, 0.85 + Math.random() * 0.65, az + perpZ);
      }

      // Snap smoothly on hard director cuts for cinematic variety
      this.initialized = false;
    },

    update(dt, nowSec) {
      if (!this.active) return;
      this.shotTimer += dt;
      if (this.shotTimer >= this.shotDuration) {
        this.pickNextShot(false);
      }

      const u = Math.min(1.0, this.shotTimer / this.shotDuration);
      const lx = wasm.game_car_pose(gameHandle, 0, 0);
      const ly = wasm.game_car_pose(gameHandle, 0, 1);
      const lz = wasm.game_car_pose(gameHandle, 0, 2);
      const yaw = wasm.game_car_pose(gameHandle, 0, 3);
      const fwdX = Math.sin(yaw);
      const fwdZ = Math.cos(yaw);
      const rightX = Math.cos(yaw);
      const rightZ = -Math.sin(yaw);

      const desiredPos = new THREE.Vector3();
      const desiredLook = new THREE.Vector3();
      let desiredFov = 44;

      if (this.shotType === 0) {
        // 0: Cab Ride (Driver POV perched right above the locomotive roof looking down the rails & over bridges!)
        desiredPos.set(lx - fwdX * 0.45, ly + 1.18, lz - fwdZ * 0.45);
        const ax = wasm.game_eval_ahead(gameHandle, 2.8, 0);
        const ay = wasm.game_eval_ahead(gameHandle, 2.8, 1);
        const az = wasm.game_eval_ahead(gameHandle, 2.8, 2);
        desiredLook.set(ax, ay + 0.35, az);
        desiredFov = 54;
      } else if (this.shotType === 1) {
        // 1: Low-Altitude Tracking Drone (sweeping parallel to the train with organic drift)
        const drift = Math.sin(u * Math.PI) * 0.9;
        desiredPos.set(
          lx + rightX * this.side * (this.dist + drift) + fwdX * (1.2 - u * 2.2),
          ly + this.height + Math.sin(nowSec * 1.1) * 0.2,
          lz + rightZ * this.side * (this.dist + drift) + fwdZ * (1.2 - u * 2.2)
        );
        desiredLook.set(lx + fwdX * 0.4, ly + 0.45, lz + fwdZ * 0.4);
        desiredFov = 40;
      } else if (this.shotType === 2) {
        // 2: Trackside Railfan Pass-By (low tripod watching the train thunder past)
        desiredPos.copy(this.tripodPos);
        desiredLook.set(lx, ly + 0.48, lz);
        desiredFov = 38;
      } else if (this.shotType === 3) {
        // 3: Sweeping Hero Crane Orbit (rises smoothly from low toy-eye up to dramatic overlook)
        const angle = this.orbitStart + u * 2.35 * this.orbitDir;
        const radius = 3.2 + u * 4.8;
        const craneY = 1.6 + u * 5.8;
        desiredPos.set(lx + Math.cos(angle) * radius, craneY, lz + Math.sin(angle) * radius);
        desiredLook.set(lx, ly + 0.35, lz);
        desiredFov = 44;
      } else if (this.shotType === 4) {
        // 4: Caboose Chase Cam (low dramatic chase behind the tail car watching the train snake)
        const lastIdx = Math.max(0, trainMeshes.length - 1);
        const cx = wasm.game_car_pose(gameHandle, lastIdx, 0);
        const cy = wasm.game_car_pose(gameHandle, lastIdx, 1);
        const cz = wasm.game_car_pose(gameHandle, lastIdx, 2);
        const cyaw = wasm.game_car_pose(gameHandle, lastIdx, 3);
        desiredPos.set(cx - Math.sin(cyaw) * 2.3, cy + 1.45, cz - Math.cos(cyaw) * 2.3);
        desiredLook.set(lx + fwdX * 0.6, ly + 0.45, lz + fwdZ * 0.6);
        desiredFov = 48;
      } else {
        // 5: Reverse Nose Glide (floating ahead of the locomotive looking back at the headlight & cars)
        const ahead = 2.6 + Math.sin(u * Math.PI) * 0.8;
        const ax = wasm.game_eval_ahead(gameHandle, ahead, 0);
        const ay = wasm.game_eval_ahead(gameHandle, ahead, 1);
        const az = wasm.game_eval_ahead(gameHandle, ahead, 2);
        desiredPos.set(ax + rightX * this.side * 0.85, ay + 1.05 + u * 0.55, az + rightZ * this.side * 0.85);
        desiredLook.set(lx, ly + 0.48, lz);
        desiredFov = 42;
      }

      if (!this.initialized) {
        this.smoothPos.copy(desiredPos);
        this.smoothLook.copy(desiredLook);
        camera.fov = desiredFov;
        camera.updateProjectionMatrix();
        this.initialized = true;
      } else {
        const alpha = Math.min(1.0, dt * (this.shotType === 0 ? 7.5 : 4.2));
        this.smoothPos.lerp(desiredPos, alpha);
        this.smoothLook.lerp(desiredLook, alpha * 1.15);
        camera.fov += (desiredFov - camera.fov) * Math.min(1.0, dt * 3.0);
        camera.updateProjectionMatrix();
      }

      camera.position.copy(this.smoothPos);
      camera.lookAt(this.smoothLook);
    },
  };

  // --- Start, Stop, Choo & Crazy Mode Controls ---
  function updateStartStopUI() {
    const running = wasm.game_is_running(gameHandle) === 1;
    btnStart.classList.toggle('active', running);
    btnStop.classList.toggle('active', !running);
  }

  btnStart.addEventListener('click', () => {
    sound.unlock();
    wasm.game_start(gameHandle);
    updateStartStopUI();
  });

  btnStop.addEventListener('click', () => {
    sound.unlock();
    crazyDirector.exit();
    wasm.game_stop(gameHandle);
    sound.playClack(0.75);
    updateStartStopUI();
  });

  btnToot.addEventListener('click', () => {
    sound.unlock();
    wasm.game_toot(gameHandle);
  });

  btnCrazy.addEventListener('click', () => {
    sound.unlock();
    wasm.game_start(gameHandle);
    updateStartStopUI();
    if (crazyDirector.active) {
      crazyDirector.pickNextShot(false);
    } else {
      crazyDirector.enter();
    }
  });

  // --- Touch Anywhere on Screen: Tap to Build/Remove Track, Tap & Hold Track for Raised Bridge! ---
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hitPoint = new THREE.Vector3();
  const activePointers = new Map();
  let multiTouchGesture = false;
  let holdTimer = null;
  let holdHandled = false;
  let holdIndicator = null;

  const holdRingGeo = new THREE.RingGeometry(0.45, 0.72, 32);
  holdRingGeo.rotateX(-Math.PI / 2);
  const holdRingMat = new THREE.MeshBasicMaterial({
    color: '#ffcf33',
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
  });

  function clearHold() {
    if (holdTimer) {
      clearTimeout(holdTimer);
      holdTimer = null;
    }
    if (holdIndicator) {
      rippleGroup.remove(holdIndicator);
      holdIndicator = null;
    }
  }

  function setRayFromClient(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
  }

  // Hit-test 3D track & bridge meshes directly first (fixes parallax on raised bridges!),
  // then fall back to the ground plane (y = 0) for empty space.
  function pickTrackOrGround(clientX, clientY) {
    setRayFromClient(clientX, clientY);
    const trackHits = raycaster.intersectObjects(trackGroup.children, true);
    for (const hit of trackHits) {
      let obj = hit.object;
      while (obj) {
        if (obj.userData && obj.userData.trackCoord) {
          return { x: obj.userData.trackCoord.x, z: obj.userData.trackCoord.z, onTrack: true };
        }
        obj = obj.parent;
      }
    }
    if (raycaster.ray.intersectPlane(groundPlane, hitPoint)) {
      const onTrack = wasm.game_has_track_at(gameHandle, hitPoint.x, hitPoint.z) === 1;
      return { x: hitPoint.x, z: hitPoint.z, onTrack };
    }
    return null;
  }

  renderer.domElement.addEventListener('pointerdown', (e) => {
    sound.unlock();
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() });
    if (activePointers.size > 1) {
      multiTouchGesture = true;
      clearHold();
      return;
    }
    holdHandled = false;
    clearHold();

    // If holding on an existing track or bridge piece, charge up a raised bridge toggle!
    const pick = pickTrackOrGround(e.clientX, e.clientY);
    if (pick && pick.onTrack) {
      const hx = pick.x;
      const hz = pick.z;
      const gx = Math.round(hx / 2) * 2;
      const gz = Math.round(hz / 2) * 2;
      holdIndicator = new THREE.Mesh(holdRingGeo, holdRingMat);
      holdIndicator.position.set(gx, 0.24, gz);
      holdIndicator.scale.setScalar(0.5);
      rippleGroup.add(holdIndicator);

      holdTimer = setTimeout(() => {
        holdTimer = null;
        if (holdIndicator) {
          rippleGroup.remove(holdIndicator);
          holdIndicator = null;
        }
        const bres = wasm.game_toggle_bridge_world(gameHandle, hx, hz);
        if (bres !== 0) {
          holdHandled = true;
          sound.playBridgePop(bres === 1);
          spawnRipple(gx, gz, bres === 1 ? '#ffcf33' : '#6ec0ff');
          syncWorldFromWasm();
        }
      }, 350);
    }
  }, { capture: true });

  renderer.domElement.addEventListener('pointermove', (e) => {
    const start = activePointers.get(e.pointerId);
    if (!start) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 36) {
      clearHold();
    }
  }, { capture: true });

  renderer.domElement.addEventListener('pointercancel', (e) => {
    activePointers.delete(e.pointerId);
    clearHold();
    if (activePointers.size === 0) multiTouchGesture = false;
  }, { capture: true });

  renderer.domElement.addEventListener('pointerup', (e) => {
    const start = activePointers.get(e.pointerId);
    activePointers.delete(e.pointerId);
    clearHold();
    if (holdHandled) {
      holdHandled = false;
      return; // Bridge toggle already fired on hold!
    }
    if (multiTouchGesture) {
      if (activePointers.size === 0) multiTouchGesture = false;
      return; // Ignore pinch-zoom / 2-finger gesture
    }
    if (!start) return;

    const dist = Math.hypot(e.clientX - start.x, e.clientY - start.y);
    const elapsed = performance.now() - start.t;
    if (dist > 28 || elapsed > 550) return; // Dragging/orbiting camera, not a tap

    const pick = pickTrackOrGround(e.clientX, e.clientY);
    if (pick) {
      const res = wasm.game_touch_world(gameHandle, pick.x, pick.z);
      if (res === 1) {
        sound.playClack(1.35);
        spawnRipple(Math.round(pick.x / 2) * 2, Math.round(pick.z / 2) * 2, '#57d16b');
        syncWorldFromWasm();
      } else if (res === -1) {
        sound.playClack(0.78);
        spawnRipple(Math.round(pick.x / 2) * 2, Math.round(pick.z / 2) * 2, '#f06458');
        syncWorldFromWasm();
      }
    }
  }, { capture: true });

  window.addEventListener('resize', () => {
    fitCameraToAspect();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // Splash Play Button -> unlocks audio and starts the train!
  let lastTootSeq = wasm.game_toot_seq(gameHandle);
  playBtn.disabled = false;
  playBtn.textContent = '▶ PLAY!';
  playBtn.addEventListener('click', () => {
    sound.unlock();
    splash.classList.add('hidden');
    wasm.game_start(gameHandle);
    updateStartStopUI();
  });

  // --- Main Render Loop driven by Blood WASM ---
  let lastTime = performance.now();
  let steamTimer = 0;

  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    wasm.game_step(gameHandle, dt);

    // Check if Blood WASM fired a random choo-choo whistle!
    const tootSeq = wasm.game_toot_seq(gameHandle);
    if (tootSeq !== lastTootSeq) {
      lastTootSeq = tootSeq;
      sound.playWhistle();
      burstWhistleSteam();
    }

    const speed = wasm.game_speed(gameHandle);
    const chugPhase = wasm.game_chug_phase(gameHandle);
    sound.maybeChug(chugPhase, speed);

    // Update Train Cars (including smooth pitch climbing up/down raised bridges!)
    for (let i = 0; i < trainMeshes.length; i++) {
      const x = wasm.game_car_pose(gameHandle, i, 0);
      const y = wasm.game_car_pose(gameHandle, i, 1);
      const z = wasm.game_car_pose(gameHandle, i, 2);
      const yaw = wasm.game_car_pose(gameHandle, i, 3);
      const pitch = wasm.game_car_pose(gameHandle, i, 5);
      trainMeshes[i].position.set(x, y, z);
      trainMeshes[i].rotation.order = 'YXZ';
      trainMeshes[i].rotation.y = yaw;
      trainMeshes[i].rotation.x = -pitch;
    }

    // Grow golden hold-to-bridge ring smoothly while holding
    if (holdIndicator) {
      const nextScale = Math.min(1.65, holdIndicator.scale.x + dt * 2.8);
      holdIndicator.scale.setScalar(nextScale);
    }

    // Update Golden-Ratio Props (houses & pine groves with spring pop-in)
    for (let i = 0; i < propMeshes.length; i++) {
      const x = wasm.game_prop_info(gameHandle, i, 1);
      const z = wasm.game_prop_info(gameHandle, i, 2);
      const yaw = wasm.game_prop_info(gameHandle, i, 3);
      const scale = wasm.game_prop_info(gameHandle, i, 4);
      propMeshes[i].position.set(x, 0, z);
      propMeshes[i].rotation.y = yaw;
      propMeshes[i].scale.setScalar(scale);
    }

    // Steam puffs while moving
    if (Math.abs(speed) > 0.25) {
      steamTimer += dt * Math.abs(speed);
      if (steamTimer > 0.42) {
        steamTimer = 0;
        const lx = wasm.game_car_pose(gameHandle, 0, 0);
        const ly = wasm.game_car_pose(gameHandle, 0, 1);
        const lz = wasm.game_car_pose(gameHandle, 0, 2);
        const yaw = wasm.game_car_pose(gameHandle, 0, 3);
        spawnSteam(lx + Math.sin(yaw) * 0.40, ly + 0.96, lz + Math.cos(yaw) * 0.40, false);
      }
    }

    // Animate Steam Puffs
    for (let i = steamPuffs.length - 1; i >= 0; i--) {
      const p = steamPuffs[i];
      p.age += dt;
      if (p.age >= p.life) {
        steamGroup.remove(p.mesh);
        p.mesh.material.dispose();
        steamPuffs.splice(i, 1);
      } else {
        const u = p.age / p.life;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        p.mesh.scale.setScalar(0.75 + u * 1.45);
        p.mesh.material.opacity = 0.85 * (1 - u);
      }
    }

    // Animate Tap Ripples
    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i];
      r.age += dt;
      if (r.age >= r.life) {
        rippleGroup.remove(r.mesh);
        r.mesh.material.dispose();
        ripples.splice(i, 1);
      } else {
        const u = r.age / r.life;
        r.mesh.scale.setScalar(1.0 + u * 2.2);
        r.mesh.material.opacity = 0.75 * (1 - u);
      }
    }

    if (crazyDirector.active) {
      crazyDirector.update(dt, now / 1000);
    } else {
      controls.update();
    }
    renderer.render(scene, camera);
  }

  requestAnimationFrame(animate);
}

main().catch((err) => {
  console.error(err);
  const playBtn = document.getElementById('play-btn');
  if (playBtn) playBtn.textContent = 'Error loading train set';
});
