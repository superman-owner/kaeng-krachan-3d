import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { CLUB_INFO, CLUBS, SIGNATURE_HOLES, I18N } from "./data/courses.js";
import { buildCourseWorld, sampleTerrain } from "./engine/terrain.js";
import { GolfAudio, GolfPhysicsEngine } from "./engine/physics.js";
import {
  buildChallengeUrl,
  formatToPar,
  generateCampaignCode,
  parseChallengeFromUrl,
  renderSocialScorecardCanvas,
} from "./engine/sharecard.js";

const YARDS_PER_M = 1.0936133;
const M_PER_YARD = 0.9144;

// ============================================================================
// APPLICATION STATE
// ============================================================================
const isTouchMobile =
  window.matchMedia("(pointer: coarse)").matches ||
  /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

let lang = "th";
let appMode = "explore"; // "explore" | "play"
let holeIdx = 0;
let playCamView = "tee"; // "tee" | "drone" | "follow"
let isChallengeRun = false;

// Swing state machine: "ready" -> "power" -> "impact" -> "flight" -> "holed"
let swingPhase = "ready";
let meterVal = 0; // 0..1
let meterDir = 1;
let lockedPower = 0.85;
let aimYaw = 0; // radians relative to -Z
let strokesOnHole = 0;
let bestPinOnHoleM = 999;
let selectedClubId = "8i";
let windMph = 8;
let windAngleDeg = 55; // 0 = tailwind (-Z), 90 = blowing right (+X), 180 = headwind (+Z)
let holeResults = []; // [{ holeId, strokes, par, bestPinM }]
let latestSnapshotDataUrl = null;

const incomingChallenge = parseChallengeFromUrl();
const audio = new GolfAudio();
const physics = new GolfPhysicsEngine(audio);

// ============================================================================
// THREE.JS RENDERER, SCENE, LIGHTING, BALL, TRACER & AIM LINE
// ============================================================================
const wrap = document.getElementById("canvas-wrap");
const renderer = new THREE.WebGLRenderer({
  antialias: !(isTouchMobile && window.devicePixelRatio >= 2),
  powerPreference: "high-performance",
  preserveDrawingBuffer: true, // Needed for instant 3D snapshot on social scorecard!
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isTouchMobile ? 1.5 : 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = isTouchMobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
wrap.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  isTouchMobile ? 56 : 48,
  window.innerWidth / window.innerHeight,
  0.2,
  900
);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.maxPolarAngle = Math.PI * 0.475;
controls.minDistance = 18;
controls.maxDistance = 215;

// Tropical Golden-Hour Lighting (warm sunlit canopy & crisp fairway contrast)
const hemiLight = new THREE.HemisphereLight(0xcbe8ff, 0x3b5c3e, 1.15);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff0cc, 2.35);
sunLight.castShadow = true;
const shadowRes = isTouchMobile ? 1024 : 2048;
sunLight.shadow.mapSize.set(shadowRes, shadowRes);
sunLight.shadow.camera.left = -125;
sunLight.shadow.camera.right = 125;
sunLight.shadow.camera.top = 125;
sunLight.shadow.camera.bottom = -125;
sunLight.shadow.camera.near = 20;
sunLight.shadow.camera.far = 360;
sunLight.shadow.bias = -0.00045;
scene.add(sunLight);

// 3D Golf Ball + Subtle Ground Shadow Halo
const ballMesh = new THREE.Mesh(
  new THREE.SphereGeometry(0.11, 18, 14),
  new THREE.MeshStandardMaterial({ color: 0xfaf8f2, roughness: 0.25, metalness: 0.05 })
);
ballMesh.castShadow = true;
scene.add(ballMesh);

// Live Aim Trajectory Preview Curve + Landing Reticle Ring
const aimLineGeo = new THREE.BufferGeometry();
const aimLineMat = new THREE.LineDashedMaterial({
  color: 0xf3efe6,
  dashSize: 1.4,
  gapSize: 0.85,
  transparent: true,
  opacity: 0.85,
});
const aimLine = new THREE.Line(aimLineGeo, aimLineMat);
scene.add(aimLine);

const reticleRing = new THREE.Mesh(
  new THREE.RingGeometry(0.65, 0.92, 28),
  new THREE.MeshBasicMaterial({ color: 0xc6a463, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
);
reticleRing.rotation.x = -Math.PI * 0.5;
scene.add(reticleRing);

// Golden Broadcast PGA Shot Tracer Ribbon
const tracerGeo = new THREE.BufferGeometry();
const tracerMat = new THREE.LineBasicMaterial({ color: 0xf4cf76, transparent: true, opacity: 0.92 });
const tracerLine = new THREE.Line(tracerGeo, tracerMat);
scene.add(tracerLine);

// Particle Burst System (Water Splash / Bunker Silica Sand Spray)
const particles = [];
const particleGeo = new THREE.SphereGeometry(0.14, 6, 6);
function spawnBurst(kind, origin) {
  const color = kind === "water" ? 0xd9f2f7 : 0xe9dfc0;
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 });
  const count = kind === "water" ? 26 : 18;
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(particleGeo, mat);
    m.position.copy(origin);
    const a = Math.random() * Math.PI * 2;
    const spd = (kind === "water" ? 2.5 : 1.6) + Math.random() * 4.2;
    const vy = (kind === "water" ? 4.2 : 2.4) + Math.random() * 4.5;
    scene.add(m);
    particles.push({ mesh: m, vx: Math.cos(a) * spd, vy, vz: Math.sin(a) * spd, life: 0.85, mat });
  }
}

