import * as THREE from "three";
import {
  CLUB_INFO,
  CLUBS,
  HOLES_27,
  I18N,
  getCourseHoles,
} from "./data/holes27.js?v=20261228f";
import { buildCourseWorld, sampleTerrain, sampleNormal } from "./engine/terrain.js?v=20261228f";
import { BALL_RADIUS, GolfAudio, GolfPhysicsEngine, simulateBallGuide } from "./engine/physics.js?v=20261228f";
import { GolfClashSling } from "./engine/sling.js?v=20261228f";
import {
  buildChallengeUrl,
  buildEmojiScorecard,
  formatToPar,
  generateCampaignCode,
  parseChallengeFromUrl,
  renderSocialScorecardCanvas,
} from "./engine/sharecard.js?v=20261228f";

const YARDS_PER_M = 1.0936133;
const M_PER_YARD = 0.9144;
const STORAGE_KEY = "kkcc_27h_scores_v2";
const APPLE_SANS = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "SF Pro TH", "Sukhumvit Set", "Thonburi", "Inter Variable", "Anuphan Variable", sans-serif';
const APPLE_NUM  = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Rounded", "SF Pro Text", "SF Pro TH", "Inter Variable", "Anuphan Variable", sans-serif';

// Pre-Rendered 2.5D Anime WebP Club Head Icons (< 10 KB each, preloaded for 0ms swap!)
const CLUB_ICON_MAP = {
  dr: "/assets/icons/club_driver.webp",
  "3w": "/assets/icons/club_3wood.webp",
  "5i": "/assets/icons/club_5iron.webp",
  "7i": "/assets/icons/club_5iron.webp",
  "8i": "/assets/icons/club_5iron.webp",
  "9i": "/assets/icons/club_5iron.webp",
  pw: "/assets/icons/club_pw.webp",
  sw: "/assets/icons/club_sw.webp",
  pt: "/assets/icons/club_putter.webp",
};

function getClubIconUrl(club) {
  return CLUB_ICON_MAP[club.id] || CLUB_ICON_MAP["5i"];
}

// Warm browser image cache for every unique club icon so bag drawer & swaps never blink
for (const url of new Set(Object.values(CLUB_ICON_MAP))) {
  const pre = new Image();
  pre.src = url;
}

// ============================================================================
// PERSISTENT 27-HOLE STATE
// ============================================================================
const isTouchMobile =
  window.matchMedia("(pointer: coarse)").matches ||
  /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

function loadScoreMap() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") || {}; } catch { return {}; }
}
function saveScoreMap(map) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(map)); } catch {}
}

const urlInfo = parseChallengeFromUrl();
let lang = "th";
let scoreMap = loadScoreMap();
let currentHoleIdx = urlInfo.holeId
  ? HOLES_27.findIndex((h) => h.id === urlInfo.holeId)
  : 2; // Open directly on Signature Hole C3 (Jack Nicklaus Par 5)!
if (currentHoleIdx < 0) currentHoleIdx = 2;

let activeCourseTab = HOLES_27[currentHoleIdx].course;
let camMode = "sling"; // "sling" | "aim" | "flight"
let strokesOnHole = 0;
let selectedClubId = "dr";
let windMph = 7.4;
let windAngleDeg = 48;
let spinAdjust = 0; // -1 (Max Backspin) .. +1 (Max Topspin)
let targetPos = new THREE.Vector3();
let liveCurlRatio = 0;
let liveAimOffsetRad = 0;
let livePullPower = 1.0;
let isHoledOut = false;
let latestSnapshotDataUrl = null;
let calloutTimer = null;

const audio = new GolfAudio();
const physics = new GolfPhysicsEngine(audio);

// ============================================================================
// THREE.JS RENDERER, LIGHTING, BALL, TEE PEG, BALL GUIDE & SHOT TRACER
// ============================================================================
const wrap = document.getElementById("canvas-wrap");
const renderer = new THREE.WebGLRenderer({
  antialias: !(isTouchMobile && window.devicePixelRatio >= 2),
  powerPreference: "high-performance",
  preserveDrawingBuffer: true,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isTouchMobile ? 1.5 : 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = isTouchMobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
wrap.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  window.innerWidth < 768 ? 55 : 46,
  window.innerWidth / window.innerHeight,
  0.2,
  1200
);

const hemiLight = new THREE.HemisphereLight(0xdcf4ff, 0x457848, 1.32);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff4d2, 2.4);
sunLight.castShadow = true;
const sRes = isTouchMobile ? 1024 : 2048;
sunLight.shadow.mapSize.set(sRes, sRes);
sunLight.shadow.camera.left = -220;
sunLight.shadow.camera.right = 220;
sunLight.shadow.camera.top = 260;
sunLight.shadow.camera.bottom = -260;
sunLight.shadow.camera.near = 20;
sunLight.shadow.camera.far = 650;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight);

// 3D Golf Ball + Contact Ground Shadow + Wooden Tee Peg
const ballMesh = new THREE.Mesh(
  new THREE.SphereGeometry(BALL_RADIUS, 20, 16),
  new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, metalness: 0.04 })
);
ballMesh.castShadow = true;
scene.add(ballMesh);

// Grounded contact shadow disc right beneath the ball (scales subtly when airborne)
const ballShadowGeo = new THREE.CircleGeometry(BALL_RADIUS * 1.15, 20);
ballShadowGeo.rotateX(-Math.PI * 0.5);
const ballShadowMat = new THREE.MeshBasicMaterial({
  color: 0x05120b,
  transparent: true,
  opacity: 0.42,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -1,
});
const ballShadow = new THREE.Mesh(ballShadowGeo, ballShadowMat);
scene.add(ballShadow);

const teePeg = new THREE.Mesh(
  new THREE.CylinderGeometry(0.032, 0.014, 0.14, 8),
  new THREE.MeshStandardMaterial({ color: 0xe8c47a, roughness: 0.65 })
);
scene.add(teePeg);

const upAxis = new THREE.Vector3(0, 1, 0);
function syncBallVisual() {
  if (!activeWorld) return;
  const hole = getHole();
  const px = physics.pos.x;
  const pz = physics.pos.z;
  const groundY = activeWorld.getExactMeshY(px, pz);

  if (physics.state === "holed") {
    // Ball drops cleanly INSIDE the cup below the white rim (never half-buried in grass!)
    ballMesh.visible = false;
    ballShadow.visible = false;
    return;
  }
  if (physics.state === "water") {
    ballMesh.visible = false;
    ballShadow.visible = false;
    return;
  }

  ballMesh.visible = true;
  const teeLift = teePeg.visible ? 0.045 : 0.0;
  const minVisualY = groundY + BALL_RADIUS + teeLift;
  const visY = Math.max(physics.pos.y + teeLift, minVisualY);
  ballMesh.position.set(px, visY, pz);
  // Subtle mobile sports camera-distance scaling during flight so the golf ball stays unmistakably visible mid-air!
  if (camMode === "flight") {
    const camDist = camera.position.distanceTo(ballMesh.position);
    const flightScale = THREE.MathUtils.clamp(1.0 + (camDist - 7.0) * 0.085, 1.0, 2.4);
    ballMesh.scale.setScalar(flightScale);
  } else {
    ballMesh.scale.setScalar(1.0);
  }

  // Align contact shadow cleanly to exact terrain triangle + surface normal
  const alt = Math.max(0, visY - (groundY + BALL_RADIUS));
  ballShadow.visible = alt < 24;
  if (ballShadow.visible) {
    ballShadow.position.set(px, groundY + 0.014, pz);
    ballShadow.quaternion.setFromUnitVectors(upAxis, sampleNormal(hole, px, pz));
    const s = Math.max(0.45, 1.0 - alt * 0.04);
    ballShadow.scale.setScalar(s);
    ballShadowMat.opacity = Math.max(0.08, 0.42 - alt * 0.025);
  }
}

// Glowing Cyan Golf Clash Ball Guide Arc
const guideGeo = new THREE.BufferGeometry();
const guideMat = new THREE.LineBasicMaterial({ color: 0x6ff8ff, transparent: true, opacity: 0.92 });
const guideLine = new THREE.Line(guideGeo, guideMat);
scene.add(guideLine);

