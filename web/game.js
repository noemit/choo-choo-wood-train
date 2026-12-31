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

  // --- Sync World from Blood WASM ---
  let propMeshes = [];
  let lastTrackVersion = -1;

  function syncWorldFromWasm() {
    const ver = wasm.game_track_version(gameHandle);
    if (ver === lastTrackVersion) return;
    lastTrackVersion = ver;

    // Rebuild tracks + golden-ratio bridges
    trackGroup.clear();
    const tn = wasm.game_track_count(gameHandle);
    for (let i = 0; i < tn; i++) {
      const kind = wasm.game_track_info(gameHandle, i, 0);
      const x = wasm.game_track_info(gameHandle, i, 1);
      const z = wasm.game_track_info(gameHandle, i, 2);
      const rot = wasm.game_track_info(gameHandle, i, 3);
      const hasBridge = wasm.game_track_info(gameHandle, i, 4) > 0.5;

      const piece = (kind < 0.5 ? models.track_straight : models.track_curve).clone(true);
      piece.position.set(x, 0, z);
      piece.rotation.y = rot;
      trackGroup.add(piece);

      if (hasBridge) {
        const bridge = models.bridge.clone(true);
        bridge.position.set(x, 0, z);
        bridge.rotation.y = rot;
        trackGroup.add(bridge);
      }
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
        // 0: Cab Ride (Driver POV perched right above the locomotive roof looking down the rails)
        desiredPos.set(lx - fwdX * 0.45, ly + 1.18, lz - fwdZ * 0.45);
        const ax = wasm.game_eval_ahead(gameHandle, 2.8, 0);
        const az = wasm.game_eval_ahead(gameHandle, 2.8, 2);
        desiredLook.set(ax, ly + 0.42, az);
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
        const az = wasm.game_eval_ahead(gameHandle, ahead, 2);
        desiredPos.set(ax + rightX * this.side * 0.85, ly + 1.15 + u * 0.55, az + rightZ * this.side * 0.85);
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
    const seed = ((Date.now() & 0xFFFFFFFF) ^ Math.floor(Math.random() * 0xFFFFFFFF)) >>> 0;
    wasm.game_crazy_mode(gameHandle, seed);
    syncTrainMeshes();
    syncWorldFromWasm();
    updateStartStopUI();
    crazyDirector.enter();
  });

  // --- Touch Anywhere on Screen: Add Track or Remove Existing Track ---
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hitPoint = new THREE.Vector3();
  const activePointers = new Map();
  let multiTouchGesture = false;

  renderer.domElement.addEventListener('pointerdown', (e) => {
    sound.unlock();
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() });
    if (activePointers.size > 1) {
      multiTouchGesture = true;
    }
  });

  renderer.domElement.addEventListener('pointercancel', (e) => {
    activePointers.delete(e.pointerId);
    if (activePointers.size === 0) multiTouchGesture = false;
  });

  renderer.domElement.addEventListener('pointerup', (e) => {
    const start = activePointers.get(e.pointerId);
    activePointers.delete(e.pointerId);
    if (multiTouchGesture) {
      if (activePointers.size === 0) multiTouchGesture = false;
      return; // Ignore pinch-zoom / 2-finger gesture
    }
    if (!start) return;

    const dist = Math.hypot(e.clientX - start.x, e.clientY - start.y);
    const elapsed = performance.now() - start.t;
    if (dist > 24 || elapsed > 550) return; // Dragging/orbiting camera, not a tap

    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);

    if (raycaster.ray.intersectPlane(groundPlane, hitPoint)) {
      const res = wasm.game_touch_world(gameHandle, hitPoint.x, hitPoint.z);
      if (res === 1) {
        sound.playClack(1.35);
        spawnRipple(Math.round(hitPoint.x / 2) * 2, Math.round(hitPoint.z / 2) * 2, '#57d16b');
        syncWorldFromWasm();
      } else if (res === -1) {
        sound.playClack(0.78);
        spawnRipple(Math.round(hitPoint.x / 2) * 2, Math.round(hitPoint.z / 2) * 2, '#f06458');
        syncWorldFromWasm();
      }
    }
  });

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

    // Update Train Cars
    for (let i = 0; i < trainMeshes.length; i++) {
      const x = wasm.game_car_pose(gameHandle, i, 0);
      const y = wasm.game_car_pose(gameHandle, i, 1);
      const z = wasm.game_car_pose(gameHandle, i, 2);
      const yaw = wasm.game_car_pose(gameHandle, i, 3);
      trainMeshes[i].position.set(x, y, z);
      trainMeshes[i].rotation.y = yaw;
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