let activeWorld = null;
let explorerAutoRotate = true;
let explorerOrbitOrigin = new THREE.Vector3();
let explorerOrbitClock = 0;
controls.addEventListener("start", () => { explorerAutoRotate = false; });

function getHole() {
  return SIGNATURE_HOLES[holeIdx];
}
function getClub() {
  return CLUBS.find((c) => c.id === selectedClubId) || CLUBS[2];
}
function getWindVectorMps() {
  const rad = THREE.MathUtils.degToRad(windAngleDeg);
  const mps = windMph * 0.44704;
  return new THREE.Vector3(Math.sin(rad) * mps, 0, -Math.cos(rad) * mps);
}

// ============================================================================
// COURSE LOADING & HOLE INITIALIZATION
// ============================================================================
function rollWindForHole(hole) {
  windMph = Math.round(hole.windMinMph + Math.random() * (hole.windMaxMph - hole.windMinMph));
  windAngleDeg = Math.round(Math.random() * 360);
}

function loadHole(idx, resetPlayState = true) {
  holeIdx = ((idx % SIGNATURE_HOLES.length) + SIGNATURE_HOLES.length) % SIGNATURE_HOLES.length;
  const hole = getHole();

  if (activeWorld) activeWorld.dispose();
  activeWorld = buildCourseWorld(scene, hole, isTouchMobile);

  sunLight.color.setHex(hole.palette.sunColor);
  sunLight.position.set(...hole.palette.sunPos);

  rollWindForHole(hole);

  if (resetPlayState) {
    strokesOnHole = 0;
    bestPinOnHoleM = 999;
    swingPhase = "ready";
    playCamView = "tee";
    physics.placeBall(hole, hole.tee.x, hole.tee.z);
    ballMesh.position.copy(physics.pos);
    selectedClubId = hole.recommendedClub;
    aimYaw = Math.atan2(hole.pin.x - hole.tee.x, -(hole.pin.z - hole.tee.z));
    clearTracer();
    hideToast();
  }

  if (appMode === "explore") {
    controls.enabled = true;
    explorerAutoRotate = true;
    explorerOrbitClock = 0;
    camera.position.set(...hole.explorerCam.pos);
    explorerOrbitOrigin.copy(camera.position);
    controls.target.set(...hole.explorerCam.target);
    controls.update();
    aimLine.visible = false;
    reticleRing.visible = false;
    ballMesh.visible = false;
    activeWorld.slopeGrid.visible = false;
  } else {
    controls.enabled = false;
    ballMesh.visible = true;
    aimLine.visible = true;
    reticleRing.visible = true;
    snapPlayCamera(true);
  }

  renderExplorerUI();
  renderPlayUI();
  updateAimPreview();
}

function clearTracer() {
  tracerGeo.setFromPoints([]);
}

function updateTracer() {
  if (physics.trailPoints.length >= 2) {
    tracerGeo.setFromPoints(physics.trailPoints);
  }
}

function updateAimPreview() {
  if (appMode !== "play" || (swingPhase !== "ready" && swingPhase !== "power" && swingPhase !== "impact")) {
    aimLine.visible = false;
    reticleRing.visible = false;
    return;
  }

  const hole = getHole();
  const club = getClub();
  const start = physics.pos;
  const dirX = Math.sin(aimYaw);
  const dirZ = -Math.cos(aimYaw);

  const previewDistM = club.isPutter
    ? Math.min(24, Math.max(4, physics.getDistanceToPinM(hole) * 1.1))
    : club.carryYds * M_PER_YARD;

  const pts = [];
  const steps = club.isPutter ? 18 : 28;
  let landX = start.x + dirX * previewDistM;
  let landZ = start.z + dirZ * previewDistM;
  let landY = sampleTerrain(hole, landX, landZ).y;

  if (club.isPutter) {
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const px = start.x + dirX * previewDistM * t;
      const pz = start.z + dirZ * previewDistM * t;
      const py = sampleTerrain(hole, px, pz).y + 0.08;
      pts.push(new THREE.Vector3(px, py, pz));
    }
  } else {
    const peakH = Math.min(34, previewDistM * 0.22);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const px = start.x + dirX * previewDistM * t;
      const pz = start.z + dirZ * previewDistM * t;
      const baseY = THREE.MathUtils.lerp(start.y, landY, t);
      const arcY = baseY + Math.sin(t * Math.PI) * peakH;
      pts.push(new THREE.Vector3(px, arcY, pz));
    }
  }

  aimLineGeo.setFromPoints(pts);
  aimLine.computeLineDistances();
  aimLine.visible = true;

  reticleRing.position.set(landX, Math.max(landY, hole.waterLevel) + 0.12, landZ);
  reticleRing.scale.setScalar(club.isPutter ? 0.45 : 1.35);
  reticleRing.visible = true;
}