// Golden PGA Shot Tracer Ribbon + Luminous Comet Trail Beads (visible across WebGL/ANGLE mobile & desktop!)
const tracerGeo = new THREE.BufferGeometry();
const tracerMat = new THREE.LineBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.96 });
const tracerLine = new THREE.Line(tracerGeo, tracerMat);
scene.add(tracerLine);

const TRAIL_DOT_COUNT = 26;
const trailDotGeo = new THREE.SphereGeometry(0.11, 7, 7);
const trailDotMats = [];
const trailDots = [];
for (let i = 0; i < TRAIL_DOT_COUNT; i++) {
  const frac = (i + 1) / TRAIL_DOT_COUNT;
  const mat = new THREE.MeshBasicMaterial({
    color: frac > 0.7 ? 0xfff8c8 : 0xffcf40,
    transparent: true,
    opacity: 0.14 + frac * 0.72,
    depthWrite: false,
  });
  const m = new THREE.Mesh(trailDotGeo, mat);
  m.visible = false;
  scene.add(m);
  trailDotMats.push(mat);
  trailDots.push(m);
}

function updateFlightComet(pts) {
  if (!pts || pts.length < 2) {
    for (let i = 0; i < TRAIL_DOT_COUNT; i++) trailDots[i].visible = false;
    return;
  }
  const n = pts.length;
  const start = Math.max(0, n - 42);
  const span = Math.max(1, n - 1 - start);
  for (let i = 0; i < TRAIL_DOT_COUNT; i++) {
    const frac = i / (TRAIL_DOT_COUNT - 1);
    const idx = Math.min(n - 1, Math.round(start + frac * span));
    const pt = pts[idx];
    const dot = trailDots[i];
    dot.visible = true;
    dot.position.copy(pt);
    const s = 0.25 + frac * 0.85;
    dot.scale.setScalar(s);
  }
}

// Splash / Sand Burst Particles
const particles = [];
const particleGeo = new THREE.SphereGeometry(0.15, 6, 6);
function spawnBurst(kind, origin) {
  const mat = new THREE.MeshBasicMaterial({
    color: kind === "water" ? 0xd9f7ff : 0xf6ecd0,
    transparent: true,
    opacity: 0.92,
  });
  for (let i = 0; i < (kind === "water" ? 26 : 18); i++) {
    const m = new THREE.Mesh(particleGeo, mat);
    m.position.copy(origin);
    const a = Math.random() * Math.PI * 2;
    const spd = 2.0 + Math.random() * 4.6;
    scene.add(m);
    particles.push({ mesh: m, vx: Math.cos(a) * spd, vy: 3.0 + Math.random() * 4.5, vz: Math.sin(a) * spd, life: 0.85, mat });
  }
}

let activeWorld = null;
function getHole() { return HOLES_27[currentHoleIdx]; }
function getClub() { return CLUBS.find((c) => c.id === selectedClubId) || CLUBS[0]; }
function getWindVecMps() {
  const rad = THREE.MathUtils.degToRad(windAngleDeg);
  const mps = windMph * 0.44704;
  return new THREE.Vector3(Math.sin(rad) * mps, 0, -Math.cos(rad) * mps);
}
function getAimYaw() {
  return Math.atan2(targetPos.x - physics.pos.x, -(targetPos.z - physics.pos.z));
}

// ============================================================================
// GOLF CLASH PULL-BACK THUMB SLING WIDGET
// ============================================================================
const sling = new GolfClashSling(document.getElementById("sling-canvas"), {
  onPullChange({ active, power, curl, aimOffsetRad }) {
    livePullPower = active ? Math.max(0.18, power) : 1.0;
    liveCurlRatio = active ? curl : 0;
    liveAimOffsetRad = active ? (aimOffsetRad || 0) : 0;
    updateBallGuide();
  },
  onCancel() {
    livePullPower = 1.0;
    liveCurlRatio = 0;
    liveAimOffsetRad = 0;
    updateBallGuide();
  },
  onRelease({ power, curl, aimOffsetRad, needleErr, tag, isPerfect }) {
    const finalOffset = aimOffsetRad || 0;
    livePullPower = 1.0;
    liveCurlRatio = 0;
    liveAimOffsetRad = 0;
    fireGolfShot(power, curl, finalOffset, needleErr, tag, isPerfect);
  },
});

// ============================================================================
// TOPSPIN / BACKSPIN DRAGGABLE BALL PAD (REAL PHYSICS + BALL GUIDE!)
// ============================================================================
const spinPad = document.getElementById("spin-pad");
const spinCross = document.getElementById("spin-cross");
const spinMiniDot = document.getElementById("spin-mini-dot");
const spinValEl = document.getElementById("spin-val");
let draggingSpin = false;

function updateSpinFromClientY(clientY) {
  const rect = spinPad.getBoundingClientRect();
  const norm = ((clientY - rect.top) / rect.height) * 2 - 1; // -1 (top) .. +1 (bottom)
  const clamped = Math.max(-1, Math.min(1, norm));
  spinAdjust = -clamped; // Up = +1 Topspin, Down = -1 Backspin
  const pctY = `${50 + clamped * 32}%`;
  spinCross.style.top = pctY;
  if (spinMiniDot) spinMiniDot.style.top = pctY;
  const bars = Math.round(spinAdjust * 5);
  spinValEl.textContent = bars > 0 ? `+${bars} TOP` : bars < 0 ? `${bars} BACK` : "0";
  updateBallGuide();
}

spinPad.addEventListener("pointerdown", (e) => {
  draggingSpin = true;
  spinPad.setPointerCapture?.(e.pointerId);
  updateSpinFromClientY(e.clientY);
});
spinPad.addEventListener("pointermove", (e) => {
  if (!draggingSpin) return;
  updateSpinFromClientY(e.clientY);
});
const stopSpinDrag = () => { draggingSpin = false; };
spinPad.addEventListener("pointerup", stopSpinDrag);
spinPad.addEventListener("pointercancel", stopSpinDrag);

// ============================================================================
// HOLE LOADING, SMART TARGET & AUTO CLUB SELECTION
// ============================================================================
function pickSmartClubForDistance(distYds, surface) {
  if (surface === "green" || (surface === "fringe" && distYds < 18)) return "pt";
  if (surface === "bunker" && distYds < 98) return "sw";
  for (let i = CLUBS.length - 2; i >= 0; i--) {
    if (CLUBS[i].carryYds >= distYds - 4) return CLUBS[i].id;
  }
  return "dr";
}

function placeSmartTarget(hole) {
  const from = physics.pos;
  const surf = sampleTerrain(hole, from.x, from.z).surface;
  const distToPinM = physics.getDistanceToPinM(hole);
  const distToPinYds = distToPinM * YARDS_PER_M;

  if (surf === "green" || distToPinYds <= 255) {
    targetPos.set(hole.pin.x, sampleTerrain(hole, hole.pin.x, hole.pin.z).y, hole.pin.z);
    selectedClubId = pickSmartClubForDistance(distToPinYds, surf);
  } else {
    const aimWp = hole.waypoints[Math.min(2, hole.waypoints.length - 1)];
    const vx = aimWp.x - from.x;
    const vz = aimWp.z - from.z;
    const vLen = Math.hypot(vx, vz) || 1;
    const stepM = Math.min(235, distToPinM - 15);
    const tx = from.x + (vx / vLen) * stepM;
    const tz = from.z + (vz / vLen) * stepM;
    targetPos.set(tx, sampleTerrain(hole, tx, tz).y, tz);
    selectedClubId = "dr";
  }
}