// ============================================================================
// CAMERA CHOREOGRAPHY (TEE / PUTT / DRONE / BROADCAST FOLLOW)
// ============================================================================
const desiredCamPos = new THREE.Vector3();
const desiredCamLook = new THREE.Vector3();

function computePlayCameraTargets() {
  const hole = getHole();
  const surface = sampleTerrain(hole, physics.pos.x, physics.pos.z).surface;
  const distToPin = physics.getDistanceToPinM(hole);

  if (playCamView === "drone") {
    desiredCamPos.set(...hole.explorerCam.pos);
    desiredCamLook.set(...hole.explorerCam.target);
    return;
  }

  if (swingPhase === "flight") {
    // Dynamic broadcast chase camera smoothly trailing the shot over canyon/lake
    const vx = physics.vel.x;
    const vz = physics.vel.z;
    const hSpd = Math.hypot(vx, vz);
    const backX = hSpd > 0.8 ? -vx / hSpd : -Math.sin(aimYaw);
    const backZ = hSpd > 0.8 ? -vz / hSpd : Math.cos(aimYaw);
    const isGreenNear = distToPin < 24 && physics.hasLanded;
    const backDist = isGreenNear ? 9.5 : 17.5;
    const upDist = isGreenNear ? 4.8 : 7.8;

    desiredCamPos.set(
      physics.pos.x + backX * backDist,
      Math.max(physics.pos.y + upDist, sampleTerrain(hole, physics.pos.x + backX * backDist, physics.pos.z + backZ * backDist).y + 2.6),
      physics.pos.z + backZ * backDist
    );
    desiredCamLook.set(
      THREE.MathUtils.lerp(physics.pos.x, hole.pin.x, 0.28),
      THREE.MathUtils.lerp(physics.pos.y, sampleTerrain(hole, hole.pin.x, hole.pin.z).y + 0.6, 0.25),
      THREE.MathUtils.lerp(physics.pos.z, hole.pin.z, 0.28)
    );
    return;
  }

  // Aiming / Ready / Putting camera directly behind ball looking down aimYaw
  const dirX = Math.sin(aimYaw);
  const dirZ = -Math.cos(aimYaw);
  const isPutting = surface === "green" || distToPin < 22;
  const back = isPutting ? Math.min(8.2, Math.max(4.6, distToPin * 0.45)) : hole.teeCamOffset.back;
  const up = isPutting ? 2.65 : hole.teeCamOffset.up;

  const camX = physics.pos.x - dirX * back;
  const camZ = physics.pos.z - dirZ * back;
  const groundAtCam = sampleTerrain(hole, camX, camZ).y;
  desiredCamPos.set(camX, Math.max(physics.pos.y + up, groundAtCam + 1.8), camZ);

  const lookAhead = isPutting ? Math.min(distToPin + 1.5, 16) : 56;
  const lx = physics.pos.x + dirX * lookAhead;
  const lz = physics.pos.z + dirZ * lookAhead;
  const ly = isPutting ? sampleTerrain(hole, hole.pin.x, hole.pin.z).y + 0.4 : sampleTerrain(hole, hole.pin.x, hole.pin.z).y + 2.0;
  desiredCamLook.set(lx, ly, lz);
}

function snapPlayCamera(immediate = false) {
  computePlayCameraTargets();
  if (immediate) {
    camera.position.copy(desiredCamPos);
    camera.lookAt(desiredCamLook);
  }
}

// ============================================================================
// SWING METER & SHOT RESOLUTION
// ============================================================================
const meterFillEl = document.getElementById("meter-fill");
const meterNeedleEl = document.getElementById("meter-needle");
const meterPowerPinEl = document.getElementById("meter-power-pin");
const meterSweetEl = document.getElementById("meter-sweet");
const btnSwingEl = document.getElementById("btn-swing");
const btnNextHoleEl = document.getElementById("btn-next-hole");

function resetSwingMeter() {
  swingPhase = "ready";
  meterVal = 0;
  meterDir = 1;
  meterFillEl.style.width = "0%";
  meterNeedleEl.style.left = "0%";
  meterPowerPinEl.classList.add("is-hidden");
  meterSweetEl.style.left = "44%";
  meterSweetEl.style.width = "12%";
  btnSwingEl.classList.remove("is-hidden");
  btnSwingEl.disabled = false;
  btnNextHoleEl.classList.add("is-hidden");
  renderPlayUI();
  updateAimPreview();
}

function handleSwingTap() {
  if (appMode !== "play") return;
  audio.ensure();
  const hole = getHole();
  const club = getClub();

  if (swingPhase === "ready") {
    swingPhase = "power";
    meterVal = 0.05;
    meterDir = 1;
    meterPowerPinEl.classList.add("is-hidden");
    btnSwingEl.textContent = I18N[lang].btnSwingPower;
    hideToast();
    return;
  }

  if (swingPhase === "power") {
    lockedPower = Math.max(0.14, meterVal);
    meterPowerPinEl.style.left = `${(lockedPower * 100).toFixed(1)}%`;
    meterPowerPinEl.classList.remove("is-hidden");

    if (club.isPutter) {
      // Putting uses clean 2-tap (Start -> Lock Speed) so putting feels crisp & intuitive!
      executeShot(lockedPower, 0);
    } else {
      swingPhase = "impact";
      meterVal = 0.0;
      meterDir = 1;
      btnSwingEl.textContent = I18N[lang].btnSwingImpact;
    }
    return;
  }

  if (swingPhase === "impact") {
    // Center sweet spot is 0.50 (44%..56% brass zone)
    const err = THREE.MathUtils.clamp((meterVal - 0.5) / 0.5, -1, 1);
    const deadZoneErr = Math.abs(err) < 0.12 ? 0 : err;
    executeShot(lockedPower, deadZoneErr);
  }
}

function executeShot(powerRatio, sweetSpotErr) {
  const hole = getHole();
  const club = getClub();
  const lie = sampleTerrain(hole, physics.pos.x, physics.pos.z).surface;

  strokesOnHole += 1;
  swingPhase = "flight";
  playCamView = "follow";
  btnSwingEl.disabled = true;
  aimLine.visible = false;
  reticleRing.visible = false;
  clearTracer();

  physics.launch(hole, club, aimYaw, powerRatio, sweetSpotErr, lie);
  renderPlayUI();
}

function showToast(title, sub) {
  document.getElementById("toast-title").textContent = title;
  document.getElementById("toast-sub").textContent = sub;
  document.getElementById("shot-toast").classList.remove("is-hidden");
}
function hideToast() {
  document.getElementById("shot-toast").classList.add("is-hidden");
}

function getScoreLabel(strokes, par) {
  const t = I18N[lang];
  if (strokes === 1) return t.holeInOne;
  const d = strokes - par;
  if (d <= -2) return t.eagle;
  if (d === -1) return t.birdie;
  if (d === 0) return t.par;
  if (d === 1) return t.bogey;
  return t.doubleBogey;
}

function autoSelectClubForLie() {
  const hole = getHole();
  const distM = physics.getDistanceToPinM(hole);
  const distYds = distM * YARDS_PER_M;
  const surf = sampleTerrain(hole, physics.pos.x, physics.pos.z).surface;

  if (surf === "green" || (surf === "fringe" && distM < 14)) {
    selectedClubId = "pt";
  } else if (surf === "bunker" || distYds < 105) {
    selectedClubId = "sw";
  } else if (distYds < 135) {
    selectedClubId = "pw";
  } else if (distYds < 152) {
    selectedClubId = "9i";
  } else if (distYds < 168) {
    selectedClubId = "8i";
  } else if (distYds < 182) {
    selectedClubId = "7i";
  } else {
    selectedClubId = "6i";
  }
}

function onBallEvent(ev) {
  const hole = getHole();
  const t = I18N[lang];

  if (ev === "water") {
    strokesOnHole += 1; // +1 penalty stroke
    showToast(t.hazardWater, `${t.shotStrokes}: ${strokesOnHole}`);
    setTimeout(() => {
      if (appMode !== "play") return;
      physics.placeBall(hole, physics.lastSafePos.x, physics.lastSafePos.z);
      ballMesh.position.copy(physics.pos);
      playCamView = "tee";
      autoSelectClubForLie();
      aimYaw = Math.atan2(hole.pin.x - physics.pos.x, -(hole.pin.z - physics.pos.z));
      resetSwingMeter();
    }, 1450);
    return;
  }

  if (ev === "holed") {
    swingPhase = "holed";
    bestPinOnHoleM = Math.min(bestPinOnHoleM, 0.0);
    audio.playCupSink(strokesOnHole <= hole.par);
    const label = getScoreLabel(strokesOnHole, hole.par);
    const carryTxt = physics.carryM > 2 ? `${t.shotCarry} ${physics.getCarryYds()} yds · ` : "";
    showToast(label, `${carryTxt}${t.shotStrokes} ${strokesOnHole} (Par ${hole.par})`);

    // Capture a clean 3D viewport snapshot for the viral social scorecard
    renderer.render(scene, camera);
    try { latestSnapshotDataUrl = renderer.domElement.toDataURL("image/jpeg", 0.86); } catch (_) {}

    recordHoleResult(hole, strokesOnHole, bestPinOnHoleM);
    showNextHoleOrFinishButton();
    return;
  }

  if (ev === "settled") {
    const pinDistM = physics.getDistanceToPinM(hole);
    bestPinOnHoleM = Math.min(bestPinOnHoleM, pinDistM);
    const surf = sampleTerrain(hole, physics.pos.x, physics.pos.z).surface;

    // Auto-gimme inside 0.45m (keeps 3-hole viral challenge crisp and frustration-free!)
    if (pinDistM <= 0.45) {
      strokesOnHole += 1;
      onBallEvent("holed");
      return;
    }

    if (surf === "bunker") {
      showToast(t.hazardBunker, `${t.shotToPin} ${pinDistM.toFixed(1)} m`);
    } else if (surf === "green") {
      showToast(t.onGreenMsg, `${t.shotCarry} ${physics.getCarryYds()} yds · ${t.shotToPin} ${pinDistM.toFixed(1)} m`);
    } else {
      showToast(`${t.shotCarry} ${physics.getCarryYds()} yds`, `${t.shotToPin} ${Math.round(pinDistM * YARDS_PER_M)} yds`);
    }

    // Max stroke cap (Double Par = 6) so mobile casual players never get stuck
    if (strokesOnHole >= hole.par * 2) {
      swingPhase = "holed";
      recordHoleResult(hole, strokesOnHole, bestPinOnHoleM);
      showNextHoleOrFinishButton();
      return;
    }

    playCamView = "tee";
    autoSelectClubForLie();
    aimYaw = Math.atan2(hole.pin.x - physics.pos.x, -(hole.pin.z - physics.pos.z));
    resetSwingMeter();
  }
}