function loadHole(idx) {
  currentHoleIdx = ((idx % HOLES_27.length) + HOLES_27.length) % HOLES_27.length;
  const hole = getHole();
  activeCourseTab = hole.course;

  if (activeWorld) activeWorld.dispose();
  activeWorld = buildCourseWorld(scene, hole, isTouchMobile);

  sunLight.color.setHex(hole.palette.sunColor);
  sunLight.position.set(...hole.palette.sunPos);

  const [wMin, wMax] = hole.windRange || [4, 11];
  windMph = Math.round((wMin + Math.random() * (wMax - wMin)) * 10) / 10;
  windAngleDeg = Math.round(Math.random() * 360);

  strokesOnHole = 0;
  spinAdjust = 0;
  spinCross.style.top = "50%";
  if (spinMiniDot) spinMiniDot.style.top = "50%";
  spinValEl.textContent = "0";
  isHoledOut = false;
  camMode = "sling";
  liveCurlRatio = 0;
  livePullPower = 1.0;

  physics.placeBall(hole, hole.tee.x, hole.tee.z);
  const exactTeeY = activeWorld.getExactMeshY(hole.tee.x, hole.tee.z);
  teePeg.position.set(hole.tee.x, exactTeeY + 0.025, hole.tee.z);
  teePeg.visible = true;
  syncBallVisual();
  tracerGeo.setFromPoints([]);
  updateFlightComet([]);
  placeSmartTarget(hole);

  document.getElementById("holed-bar").classList.add("is-hidden");
  document.getElementById("sling-stage").classList.remove("is-hidden");
  document.getElementById("spin-popover").classList.add("is-hidden");
  document.getElementById("club-drawer").classList.add("is-hidden");
  hideCallout();

  syncSlingConfig();
  updateBallGuide();
  snapCamera(true);
  renderHUD();
  drawHoleMiniMap();
}

function syncSlingConfig() {
  const club = getClub();
  const showSling = camMode === "sling" && !isHoledOut && physics.state === "idle";
  sling.setConfig({
    enabled: showSling,
    isPutter: !!club.isPutter,
    needleSpeed: club.needleSpd || 1.1,
  });
  document.getElementById("btn-take-shot").classList.toggle("is-hidden", camMode !== "aim");
  document.getElementById("btn-cam-toggle").classList.toggle("active", camMode === "aim");
}

function updateBallGuide() {
  if (physics.state !== "idle" || isHoledOut || !activeWorld) {
    guideLine.visible = false;
    if (activeWorld) activeWorld.bullseye.visible = false;
    return;
  }

  const hole = getHole();
  const club = getClub();
  const lie = sampleTerrain(hole, physics.pos.x, physics.pos.z).surface;
  const distToTargetM = Math.hypot(targetPos.x - physics.pos.x, targetPos.z - physics.pos.z);
  const maxClubM = club.carryYds * M_PER_YARD;
  const basePower = club.isPutter
    ? Math.min(1.0, Math.max(0.18, Math.pow(distToTargetM / 28, 0.72)))
    : Math.min(1.0, Math.max(0.22, distToTargetM / Math.max(10, maxClubM)));

  const sim = simulateBallGuide(
    hole,
    physics.pos,
    club,
    getAimYaw() + liveAimOffsetRad,
    basePower * livePullPower,
    liveCurlRatio,
    lie,
    spinAdjust
  );
  // Keep guide points cleanly above rendered GPU mesh surface so line never clips through sloped greens!
  for (const pt of sim.points) {
    const gy = activeWorld.getExactMeshY(pt.x, pt.z) + 0.04;
    if (pt.y < gy) pt.y = gy;
  }
  guideGeo.setFromPoints(sim.points);
  // Flash BRIGHT GOLD when putting line drops right into the cup!
  guideMat.color.setHex(sim.willHole ? 0xffdf59 : 0x6ff8ff);
  guideLine.visible = true;

  const ty = activeWorld.getExactMeshY(targetPos.x, targetPos.z);
  activeWorld.bullseye.position.set(targetPos.x, Math.max(ty, hole.waterLevel) + 0.14, targetPos.z);
  activeWorld.bullseye.scale.setScalar(1.0);
  // Hide large 5-ring fairway bullseye on putts so cup & flagstick stay crystal clear!
  activeWorld.bullseye.visible = !club.isPutter;
  activeWorld.slopeGrid.visible = lie === "green" || (lie === "fringe" && club.isPutter);
}

// ============================================================================
// SHOT EXECUTION & RESOLUTION
// ============================================================================
function fireGolfShot(pullPower, curlRatio, aimOffsetRad, needleErr, tag, isPerfect) {
  const hole = getHole();
  const club = getClub();
  const lie = sampleTerrain(hole, physics.pos.x, physics.pos.z).surface;
  const distToTargetM = Math.hypot(targetPos.x - physics.pos.x, targetPos.z - physics.pos.z);
  const maxClubM = club.carryYds * M_PER_YARD;

  const basePower = club.isPutter
    ? Math.min(1.0, Math.max(0.18, Math.pow(distToTargetM / 28, 0.72)))
    : Math.min(1.0, Math.max(0.22, distToTargetM / Math.max(10, maxClubM)));

  strokesOnHole += 1;
  const launchYaw = getAimYaw() + aimOffsetRad;
  flightDir.set(Math.sin(launchYaw), 0, -Math.cos(launchYaw)).normalize();
  camMode = "flight";
  teePeg.visible = false;
  document.getElementById("spin-popover").classList.add("is-hidden");
  document.getElementById("club-drawer").classList.add("is-hidden");
  syncSlingConfig();
  guideLine.visible = false;
  if (activeWorld) activeWorld.bullseye.visible = false;
  tracerGeo.setFromPoints([]);
  updateFlightComet([]);

  const t = I18N[lang];
  const tagTxt =
    tag === "perfect" ? t.perfectShot : tag === "greatLeft" ? t.greatLeft : tag === "greatRight" ? t.greatRight : t.goodShot;
  const curlTxt = Math.abs(curlRatio) > 0.18 ? (curlRatio < 0 ? " · FADE" : " · DRAW") : "";
  showCallout(tagTxt, `${club.name}${curlTxt}`, 1800);

  physics.launch(hole, club, launchYaw, basePower * pullPower, curlRatio, needleErr, lie, isPerfect, spinAdjust);
  renderHUD();
}

function getScoreBadge(strokes, par) {
  const t = I18N[lang];
  if (strokes === 1) return t.holeInOne;
  const d = strokes - par;
  if (d <= -3) return t.albatross;
  if (d === -2) return t.eagle;
  if (d === -1) return t.birdie;
  if (d === 0) return t.par;
  if (d === 1) return t.bogey;
  return t.doublePlus;
}

function onBallEvent(ev) {
  const hole = getHole();
  const t = I18N[lang];

  if (ev === "water") {
    strokesOnHole += 1;
    showCallout(t.waterHazard, `SHOT ${strokesOnHole}`, 1800);
    setTimeout(() => {
      physics.placeBall(hole, physics.lastSafePos.x, physics.lastSafePos.z);
      syncBallVisual();
      placeSmartTarget(hole);
      camMode = "sling";
      syncSlingConfig();
      updateBallGuide();
      renderHUD();
      drawHoleMiniMap();
    }, 1400);
    return;
  }

  if (ev === "holed") {
    isHoledOut = true;
    audio.playCupSink(strokesOnHole <= hole.par);
    const badge = getScoreBadge(strokesOnHole, hole.par);
    showCallout(badge, `${hole.id} · ${strokesOnHole} STROKES`, 2800);

    const prev = scoreMap[hole.id];
    if (!prev || strokesOnHole < prev.strokes) {
      scoreMap[hole.id] = { strokes: strokesOnHole, par: hole.par };
      saveScoreMap(scoreMap);
    }

    renderer.render(scene, camera);
    try { latestSnapshotDataUrl = renderer.domElement.toDataURL("image/jpeg", 0.86); } catch {}

    document.getElementById("sling-stage").classList.add("is-hidden");
    document.getElementById("holed-bar").classList.remove("is-hidden");
    document.getElementById("hb-badge").textContent = badge;
    document.getElementById("hb-meta").textContent = `HOLE ${hole.id} · ${strokesOnHole} STROKES (PAR ${hole.par})`;
    syncSlingConfig();
    renderHUD();
    return;
  }

  if (ev === "settled") {
    const distM = physics.getDistanceToPinM(hole);
    const surf = sampleTerrain(hole, physics.pos.x, physics.pos.z).surface;

    if (distM <= 0.45) {
      strokesOnHole += 1;
      onBallEvent("holed");
      return;
    }

    const carryTxt = physics.carryM > 4 ? `${physics.getCarryYds()} YDS CARRY · ` : "";
    const remainTxt = distM < 25 ? `${distM.toFixed(1)}m TO PIN` : `${Math.round(distM * YARDS_PER_M)}y TO PIN`;
    if (surf === "green") showCallout(t.onGreen, `${carryTxt}${remainTxt}`, 2100);
    else if (surf === "bunker") showCallout(t.bunkerLie, `${carryTxt}${remainTxt}`, 2100);
    else showCallout(`${physics.getCarryYds()} YDS`, remainTxt, 1900);

    if (strokesOnHole >= hole.par * 2) {
      onBallEvent("holed");
      return;
    }

    placeSmartTarget(hole);
    camMode = "sling";
    syncSlingConfig();
    updateBallGuide();
    renderHUD();
    drawHoleMiniMap();
  }
}