function recordHoleResult(hole, strokes, bestPinM) {
  const existing = holeResults.find((r) => r.holeId === hole.id);
  if (existing) {
    existing.strokes = strokes;
    existing.bestPinM = bestPinM;
  } else {
    holeResults.push({ holeId: hole.id, strokes, par: hole.par, bestPinM });
  }
}

function showNextHoleOrFinishButton() {
  const t = I18N[lang];
  btnSwingEl.classList.add("is-hidden");
  btnNextHoleEl.classList.remove("is-hidden");
  const isLast = isChallengeRun ? holeIdx >= SIGNATURE_HOLES.length - 1 : true;
  btnNextHoleEl.textContent = isLast ? t.btnFinishCard : t.btnNextHole;
}

// ============================================================================
// UI RENDERING & MODE SWITCHING
// ============================================================================
function setMode(mode, startFull3Hole = false) {
  appMode = mode === "play" ? "play" : "explore";
  document.body.classList.toggle("mode-explore", appMode === "explore");
  document.body.classList.toggle("mode-play", appMode === "play");
  document.getElementById("btn-mode-explore").classList.toggle("active", appMode === "explore");
  document.getElementById("btn-mode-play").classList.toggle("active", appMode === "play");
  document.getElementById("btn-mode-explore").setAttribute("aria-selected", String(appMode === "explore"));
  document.getElementById("btn-mode-play").setAttribute("aria-selected", String(appMode === "play"));

  if (appMode === "play") {
    if (startFull3Hole) {
      isChallengeRun = true;
      holeResults = [];
      loadHole(0, true);
    } else {
      loadHole(holeIdx, true);
    }
  } else {
    loadHole(holeIdx, false);
  }
}

function renderExplorerUI() {
  const t = I18N[lang];
  const hole = getHole();

  const isCompactNav = window.innerWidth <= 768;
  document.getElementById("brand-name").textContent = lang === "th" ? CLUB_INFO.nameTh : CLUB_INFO.nameEn;
  document.getElementById("brand-sub").textContent = t.brandSub;
  document.getElementById("btn-mode-explore").textContent = isCompactNav ? t.modeExploreShort : t.modeExplore;
  document.getElementById("btn-mode-play").textContent = isCompactNav ? t.modePlayShort : t.modePlay;
  document.getElementById("cta-book-txt").textContent = t.ctaBook;
  document.getElementById("btn-lang").textContent = lang === "th" ? "EN" : "TH";
  document.getElementById("lbl-course-dir").textContent = t.courseDirectory;
  document.getElementById("btn-accept-challenge").textContent = t.acceptChallenge;

  const listEl = document.getElementById("course-rail-list");
  listEl.innerHTML = SIGNATURE_HOLES.map((h, i) => `
    <button class="kk-rail-item ${i === holeIdx ? "active" : ""}" data-hidx="${i}" type="button">
      <div class="kk-ri-top">
        <span class="kk-ri-code num-tnum">${h.courseCode}</span>
        <span class="kk-ri-yds num-tnum">${h.yardage} YDS</span>
      </div>
      <div class="kk-ri-name">${lang === "th" ? h.courseNameTh : h.courseNameEn}</div>
      <div class="kk-ri-designer">${h.designerShort}</div>
    </button>
  `).join("");

  listEl.querySelectorAll(".kk-rail-item").forEach((btn) => {
    btn.addEventListener("click", () => loadHole(Number(btn.dataset.hidx), true));
  });

  document.getElementById("plate-tag").textContent = `${hole.courseCode} · ${hole.holeTag}`;
  document.getElementById("plate-title").textContent = lang === "th" ? hole.holeTitleTh : hole.holeTitleEn;
  document.getElementById("plate-yard").textContent = `${hole.yardage} YDS`;
  document.getElementById("plate-desc").textContent = lang === "th" ? hole.taglineTh : hole.taglineEn;
  document.getElementById("plate-hook").textContent = lang === "th" ? hole.marketingHookTh : hole.marketingHookEn;
  document.getElementById("lbl-designer").textContent = t.designerLbl;
  document.getElementById("plate-designer").textContent = hole.designerShort;
  document.getElementById("lbl-specs").textContent = t.specsLbl;
  document.getElementById("plate-specs").textContent = lang === "th" ? hole.holesMeta : hole.holesMetaEn;
  document.getElementById("btn-play-selected").textContent = t.playThisHole;
  document.getElementById("btn-play-3hole").textContent = t.start3Hole;

  // Booking modal labels
  document.getElementById("book-modal-title").textContent = t.bookModalTitle;
  document.getElementById("book-rate-ref").textContent = lang === "th" ? CLUB_INFO.rateRefTh : CLUB_INFO.rateRefEn;
  document.getElementById("book-rate-disclaimer").textContent = lang === "th" ? CLUB_INFO.rateDisclaimerTh : CLUB_INFO.rateDisclaimerEn;
  document.getElementById("btn-call-club").textContent = t.callClub;
  document.getElementById("btn-open-maps").textContent = t.openMaps;

  // Friend challenge banner if present in URL
  if (incomingChallenge) {
    const b = document.getElementById("challenge-banner");
    b.classList.remove("is-hidden");
    document.getElementById("challenge-banner-text").textContent = t.challengerBanner(
      incomingChallenge.name,
      formatToPar(incomingChallenge.score),
      incomingChallenge.pinM.toFixed(1)
    );
  }
}