function showCallout(title, sub, ms = 2000) {
  document.getElementById("co-title").textContent = title;
  document.getElementById("co-sub").textContent = sub;
  const el = document.getElementById("shot-callout");
  el.classList.remove("is-hidden");
  clearTimeout(calloutTimer);
  if (ms > 0) calloutTimer = setTimeout(() => el.classList.add("is-hidden"), ms);
}
function hideCallout() {
  clearTimeout(calloutTimer);
  document.getElementById("shot-callout").classList.add("is-hidden");
}

// ============================================================================
// BALL-LOCKED CAMERA CHOREOGRAPHY + IN-WORLD 3D PIN DISTANCE TAG PROJECTION
// ============================================================================
const desiredCamPos = new THREE.Vector3();
const desiredCamLook = new THREE.Vector3();
const smoothLook = new THREE.Vector3();
const flightDir = new THREE.Vector3(0, 0, -1);
const ballNdcVec = new THREE.Vector3();
const pinProjVec = new THREE.Vector3();
let slingLookBiasY = 0;
const pinTagEl = document.getElementById("pin-flag-tag");
const pinYdsEl = document.getElementById("pin-flag-yds");

function updateProjectedPinTag() {
  const hole = getHole();
  const py = sampleTerrain(hole, hole.pin.x, hole.pin.z).y + 4.4;
  pinProjVec.set(hole.pin.x, py, hole.pin.z).project(camera);
  if (pinProjVec.z > 1 || isHoledOut) {
    pinTagEl.classList.add("is-hidden");
    return;
  }
  const sx = (pinProjVec.x * 0.5 + 0.5) * window.innerWidth;
  const sy = (-pinProjVec.y * 0.5 + 0.5) * window.innerHeight;
  if (sx < 30 || sx > window.innerWidth - 30 || sy < 50 || sy > window.innerHeight - 160) {
    pinTagEl.classList.add("is-hidden");
    return;
  }
  pinTagEl.classList.remove("is-hidden");
  pinTagEl.style.left = `${sx.toFixed(1)}px`;
  pinTagEl.style.top = `${sy.toFixed(1)}px`;
  const distM = physics.getDistanceToPinM(hole);
  pinYdsEl.textContent = distM < 25 ? `${distM.toFixed(1)}m` : `${Math.round(distM * YARDS_PER_M)}y`;
}

function computeCameraTargets(dt = 0.016) {
  const hole = getHole();
  const yaw = getAimYaw();
  const dirX = Math.sin(yaw), dirZ = -Math.cos(yaw);
  const surf = sampleTerrain(hole, physics.pos.x, physics.pos.z).surface;
  const distToPin = physics.getDistanceToPinM(hole);
  const ballGroundY = activeWorld
    ? activeWorld.getExactMeshY(physics.pos.x, physics.pos.z)
    : sampleTerrain(hole, physics.pos.x, physics.pos.z).y;
  const ballY = Math.max(physics.pos.y, ballGroundY + BALL_RADIUS);

  if (camMode === "flight") {
    // Gently steer flight heading only when moving cleanly forward (NEVER whips on hills/bunkers!)
    const vx = physics.vel.x, vz = physics.vel.z;
    const hSpd = Math.hypot(vx, vz);
    if (hSpd > 3.5) {
      const blend = 1 - Math.exp(-2.2 * dt);
      flightDir.x += (vx / hSpd - flightDir.x) * blend;
      flightDir.z += (vz / hSpd - flightDir.z) * blend;
      const fl = Math.hypot(flightDir.x, flightDir.z) || 1;
      flightDir.x /= fl;
      flightDir.z /= fl;
    }

    const alt = Math.max(0, ballY - ballGroundY);
    const nearGreen = (distToPin < 30 && physics.hasLanded) || (distToPin < 16);
    // Keep camera closer and tightly locked behind the flying ball so ball is crisp & prominent in portrait view!
    const back = nearGreen ? Math.max(6.8, Math.min(12.2, distToPin * 0.38 + 4.6)) : 9.2 + alt * 0.40;
    const up = nearGreen ? Math.max(3.4, alt * 0.42 + 4.0) : 3.3 + alt * 0.34;
    const cx = physics.pos.x - flightDir.x * back;
    const cz = physics.pos.z - flightDir.z * back;
    const camGround = sampleTerrain(hole, cx, cz).y;
    desiredCamPos.set(cx, Math.max(ballY + up, camGround + 2.4), cz);

    // Lock gaze TIGHTLY onto the golf ball itself (+ tiny forward lead) so ball NEVER escapes focus!
    desiredCamLook.set(
      physics.pos.x + flightDir.x * (nearGreen ? 0.5 : 1.1),
      ballY + 0.22,
      physics.pos.z + flightDir.z * (nearGreen ? 0.5 : 1.1)
    );
    return;
  }

  if (camMode === "aim") {
    const isPutt = surf === "green";
    const back = isPutt ? 12 : 42;
    const up = isPutt ? 14 : 44;
    const cx = targetPos.x - dirX * back;
    const cz = targetPos.z - dirZ * back;
    const ty = sampleTerrain(hole, targetPos.x, targetPos.z).y;
    desiredCamPos.set(cx, Math.max(ty + up, sampleTerrain(hole, cx, cz).y + 14), cz);
    desiredCamLook.set(targetPos.x, ty, targetPos.z);
    return;
  }

  // Hero Behind-the-Ball Camera: mathematically framed so 3D ball ALWAYS stays clearly visible ABOVE the sling!
  const isPutting = surf === "green" || distToPin < 22;
  const back = isPutting ? Math.min(7.8, Math.max(4.8, distToPin * 0.44)) : 10.2;
  const up = isPutting ? 2.35 : 2.85;
  const cx = physics.pos.x - dirX * back;
  const cz = physics.pos.z - dirZ * back;
  const camGround = sampleTerrain(hole, cx, cz).y;
  desiredCamPos.set(cx, Math.max(ballY + up, camGround + 1.8), cz);

  const lookDist = isPutting ? Math.min(distToPin + 1.5, 16) : 56;
  const lx = physics.pos.x + dirX * lookDist;
  const lz = physics.pos.z + dirZ * lookDist;
  const rawLookY = isPutting
    ? sampleTerrain(hole, hole.pin.x, hole.pin.z).y - 0.15
    : THREE.MathUtils.lerp(ballY, sampleTerrain(hole, targetPos.x, targetPos.z).y, 0.45) - 1.1;
  // Clamp vertical look pitch relative to ballY + persistent NDC framing bias so steep hills NEVER hide ball behind sling!
  const clampedLookY = THREE.MathUtils.clamp(rawLookY, ballY - 6.0, ballY + 0.6) + slingLookBiasY;
  desiredCamLook.set(lx, clampedLookY, lz);
}

function snapCamera(immediate = false) {
  slingLookBiasY = 0;
  computeCameraTargets(0.016);
  if (immediate) {
    camera.position.copy(desiredCamPos);
    smoothLook.copy(desiredCamLook);
    camera.lookAt(smoothLook);
  }
}

// ============================================================================
// ON-CANVAS BULLSEYE AIM DRAGGING
// ============================================================================
let draggingTarget = false;
let lastPtrX = 0, lastPtrY = 0;

renderer.domElement.addEventListener("pointerdown", (e) => {
  if (physics.state !== "idle" || isHoledOut) return;
  draggingTarget = true;
  lastPtrX = e.clientX;
  lastPtrY = e.clientY;
  renderer.domElement.setPointerCapture?.(e.pointerId);
});

renderer.domElement.addEventListener("pointermove", (e) => {
  if (!draggingTarget || physics.state !== "idle" || isHoledOut) return;
  const dx = e.clientX - lastPtrX;
  const dy = e.clientY - lastPtrY;
  lastPtrX = e.clientX;
  lastPtrY = e.clientY;

  const hole = getHole();
  const yaw = getAimYaw();
  const fwdX = Math.sin(yaw), fwdZ = -Math.cos(yaw);
  const rightX = Math.cos(yaw), rightZ = Math.sin(yaw);

  const sens = camMode === "aim" ? 0.34 : 0.22;
  targetPos.x += (rightX * dx - fwdX * dy) * sens;
  targetPos.z += (rightZ * dx - fwdZ * dy) * sens;

  const rx = targetPos.x - physics.pos.x;
  const rz = targetPos.z - physics.pos.z;
  const distM = Math.hypot(rx, rz);
  const surf = sampleTerrain(hole, physics.pos.x, physics.pos.z).surface;
  const maxM = surf === "green" ? 32 : 258;
  const minM = surf === "green" ? 1.5 : 14;
  if (distM > maxM) {
    targetPos.x = physics.pos.x + (rx / distM) * maxM;
    targetPos.z = physics.pos.z + (rz / distM) * maxM;
  } else if (distM < minM && distM > 0.01) {
    targetPos.x = physics.pos.x + (rx / distM) * minM;
    targetPos.z = physics.pos.z + (rz / distM) * minM;
  }

  targetPos.y = sampleTerrain(hole, targetPos.x, targetPos.z).y;
  const newClub = pickSmartClubForDistance(Math.hypot(targetPos.x - physics.pos.x, targetPos.z - physics.pos.z) * YARDS_PER_M, surf);
  if (newClub !== selectedClubId) {
    selectedClubId = newClub;
    syncSlingConfig();
  }
  updateBallGuide();
  renderHUD();
  drawHoleMiniMap();
});

const stopDragTarget = () => { draggingTarget = false; };
renderer.domElement.addEventListener("pointerup", stopDragTarget);
renderer.domElement.addEventListener("pointercancel", stopDragTarget);