function renderPlayUI() {
  const t = I18N[lang];
  const hole = getHole();
  const club = getClub();
  const distM = physics.getDistanceToPinM(hole);
  const surf = sampleTerrain(hole, physics.pos.x, physics.pos.z).surface;

  document.getElementById("tel-hole-code").textContent = `HOLE ${holeIdx + 1}/${SIGNATURE_HOLES.length} · ${hole.courseCode}`;
  document.getElementById("tel-hole-name").textContent = lang === "th" ? hole.courseNameTh : hole.courseNameEn;
  document.getElementById("lbl-dist").textContent = t.distLbl;
  document.getElementById("tel-dist").textContent =
    distM < 25 ? `${distM.toFixed(1)} M` : `${Math.round(distM * YARDS_PER_M)} YDS`;

  document.getElementById("lbl-elev").textContent = t.elevLbl;
  const curElevFt = Math.round((sampleTerrain(hole, hole.pin.x, hole.pin.z).y - physics.pos.y) / 0.3048);
  document.getElementById("tel-elev").textContent = `${curElevFt > 0 ? "+" : ""}${curElevFt} FT`;

  document.getElementById("lbl-wind").textContent = t.windLbl;
  document.getElementById("tel-wind").textContent = `${windMph} MPH`;
  document.getElementById("wind-arrow").style.transform = `rotate(${windAngleDeg}deg)`;

  document.getElementById("lbl-strokes").textContent = t.shotStrokes;
  document.getElementById("tel-strokes").textContent = `${strokesOnHole + (swingPhase === "holed" ? 0 : 1)} / PAR ${hole.par}`;

  document.getElementById("btn-toggle-cam").textContent = playCamView === "drone" ? t.btnTeeCam : t.btnOverviewCam;
  document.getElementById("btn-retry-hole").textContent = t.btnResetShot;
  document.getElementById("lie-badge").textContent = surf.toUpperCase();

  // Toggle 3D green slope grid ONLY when ball is actually on/next to putting green
  if (activeWorld) {
    activeWorld.slopeGrid.visible = appMode === "play" && (surf === "green" || surf === "fringe");
  }

  document.getElementById("play-hint").textContent = club.isPutter ? t.puttHint : t.aimHint;
  if (swingPhase === "ready") {
    btnSwingEl.textContent = club.isPutter ? t.btnPuttStart : t.btnSwingStart;
  }

  // Render Club Selector
  const strip = document.getElementById("club-strip");
  strip.innerHTML = CLUBS.map((c) => `
    <button class="kk-club-btn ${c.id === selectedClubId ? "active" : ""}" data-cid="${c.id}" type="button" title="${c.name} (${c.carryYds} yds)">
      ${c.short}
    </button>
  `).join("");
  strip.querySelectorAll(".kk-club-btn").forEach((b) => {
    b.addEventListener("click", () => {
      if (swingPhase !== "ready") return;
      selectedClubId = b.dataset.cid;
      renderPlayUI();
      updateAimPreview();
    });
  });
}

// ============================================================================
// SOCIAL SCORECARD MODAL & SHARE LOOP
// ============================================================================
let lastGeneratedCardCanvas = null;