// ============================================================================
// MINI-MAP & 27-HOLE SATELLITE ESTATE PLAN RENDERERS
// ============================================================================
function drawHoleMiniMap() {
  const canvas = document.getElementById("hole-minimap");
  const ctx = canvas.getContext("2d");
  const W = canvas.width, H = canvas.height;
  const hole = getHole();

  // Frameless organic anime paper-cutout minimap (ZERO dark box!)
  ctx.clearRect(0, 0, W, H);

  const xs = hole.waypoints.map((w) => w.x);
  const zs = hole.waypoints.map((w) => w.z);
  const minX = Math.min(...xs) - 55, maxX = Math.max(...xs) + 55;
  const minZ = Math.min(...zs) - 34, maxZ = Math.max(...zs) + 34;
  const scale = Math.min((W - 22) / (maxX - minX), (H - 30) / (maxZ - minZ));
  const midX = (minX + maxX) * 0.5, midZ = (minZ + maxZ) * 0.5;
  const toPt = (x, z) => [W * 0.5 + (x - midX) * scale, H * 0.44 + (z - midZ) * scale];

  const fwW = Math.max(12, (hole.fwWidth || 28) * scale);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Crisp ivory + anime ink sticker silhouette halo around lakes & fairway!
  for (const lk of hole.lakes) {
    const [lx, ly] = toPt(lk.x, lk.z);
    ctx.fillStyle = "#fffcf0";
    ctx.beginPath();
    ctx.ellipse(lx, ly, lk.rx * scale + 3.5, lk.rz * scale + 3.5, lk.rot || 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2ca4e8";
    ctx.beginPath();
    ctx.ellipse(lx, ly, lk.rx * scale, lk.rz * scale, lk.rot || 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fairway ivory sticker outline
  ctx.strokeStyle = "#fffcf0";
  ctx.lineWidth = fwW + 7;
  ctx.beginPath();
  hole.waypoints.forEach((wp, i) => {
    const [px, py] = toPt(wp.x, wp.z);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();

  // Vibrant emerald fairway core
  ctx.strokeStyle = "#2db866";
  ctx.lineWidth = fwW;
  ctx.stroke();

  ctx.fillStyle = "#f7ecc8";
  for (const b of hole.bunkers) {
    const [bx, by] = toPt(b.x, b.z);
    ctx.beginPath();
    ctx.ellipse(bx, by, Math.max(3, b.rx * scale), Math.max(2.4, b.rz * scale), b.rot || 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const [gx, gy] = toPt(hole.greenCenter.x, hole.greenCenter.z);
  ctx.fillStyle = "#fffcf0";
  ctx.beginPath();
  ctx.ellipse(gx, gy, Math.max(6, hole.greenRadiusX * scale) + 2.5, Math.max(5.5, hole.greenRadiusZ * scale) + 2.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#7cf294";
  ctx.beginPath();
  ctx.ellipse(gx, gy, Math.max(6, hole.greenRadiusX * scale), Math.max(5.5, hole.greenRadiusZ * scale), 0, 0, Math.PI * 2);
  ctx.fill();

  const [bx, by] = toPt(physics.pos.x, physics.pos.z);
  const [tx, ty] = toPt(targetPos.x, targetPos.z);
  ctx.strokeStyle = "#fff6a8";
  ctx.lineWidth = 2.4;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.lineTo(tx, ty);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.strokeStyle = "#ffd44d";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(tx, ty, 5.5, 0, Math.PI * 2);
  ctx.stroke();

  const [px, py] = toPt(hole.pin.x, hole.pin.z);
  ctx.fillStyle = "#f24452";
  ctx.beginPath();
  ctx.arc(px, py, 4.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#16243e";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(bx, by, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

// ============================================================================
// HUD & CANDY CRUSH WINDING 27-HOLE SAGA MAP RENDERER (3 SCENIC WORLDS, ZERO GRID!)
// ============================================================================
function renderHUD() {
  const t = I18N[lang];
  const hole = getHole();
  const club = getClub();
  const surf = sampleTerrain(hole, physics.pos.x, physics.pos.z).surface;
  const playedCount = Object.keys(scoreMap).length;

  document.getElementById("hud-hole-code").textContent = hole.id;
  document.getElementById("hud-hole-meta").textContent = `PAR ${hole.par} · ${hole.blue}y`;
  document.getElementById("hud-course-name").textContent =
    hole.course === "C" ? "MOUNTAIN · NICKLAUS" : hole.course === "A" ? "LAKE COURSE" : "VALLEY COURSE";

  document.getElementById("hud-total-score").textContent = `${playedCount}/27`;
  document.getElementById("btn-lang").textContent = lang === "th" ? "EN" : "TH";
  const bookLbl = document.getElementById("lbl-book-short");
  if (bookLbl) bookLbl.textContent = lang === "th" ? "จอง" : "BOOK";

  document.getElementById("hud-wind").textContent = windMph.toFixed(1);
  document.getElementById("wind-arrow").style.transform = `rotate(${windAngleDeg}deg)`;
  document.getElementById("hud-stroke").textContent = String(strokesOnHole + (isHoledOut ? 0 : 1));
  document.getElementById("hud-lie").textContent = surf === "semilow" ? "ROUGH" : surf.toUpperCase();

  const clubImgEl = document.getElementById("hud-club-img");
  if (clubImgEl) {
    const nextUrl = getClubIconUrl(club);
    if (clubImgEl.getAttribute("src") !== nextUrl) clubImgEl.setAttribute("src", nextUrl);
    clubImgEl.alt = club.name;
  }
  document.getElementById("hud-club-short").textContent = club.name;
  document.getElementById("hud-club-yds").textContent = `${club.carryYds} YD`;

  document.getElementById("mm-caption").textContent = camMode === "aim" ? "SLING" : "AIM";
  document.getElementById("lbl-aim-orb").textContent = camMode === "aim" ? "SLING" : "AIM";
  document.getElementById("btn-next-hole").textContent = t.btnNextHole;

  const drawer = document.getElementById("club-drawer");
  drawer.innerHTML = CLUBS.map((c) => `
    <button class="gc-cd-btn ${c.id === selectedClubId ? "active" : ""}" data-cid="${c.id}" type="button">
      <span class="gc-cd-left">
        <img class="gc-cd-thumb" src="${getClubIconUrl(c)}" alt="" width="28" height="28" />
        <span>${c.name}</span>
      </span>
      <span>${c.carryYds}y</span>
    </button>
  `).join("");
  drawer.querySelectorAll(".gc-cd-btn").forEach((b) => {
    b.addEventListener("click", () => {
      selectedClubId = b.dataset.cid;
      drawer.classList.add("is-hidden");
      syncSlingConfig();
      updateBallGuide();
      renderHUD();
    });
  });

  document.getElementById("book-modal-title").textContent = t.bookTitle;
  document.getElementById("book-rate-ref").textContent = lang === "th" ? CLUB_INFO.rateRefTh : CLUB_INFO.rateRefEn;
  document.getElementById("book-rate-disclaimer").textContent = lang === "th" ? CLUB_INFO.rateDisclaimerTh : CLUB_INFO.rateDisclaimerEn;
  document.getElementById("btn-call-club").textContent = t.callClub;
  document.getElementById("btn-open-maps").textContent = t.openMaps;

  if (urlInfo.challenger) {
    const ch = urlInfo.challenger;
    document.getElementById("challenge-banner").classList.remove("is-hidden");
    document.getElementById("challenge-banner-text").textContent = t.challengerBanner(ch.name, ch.holeId, formatToPar(ch.score));
  }
}

const SAGA_NODES_XY = [
  // Generous 162px vertical spacing along a winding Candy-Crush S-curve so bouncing pins & tags NEVER collide!
  { x: 50, y: 1466 }, // Hole 1
  { x: 26, y: 1304 }, // Hole 2
  { x: 64, y: 1142 }, // Hole 3
  { x: 75, y: 980  }, // Hole 4
  { x: 32, y: 818  }, // Hole 5
  { x: 25, y: 656  }, // Hole 6
  { x: 66, y: 494  }, // Hole 7
  { x: 72, y: 332  }, // Hole 8
  { x: 46, y: 170  }, // Hole 9
];

function buildSagaScenerySvg(courseCode) {
  // Smooth cubic Bezier winding road passing cleanly through all 9 SAGA_NODES_XY points (viewBox 0 0 400 1660)
  const pts = SAGA_NODES_XY.map((p) => [p.x * 4, p.y]);
  let pathD = `M 200 1565 L ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const cy = (y0 + y1) * 0.5;
    pathD += ` C ${x0} ${cy}, ${x1} ${cy}, ${x1} ${y1}`;
  }

  const themes = {
    C: {
      bgTop: "#49b86c", bgMid: "#62cf72", bgBot: "#3aa65c",
      roadBorder: "#6b471e", roadFill: "#f7e5b4", roadCenter: "#fff8df",
      extraScenery: `
        <!-- Dramatic Jack Nicklaus Mountain Ridges & Terraced Emerald Hills -->
        <path d="M 0 0 L 400 0 L 400 270 Q 290 195, 195 265 Q 95 335, 0 230 Z" fill="#2c824c" opacity="0.72"/>
        <ellipse cx="42" cy="480" rx="115" ry="105" fill="#359c56" opacity="0.65"/>
        <ellipse cx="365" cy="760" rx="120" ry="126" fill="#2e8e4f" opacity="0.62"/>
        <ellipse cx="36" cy="1110" rx="112" ry="110" fill="#329452" opacity="0.62"/>
        <ellipse cx="355" cy="1365" rx="108" ry="98" fill="#2d8c4d" opacity="0.58"/>
        <!-- Sparkling Mountain Tarn Pond near Hole C7 -->
        <ellipse cx="104" cy="492" rx="66" ry="42" fill="#f7ecc8"/>
        <ellipse cx="104" cy="492" rx="59" ry="36" fill="#2ca8eb" stroke="#164e82" stroke-width="3"/>
        <path d="M 76 484 L 116 484 M 96 500 L 130 500" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity="0.65"/>
      `,
    },
    A: {
      bgTop: "#3fb8a8", bgMid: "#5ad488", bgBot: "#42ba70",
      roadBorder: "#6b471e", roadFill: "#f8e8be", roadCenter: "#fffbe6",
      extraScenery: `
        <!-- Sparkling Kaeng Krachan East Reservoir Lagoons & Sandy Beaches -->
        <ellipse cx="330" cy="245" rx="112" ry="82" fill="#f7ecc8"/>
        <ellipse cx="330" cy="245" rx="103" ry="74" fill="#26a8f0" stroke="#164e82" stroke-width="3.5"/>
        <path d="M 276 232 L 348 232 M 308 258 L 368 258" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" opacity="0.65"/>
        <ellipse cx="70" cy="700" rx="106" ry="82" fill="#f7ecc8"/>
        <ellipse cx="70" cy="700" rx="97" ry="74" fill="#26a8f0" stroke="#164e82" stroke-width="3.5"/>
        <path d="M 28 690 L 96 690 M 54 714 L 110 714" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" opacity="0.65"/>
        <ellipse cx="335" cy="1105" rx="108" ry="78" fill="#f7ecc8"/>
        <ellipse cx="335" cy="1105" rx="99" ry="70" fill="#26a8f0" stroke="#164e82" stroke-width="3.5"/>
        <path d="M 288 1094 L 352 1094 M 310 1118 L 366 1118" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" opacity="0.65"/>
      `,
    },
    B: {
      bgTop: "#44b362", bgMid: "#6bd46e", bgBot: "#3aa156",
      roadBorder: "#6b471e", roadFill: "#f6e4b2", roadCenter: "#fff7dc",
      extraScenery: `
        <!-- Lush Valley B Rainforest Bowl & Winding Stream -->
        <path d="M 380 370 Q 210 520, 120 690 Q 40 860, 340 1040 Q 420 1130, 360 1330" fill="none" stroke="#f7ecc8" stroke-width="40" stroke-linecap="round"/>
        <path d="M 380 370 Q 210 520, 120 690 Q 40 860, 340 1040 Q 420 1130, 360 1330" fill="none" stroke="#2aa8e8" stroke-width="28" stroke-linecap="round"/>
        <path d="M 380 370 Q 210 520, 120 690 Q 40 860, 340 1040 Q 420 1130, 360 1330" fill="none" stroke="#a6f0ff" stroke-width="5" stroke-dasharray="14 26" stroke-linecap="round" opacity="0.72"/>
      `,
    },
  };
  const th = themes[courseCode] || themes.C;

  // Stylized 2.5D anime tree clusters placed cleanly off the winding path
  const treeCoords = [
    [42,175,18],[346,155,20],[364,365,17],[46,375,19],[356,555,21],[42,580,17],
    [352,865,19],[48,930,20],[354,1205,18],[48,1255,20],[342,1430,21],[58,1475,18],
    [220,400,15],[188,750,16],[225,1070,15],[155,1375,16]
  ];
  const treesSvg = treeCoords.map(([tx, ty, r]) => `
    <g>
      <ellipse cx="${tx + 4}" cy="${ty + r * 0.72}" rx="${r * 0.9}" ry="${r * 0.45}" fill="#123d24" opacity="0.28"/>
      <circle cx="${tx}" cy="${ty}" r="${r}" fill="#1b8245" stroke="#134529" stroke-width="3"/>
      <circle cx="${tx - r * 0.28}" cy="${ty - r * 0.28}" r="${r * 0.56}" fill="#68e07c"/>
    </g>
  `).join("");

  return `
    <svg class="gc-saga-bg" viewBox="0 0 400 1660" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="sgBg" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="${th.bgTop}"/>
          <stop offset="52%" stop-color="${th.bgMid}"/>
          <stop offset="100%" stop-color="${th.bgBot}"/>
        </linearGradient>
      </defs>
      <rect width="400" height="1660" fill="url(#sgBg)"/>
      <!-- Soft mowed diagonal golf stripes -->
      <g opacity="0.09" stroke="#ffffff" stroke-width="28">
        <line x1="-60" y1="150" x2="460" y2="50"/>
        <line x1="-60" y1="340" x2="460" y2="240"/>
        <line x1="-60" y1="530" x2="460" y2="430"/>
        <line x1="-60" y1="720" x2="460" y2="620"/>
        <line x1="-60" y1="910" x2="460" y2="810"/>
        <line x1="-60" y1="1100" x2="460" y2="1000"/>
        <line x1="-60" y1="1290" x2="460" y2="1190"/>
        <line x1="-60" y1="1480" x2="460" y2="1380"/>
      </g>
      ${th.extraScenery}
      <!-- Winding Candy-Crush Fairway Cobblestone Trail! -->
      <path d="${pathD}" fill="none" stroke="rgba(16, 42, 28, 0.25)" stroke-width="42" stroke-linecap="round" transform="translate(0, 6)"/>
      <path d="${pathD}" fill="none" stroke="${th.roadBorder}" stroke-width="38" stroke-linecap="round"/>
      <path d="${pathD}" fill="none" stroke="${th.roadFill}" stroke-width="30" stroke-linecap="round"/>
      <path d="${pathD}" fill="none" stroke="${th.roadCenter}" stroke-width="6" stroke-dasharray="14 14" stroke-linecap="round" opacity="0.9"/>
      ${treesSvg}
    </svg>
  `;
}

function getCourseBannerIconSvg(code) {
  if (code === "C") {
    return `<svg class="gc-banner-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 19L9 6l4.5 7 3-4.5L22 19H2z" fill="#1ea362" stroke="#16243e" stroke-width="2" stroke-linejoin="round"/><path d="M9 6l2.4 3.8-2.2 1.2-2.2-1.2L9 6z" fill="#ffffff"/></svg>`;
  }
  if (code === "A") {
    return `<svg class="gc-banner-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3C8.5 8.2 6 11.4 6 14.8a6 6 0 0 0 12 0C18 11.4 15.5 8.2 12 3z" fill="#2ca8eb" stroke="#16243e" stroke-width="2" stroke-linejoin="round"/><path d="M9.6 14.6a2.4 2.4 0 0 0 2.4 2.4" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round"/></svg>`;
  }
  return `<svg class="gc-banner-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20C5 11 11 5 20 4c-1 9-7 15-16 16z" fill="#2bc468" stroke="#16243e" stroke-width="2" stroke-linejoin="round"/><path d="M5 19l10-10" stroke="#16243e" stroke-width="1.8" stroke-linecap="round"/></svg>`;
}

function render27HoleModal() {
  document.getElementById("map-modal-title").textContent =
    lang === "th" ? "เส้นทางด่าน 27 หลุม" : "27-Hole Saga Tour";

  const tabLabels = {
    C: lang === "th" ? "ภูเขา C" : "Mountain C",
    A: lang === "th" ? "ทะเลสาบ A" : "Lake A",
    B: lang === "th" ? "หุบเขา B" : "Valley B",
  };
  document.querySelectorAll(".gc-ctab").forEach((tab) => {
    const code = tab.dataset.course;
    tab.classList.toggle("active", code === activeCourseTab);
    const done = getCourseHoles(code).filter((h) => scoreMap[h.id]).length;
    tab.innerHTML = `<span>${tabLabels[code]} ${done}/9</span><img class="gc-tab-star" src="/assets/icons/saga_star_on.webp" alt="" width="15" height="15" />`;
  });

  const curId = getHole().id;
  const holes = getCourseHoles(activeCourseTab);
  const world = document.getElementById("saga-world");

  const courseBannerTxt =
    activeCourseTab === "C"
      ? (lang === "th" ? "คอร์สภูเขา · Jack Nicklaus" : "Mountain C · Jack Nicklaus")
      : activeCourseTab === "A"
        ? (lang === "th" ? "คอร์สทะเลสาบ · East Reservoir" : "Lake A · East Reservoir")
        : (lang === "th" ? "คอร์สหุบเขา · Rainforest Bowl" : "Valley B · Rainforest Bowl");

  const nodesHtml = holes.map((h, i) => {
    const pos = SAGA_NODES_XY[i] || { x: 50, y: 1466 - i * 162 };
    const sc = scoreMap[h.id];
    const diff = sc ? sc.strokes - h.par : null;
    const isCur = h.id === curId;
    const stars = !sc ? 0 : diff <= -1 ? 3 : diff === 0 ? 2 : 1;
    const cls = [
      "gc-stage-node",
      isCur ? "is-active" : "",
      sc && diff <= 0 ? "is-done" : "",
      sc && diff > 0 ? "is-over" : "",
    ].filter(Boolean).join(" ");

    const starsHtml = [1, 2, 3].map((n) => {
      const m = n === 2 ? " mid" : "";
      const src = n <= stars ? "/assets/icons/saga_star_on.webp" : "/assets/icons/saga_star_off.webp";
      return `<img class="gc-sn-star-img${m}" src="${src}" alt="" width="24" height="24" decoding="async" />`;
    }).join("");

    const miniScore = sc ? `<span class="gc-sn-score-mini">${formatToPar(diff)}</span>` : "";
    const crown = h.signature
      ? `<img class="gc-sn-crown-img" src="/assets/icons/saga_crown.webp" alt="" width="34" height="34" decoding="async" />`
      : "";
    const playPin = isCur ? `<span class="gc-sn-play-pin">${lang === "th" ? "ด่านนี้!" : "PLAY!"}</span>` : "";

    return `
      <button class="${cls}" data-hid="${h.id}" type="button" style="left:${pos.x}%;top:${pos.y}px">
        ${playPin}
        <div class="gc-sn-stars">${starsHtml}</div>
        <div class="gc-sn-orb">
          ${crown}
          <span class="gc-sn-code">${h.id}</span>
          ${miniScore}
        </div>
        <span class="gc-sn-tag">PAR ${h.par} · ${h.blue}y</span>
      </button>
    `;
  }).join("");

  world.innerHTML = `
    ${buildSagaScenerySvg(activeCourseTab)}
    <div class="gc-saga-banner" style="top:18px">${getCourseBannerIconSvg(activeCourseTab)}<span>${courseBannerTxt}</span></div>
    ${nodesHtml}
    <img class="gc-saga-clubhouse" src="/assets/icons/saga_clubhouse.webp" alt="Kaeng Krachan Clubhouse" width="168" height="116" decoding="async" />
  `;

  world.querySelectorAll(".gc-stage-node").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = HOLES_27.findIndex((h) => h.id === btn.dataset.hid);
      document.getElementById("map-modal").classList.add("is-hidden");
      if (idx >= 0) loadHole(idx);
    });
  });

  // Smoothly scroll the winding Candy-Crush road right to the active hole (or Hole 1 at bottom!)
  const vp = document.getElementById("saga-viewport");
  requestAnimationFrame(() => {
    const activeEl = world.querySelector(".gc-stage-node.is-active") || world.querySelector(".gc-stage-node");
    if (activeEl && vp) {
      const targetTop = Math.max(0, activeEl.offsetTop - vp.clientHeight * 0.55);
      vp.scrollTo({ top: targetTop, behavior: "instant" });
    }
  });
}

let lastCardCanvas = null;
async function openShareModal() {
  const t = I18N[lang];
  const hole = getHole();
  const nameInput = document.getElementById("input-player-name");
  if (!nameInput.value) nameInput.value = lang === "th" ? "โปรแก่งกระจาน" : "KKCC Golfer";

  document.getElementById("share-modal-title").textContent = t.shareTitle;
  document.getElementById("share-modal-sub").textContent = t.shareSub;
  document.getElementById("voucher-badge").textContent = t.voucherBadge;
  document.getElementById("voucher-note").textContent = t.voucherNote;
  document.getElementById("btn-copy-emoji").textContent = t.copyEmoji;
  document.getElementById("btn-download-card").textContent = t.downloadPng;
  document.getElementById("btn-copy-link").textContent = t.copyLink;

  if (!latestSnapshotDataUrl) {
    renderer.render(scene, camera);
    try { latestSnapshotDataUrl = renderer.domElement.toDataURL("image/jpeg", 0.86); } catch {}
  }

  const played = HOLES_27.filter((h) => scoreMap[h.id]);
  const totalDiff = played.reduce((a, h) => a + (scoreMap[h.id].strokes - h.par), 0);

  const rebuild = async () => {
    const pName = nameInput.value.trim() || "KKCC Golfer";
    const code = generateCampaignCode(totalDiff, pName);
    document.getElementById("voucher-code").textContent = code;
    document.getElementById("emoji-preview").textContent = buildEmojiScorecard(pName, scoreMap, hole.id, lang);
    lastCardCanvas = await renderSocialScorecardCanvas({
      playerName: pName,
      scoreMap,
      activeHole: hole,
      lang,
      snapshotDataUrl: latestSnapshotDataUrl,
      campaignCode: code,
    });
    const prev = document.getElementById("share-preview-canvas");
    const pctx = prev.getContext("2d");
    pctx.clearRect(0, 0, prev.width, prev.height);
    pctx.drawImage(lastCardCanvas, 0, 0, prev.width, prev.height);
  };

  nameInput.oninput = rebuild;
  document.getElementById("btn-copy-emoji").onclick = async () => {
    const txt = buildEmojiScorecard(nameInput.value.trim() || "Golfer", scoreMap, hole.id, lang);
    try { await navigator.clipboard.writeText(txt); } catch { window.prompt("Copy Emoji Scorecard:", txt); }
    document.getElementById("btn-copy-emoji").textContent = t.copiedEmoji;
    setTimeout(() => { document.getElementById("btn-copy-emoji").textContent = t.copyEmoji; }, 2000);
  };
  document.getElementById("btn-copy-link").onclick = async () => {
    const url = buildChallengeUrl(nameInput.value.trim() || "Golfer", hole.id, totalDiff);
    try { await navigator.clipboard.writeText(url); } catch { window.prompt("Copy Challenge URL:", url); }
    document.getElementById("btn-copy-link").textContent = t.copiedLink;
    setTimeout(() => { document.getElementById("btn-copy-link").textContent = t.copyLink; }, 2000);
  };
  document.getElementById("btn-download-card").onclick = () => {
    if (!lastCardCanvas) return;
    const a = document.createElement("a");
    a.download = `kaeng-krachan-27h-${hole.id}.png`;
    a.href = lastCardCanvas.toDataURL("image/png");
    a.click();
  };

  await rebuild();
  document.getElementById("share-modal").classList.remove("is-hidden");
}

// ============================================================================
// UI EVENT LISTENERS
// ============================================================================
document.getElementById("btn-open-map").addEventListener("click", () => {
  render27HoleModal();
  document.getElementById("map-modal").classList.remove("is-hidden");
});
document.getElementById("btn-close-map").addEventListener("click", () => {
  document.getElementById("map-modal").classList.add("is-hidden");
});
document.querySelectorAll(".gc-ctab").forEach((tab) => {
  tab.addEventListener("click", () => {
    activeCourseTab = tab.dataset.course;
    render27HoleModal();
  });
});

const toggleAimCam = () => {
  if (physics.state !== "idle" || isHoledOut) return;
  camMode = camMode === "aim" ? "sling" : "aim";
  syncSlingConfig();
  renderHUD();
};
document.getElementById("btn-minimap").addEventListener("click", toggleAimCam);
document.getElementById("btn-cam-toggle").addEventListener("click", toggleAimCam);
document.getElementById("btn-take-shot").addEventListener("click", () => {
  if (physics.state !== "idle" || isHoledOut) return;
  camMode = "sling";
  syncSlingConfig();
  renderHUD();
});
document.getElementById("btn-spin-toggle").addEventListener("click", () => {
  document.getElementById("spin-popover").classList.toggle("is-hidden");
});
document.getElementById("btn-retry").addEventListener("click", () => loadHole(currentHoleIdx));
document.getElementById("btn-next-hole").addEventListener("click", () => loadHole(currentHoleIdx + 1));
document.getElementById("btn-holed-share").addEventListener("click", openShareModal);
document.getElementById("btn-open-share").addEventListener("click", openShareModal);
document.getElementById("btn-close-share").addEventListener("click", () => {
  document.getElementById("share-modal").classList.add("is-hidden");
});
document.getElementById("btn-club-toggle").addEventListener("click", () => {
  document.getElementById("club-drawer").classList.toggle("is-hidden");
});
document.getElementById("btn-open-book").addEventListener("click", () => {
  document.getElementById("book-modal").classList.remove("is-hidden");
});
document.getElementById("btn-close-book").addEventListener("click", () => {
  document.getElementById("book-modal").classList.add("is-hidden");
});
document.getElementById("btn-lang").addEventListener("click", () => {
  lang = lang === "th" ? "en" : "th";
  document.documentElement.lang = lang;
  renderHUD();
});
document.getElementById("btn-accept-challenge").addEventListener("click", () => {
  document.getElementById("challenge-banner").classList.add("is-hidden");
});

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    document.getElementById("map-modal").classList.add("is-hidden");
    document.getElementById("share-modal").classList.add("is-hidden");
    document.getElementById("book-modal").classList.add("is-hidden");
    document.getElementById("club-drawer").classList.add("is-hidden");
    document.getElementById("spin-popover").classList.add("is-hidden");
  }
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.fov = window.innerWidth < 768 ? 55 : 46;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  sling.resize();
});

// ============================================================================
// MAIN 60FPS GAME LOOP
// ============================================================================
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;
  const hole = getHole();

  if (activeWorld) {
    activeWorld.update(elapsed, THREE.MathUtils.degToRad(windAngleDeg), windMph);
  }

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

  if (camMode === "flight") {
    const ev = physics.step(hole, dt, getWindVecMps(), (kind, pos) => spawnBurst(kind, pos));
    syncBallVisual();
    if (physics.trailPoints.length >= 2) {
      tracerGeo.setFromPoints(physics.trailPoints);
      updateFlightComet(physics.trailPoints);
    }
    if (ev) onBallEvent(ev);
  } else {
    syncBallVisual();
  }

  computeCameraTargets(dt);
  const posK = camMode === "flight" ? 1 - Math.exp(-9.5 * dt) : 1 - Math.exp(-7.5 * dt);
  const lookK = camMode === "flight" ? 1 - Math.exp(-18.0 * dt) : 1 - Math.exp(-10.0 * dt);
  camera.position.lerp(desiredCamPos, posK);
  smoothLook.lerp(desiredCamLook, lookK);
  camera.lookAt(smoothLook);

  // Hard Screen-Space Ball Focus Guard:
  // 1) In flight: mathematically guarantees the golf ball NEVER escapes central camera focus on fast drives/bounces!
  // 2) In sling: smoothly adjusts persistent slingLookBiasY so 3D ball ALWAYS stays clearly framed above the sling!
  if (ballMesh.visible) {
    ballNdcVec.copy(ballMesh.position).project(camera);
    if (camMode === "flight") {
      if (ballNdcVec.z > 1 || Math.abs(ballNdcVec.x) > 0.48 || ballNdcVec.y < -0.42 || ballNdcVec.y > 0.48) {
        smoothLook.lerp(ballMesh.position, 0.72);
        camera.lookAt(smoothLook);
      }
    } else if (camMode === "sling") {
      if (ballNdcVec.y < -0.38 || ballNdcVec.y > -0.14) {
        const err = ballNdcVec.y < -0.38 ? (ballNdcVec.y + 0.30) : (ballNdcVec.y + 0.18);
        slingLookBiasY = THREE.MathUtils.clamp(slingLookBiasY + err * 24.0 * dt, -14.0, 8.0);
      }
    }
  }

  renderer.render(scene, camera);
  updateProjectedPinTag();
  sling.render(dt);
}

loadHole(currentHoleIdx);
animate();
requestAnimationFrame(() => {
  setTimeout(() => document.getElementById("loading-screen").classList.add("hidden"), 220);
});