async function openShareModal() {
  // Ensure all played/unplayed holes have clean entries
  const normalizedResults = SIGNATURE_HOLES.map((h) => {
    const found = holeResults.find((r) => r.holeId === h.id);
    return found || { holeId: h.id, strokes: h.par, par: h.par, bestPinM: 3.2 };
  });
  const totalDiff = normalizedResults.reduce((a, r) => a + (r.strokes - r.par), 0);
  const bestPin = Math.min(...normalizedResults.map((r) => r.bestPinM));

  const t = I18N[lang];
  const nameInput = document.getElementById("input-player-name");
  if (!nameInput.value) nameInput.value = lang === "th" ? "โปรแก่งกระจาน" : "KKCC Golfer";

  document.getElementById("share-modal-title").textContent = t.modalTitle;
  document.getElementById("share-modal-sub").textContent = t.modalSub;
  document.getElementById("lbl-player-name").textContent = t.playerNameLbl;
  nameInput.placeholder = t.playerNamePlaceholder;
  document.getElementById("voucher-badge").textContent = t.voucherBadge;
  document.getElementById("voucher-note").textContent = t.voucherNote;
  document.getElementById("btn-download-card").textContent = t.downloadCard;
  document.getElementById("btn-copy-challenge").textContent = t.copyChallenge;
  document.getElementById("btn-play-again").textContent = t.playAgain;

  const rebuildCard = async () => {
    const code = generateCampaignCode(totalDiff, nameInput.value);
    document.getElementById("voucher-code").textContent = code;
    const cardCanvas = await renderSocialScorecardCanvas({
      playerName: nameInput.value.trim() || "KKCC GOLFER",
      results: normalizedResults,
      lang,
      snapshotDataUrl: latestSnapshotDataUrl,
      campaignCode: code,
    });
    lastGeneratedCardCanvas = cardCanvas;
    const preview = document.getElementById("share-preview-canvas");
    const pctx = preview.getContext("2d");
    pctx.clearRect(0, 0, preview.width, preview.height);
    pctx.drawImage(cardCanvas, 0, 0, preview.width, preview.height);
  };

  nameInput.oninput = rebuildCard;
  document.getElementById("btn-copy-challenge").onclick = async () => {
    const shareUrl = buildChallengeUrl(nameInput.value.trim() || "Golfer", totalDiff, bestPin);
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch (_) {
      window.prompt("Copy challenge URL:", shareUrl);
    }
    document.getElementById("btn-copy-challenge").textContent = t.copiedChallenge;
    setTimeout(() => { document.getElementById("btn-copy-challenge").textContent = t.copyChallenge; }, 2200);
  };

  document.getElementById("btn-download-card").onclick = () => {
    if (!lastGeneratedCardCanvas) return;
    const a = document.createElement("a");
    a.download = `kaeng-krachan-scorecard-${Date.now()}.png`;
    a.href = lastGeneratedCardCanvas.toDataURL("image/png");
    a.click();
  };

  await rebuildCard();
  document.getElementById("share-modal").classList.remove("is-hidden");
}

// ============================================================================
// POINTER AIMING, BUTTONS & KEYBOARD CONTROLS
// ============================================================================
let draggingAim = false;
let dragLastX = 0;

renderer.domElement.addEventListener("pointerdown", (e) => {
  if (appMode !== "play" || swingPhase !== "ready" || playCamView === "drone") return;
  draggingAim = true;
  dragLastX = e.clientX;
  renderer.domElement.setPointerCapture?.(e.pointerId);
});
renderer.domElement.addEventListener("pointermove", (e) => {
  if (!draggingAim || appMode !== "play" || swingPhase !== "ready") return;
  const dx = e.clientX - dragLastX;
  dragLastX = e.clientX;
  aimYaw += dx * (isTouchMobile ? 0.0042 : 0.003);
  updateAimPreview();
});
const stopAimDrag = () => { draggingAim = false; };
renderer.domElement.addEventListener("pointerup", stopAimDrag);
renderer.domElement.addEventListener("pointercancel", stopAimDrag);

document.getElementById("btn-aim-left").addEventListener("click", () => {
  if (swingPhase !== "ready") return;
  aimYaw -= 0.04;
  updateAimPreview();
});
document.getElementById("btn-aim-right").addEventListener("click", () => {
  if (swingPhase !== "ready") return;
  aimYaw += 0.04;
  updateAimPreview();
});

document.getElementById("btn-mode-explore").addEventListener("click", () => setMode("explore"));
document.getElementById("btn-mode-play").addEventListener("click", () => setMode("play", true));
document.getElementById("btn-play-selected").addEventListener("click", () => {
  isChallengeRun = false;
  setMode("play", false);
});
document.getElementById("btn-play-3hole").addEventListener("click", () => setMode("play", true));
document.getElementById("btn-accept-challenge").addEventListener("click", () => {
  document.getElementById("challenge-banner").classList.add("is-hidden");
  setMode("play", true);
});

btnSwingEl.addEventListener("click", handleSwingTap);
btnNextHoleEl.addEventListener("click", () => {
  if (isChallengeRun && holeIdx < SIGNATURE_HOLES.length - 1) {
    loadHole(holeIdx + 1, true);
  } else {
    openShareModal();
  }
});

document.getElementById("btn-toggle-cam").addEventListener("click", () => {
  if (swingPhase === "flight") return;
  playCamView = playCamView === "drone" ? "tee" : "drone";
  controls.enabled = playCamView === "drone";
  if (playCamView === "drone") {
    const hole = getHole();
    camera.position.set(...hole.explorerCam.pos);
    controls.target.set(...hole.explorerCam.target);
    controls.update();
  }
  renderPlayUI();
});

document.getElementById("btn-retry-hole").addEventListener("click", () => loadHole(holeIdx, true));

document.getElementById("btn-lang").addEventListener("click", () => {
  lang = lang === "th" ? "en" : "th";
  document.documentElement.lang = lang;
  renderExplorerUI();
  renderPlayUI();
});

document.getElementById("btn-audio").addEventListener("click", () => {
  audio.muted = !audio.muted;
  document.getElementById("icon-audio-on").classList.toggle("is-hidden", audio.muted);
  document.getElementById("icon-audio-off").classList.toggle("is-hidden", !audio.muted);
});

document.getElementById("btn-open-book").addEventListener("click", () => {
  document.getElementById("book-modal").classList.remove("is-hidden");
});
document.getElementById("btn-close-book").addEventListener("click", () => {
  document.getElementById("book-modal").classList.add("is-hidden");
});
document.getElementById("btn-close-share").addEventListener("click", () => {
  document.getElementById("share-modal").classList.add("is-hidden");
});
document.getElementById("btn-play-again").addEventListener("click", () => {
  document.getElementById("share-modal").classList.add("is-hidden");
  setMode("play", true);
});

// Close modals on Escape & Swing via Spacebar / Arrow keys
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    document.getElementById("share-modal").classList.add("is-hidden");
    document.getElementById("book-modal").classList.add("is-hidden");
    return;
  }
  if (document.activeElement && document.activeElement.tagName === "INPUT") return;
  if (appMode !== "play") return;

  if (e.code === "Space") {
    e.preventDefault();
    if (swingPhase === "holed") btnNextHoleEl.click();
    else handleSwingTap();
  } else if (e.key === "ArrowLeft" && swingPhase === "ready") {
    aimYaw -= 0.035;
    updateAimPreview();
  } else if (e.key === "ArrowRight" && swingPhase === "ready") {
    aimYaw += 0.035;
    updateAimPreview();
  }
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.fov = window.innerWidth < 768 ? 56 : 48;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderExplorerUI();
});

// ============================================================================
// MAIN 60FPS ANIMATION LOOP
// ============================================================================
const clock = new THREE.Clock();
let smoothLook = new THREE.Vector3(0, 0, -20);

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;
  const hole = getHole();

  // Animate tropical water waves & fluttering championship flag
  if (activeWorld) {
    activeWorld.update(elapsed, THREE.MathUtils.degToRad(windAngleDeg), windMph);
  }

  // Update splash/sand particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    p.vy -= 9.81 * dt;
    p.mesh.position.x += p.vx * dt;
    p.mesh.position.y += p.vy * dt;
    p.mesh.position.z += p.vz * dt;
    p.mat.opacity = Math.max(0, p.life);
    if (p.life <= 0) {
      scene.remove(p.mesh);
      particles.splice(i, 1);
    }
  }

  if (appMode === "explore") {
    if (explorerAutoRotate) {
      // Gentle scenic helicopter sway (±22°) over the open valley — never clips into flanking mountain ridges!
      explorerOrbitClock += dt * 0.24;
      const swayAng = Math.sin(explorerOrbitClock) * 0.38;
      const baseOff = explorerOrbitOrigin.clone().sub(controls.target);
      baseOff.applyAxisAngle(new THREE.Vector3(0, 1, 0), swayAng);
      camera.position.copy(controls.target).add(baseOff);
      const minClearY = sampleTerrain(hole, camera.position.x, camera.position.z).y + 18.0;
      if (camera.position.y < minClearY) camera.position.y = minClearY;
    }
    controls.update();
  } else {
    // Advance 3-stage swing meter smoothly
    if (swingPhase === "power" || swingPhase === "impact") {
      const speed = swingPhase === "power" ? 1.15 : 1.55;
      meterVal += meterDir * speed * dt;
      if (meterVal >= 1.0) { meterVal = 1.0; meterDir = -1; }
      if (meterVal <= 0.0) { meterVal = 0.0; meterDir = 1; }
      meterNeedleEl.style.left = `${(meterVal * 100).toFixed(1)}%`;
      if (swingPhase === "power") {
        meterFillEl.style.width = `${(meterVal * 100).toFixed(1)}%`;
      }
    }

    // Advance 120Hz sub-stepped golf physics when ball is in motion
    if (swingPhase === "flight") {
      const ev = physics.step(hole, dt, getWindVectorMps(), (kind, pos) => spawnBurst(kind, pos));
      ballMesh.position.copy(physics.pos);
      updateTracer();
      if (ev) onBallEvent(ev);
    }

    if (playCamView === "drone") {
      controls.update();
    } else {
      computePlayCameraTargets();
      const lerpAmt = swingPhase === "flight" ? 1 - Math.exp(-5.2 * dt) : 1 - Math.exp(-7.5 * dt);
      camera.position.lerp(desiredCamPos, lerpAmt);
      smoothLook.lerp(desiredCamLook, lerpAmt);
      camera.lookAt(smoothLook);
    }
  }

  renderer.render(scene, camera);
}

// ============================================================================
// BOOTSTRAP
// ============================================================================
loadHole(0, true);
smoothLook.set(0, 0, -25);
animate();

// Fade out loader cleanly after initial 3D frame renders
requestAnimationFrame(() => {
  setTimeout(() => {
    document.getElementById("loading-screen").classList.add("hidden");
  }, 240);
});
