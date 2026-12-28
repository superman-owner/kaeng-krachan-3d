import * as THREE from "three";
import {
  CLUB_INFO,
  CLUBS,
  HOLES_27,
  I18N,
  getCourseHoles,
} from "./data/holes27.js";
import { buildCourseWorld, sampleTerrain, sampleNormal } from "./engine/terrain.js";
import { BALL_RADIUS, GolfAudio, GolfPhysicsEngine, simulateBallGuide } from "./engine/physics.js";
import { GolfClashSling } from "./engine/sling.js";
import {
  buildChallengeUrl,
  buildEmojiScorecard,
  formatToPar,
  generateCampaignCode,
  parseChallengeFromUrl,
  renderSocialScorecardCanvas,
} from "./engine/sharecard.js";

const YARDS_PER_M = 1.0936133;
const M_PER_YARD = 0.9144;
const STORAGE_KEY = "kkcc_27h_scores_v2";
const APPLE_SANS = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "SF Pro TH", "Sukhumvit Set", "Thonburi", "Inter", "Anuphan", sans-serif';
const APPLE_NUM  = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Rounded", "SF Pro Text", "Inter", "Anuphan", sans-serif';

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

// Golden PGA Shot Tracer Ribbon
const tracerGeo = new THREE.BufferGeometry();
const tracerMat = new THREE.LineBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.96 });
const tracerLine = new THREE.Line(tracerGeo, tracerMat);
scene.add(tracerLine);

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
  camMode = "flight";
  teePeg.visible = false;
  document.getElementById("spin-popover").classList.add("is-hidden");
  document.getElementById("club-drawer").classList.add("is-hidden");
  syncSlingConfig();
  guideLine.visible = false;
  if (activeWorld) activeWorld.bullseye.visible = false;
  tracerGeo.setFromPoints([]);

  const t = I18N[lang];
  const tagTxt =
    tag === "perfect" ? t.perfectShot : tag === "greatLeft" ? t.greatLeft : tag === "greatRight" ? t.greatRight : t.goodShot;
  const curlTxt = Math.abs(curlRatio) > 0.18 ? (curlRatio < 0 ? " · FADE" : " · DRAW") : "";
  showCallout(tagTxt, `${club.name}${curlTxt}`, 1800);

  physics.launch(hole, club, getAimYaw() + aimOffsetRad, basePower * pullPower, curlRatio, needleErr, lie, isPerfect, spinAdjust);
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
// CAMERA CHOREOGRAPHY + IN-WORLD 3D PIN DISTANCE TAG PROJECTION
// ============================================================================
const desiredCamPos = new THREE.Vector3();
const desiredCamLook = new THREE.Vector3();
const smoothLook = new THREE.Vector3();
const pinProjVec = new THREE.Vector3();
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

function computeCameraTargets() {
  const hole = getHole();
  const yaw = getAimYaw();
  const dirX = Math.sin(yaw), dirZ = -Math.cos(yaw);
  const surf = sampleTerrain(hole, physics.pos.x, physics.pos.z).surface;
  const distToPin = physics.getDistanceToPinM(hole);

  if (camMode === "flight") {
    const vx = physics.vel.x, vz = physics.vel.z;
    const hSpd = Math.hypot(vx, vz);
    const bx = hSpd > 0.8 ? -vx / hSpd : -dirX;
    const bz = hSpd > 0.8 ? -vz / hSpd : -dirZ;
    const nearG = distToPin < 28 && physics.hasLanded;
    const back = nearG ? 10.0 : 18.5;
    const up = nearG ? 5.0 : 8.2;
    const cx = physics.pos.x + bx * back;
    const cz = physics.pos.z + bz * back;
    desiredCamPos.set(cx, Math.max(physics.pos.y + up, sampleTerrain(hole, cx, cz).y + 2.8), cz);
    desiredCamLook.set(
      THREE.MathUtils.lerp(physics.pos.x, targetPos.x, 0.25),
      THREE.MathUtils.lerp(physics.pos.y, targetPos.y + 0.8, 0.2),
      THREE.MathUtils.lerp(physics.pos.z, targetPos.z, 0.25)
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

  // Hero Golf Clash Low-Angle Behind-the-Ball Camera!
  const isPutting = surf === "green" || distToPin < 22;
  const back = isPutting ? Math.min(7.8, Math.max(4.4, distToPin * 0.42)) : 9.4;
  const up = isPutting ? 2.4 : 3.2;
  const cx = physics.pos.x - dirX * back;
  const cz = physics.pos.z - dirZ * back;
  desiredCamPos.set(cx, Math.max(physics.pos.y + up, sampleTerrain(hole, cx, cz).y + 1.8), cz);

  const lookDist = isPutting ? Math.min(distToPin + 1.5, 16) : 64;
  const lx = physics.pos.x + dirX * lookDist;
  const lz = physics.pos.z + dirZ * lookDist;
  const ly = isPutting
    ? sampleTerrain(hole, hole.pin.x, hole.pin.z).y + 0.3
    : THREE.MathUtils.lerp(physics.pos.y, sampleTerrain(hole, targetPos.x, targetPos.z).y, 0.6) + 2.2;
  desiredCamLook.set(lx, ly, lz);
}

function snapCamera(immediate = false) {
  computeCameraTargets();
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

function drawEstatePlanMap() {
  const canvas = document.getElementById("estate-map-canvas");
  const ctx = canvas.getContext("2d");
  const W = canvas.width, H = canvas.height;

  // 1) Sunlit 2.5D Anime Tropical Golf Valley Base (ZERO dark radar wireframe!)
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0.0, "#50be68");
  bg.addColorStop(0.5, "#65d172");
  bg.addColorStop(1.0, "#46b460");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle mowed resort contour bands across the valley
  ctx.fillStyle = "rgba(255, 255, 224, 0.09)";
  for (let i = 0; i < 12; i++) {
    ctx.beginPath();
    ctx.ellipse(W * 0.45, H * 0.55, 110 + i * 76, 68 + i * 44, -0.14, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255, 252, 224, 0.14)";
    ctx.lineWidth = 10;
    ctx.stroke();
  }

  // 2) West Jack Nicklaus Mountain Foothills (Layered sunlit emerald ridges!)
  const drawHill = (cx, cy, rx, ry, col) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, -0.22, 0, Math.PI * 2);
    ctx.fill();
  };
  drawHill(W * 0.14, H * 0.44, 240, 210, "#379e54");
  drawHill(W * 0.12, H * 0.36, 175, 145, "#2d8c49");
  drawHill(W * 0.08, H * 0.72, 170, 130, "#359851");
  // South Valley B wooded amphitheater rim
  drawHill(W * 0.54, H * 0.94, 290, 95, "#369b53");

  // 3) East Sparkling Turquoise Kaeng Krachan Lakes & Cream Sand Shores
  const drawPond = (nx, ny, rx, ry, rot = 0) => {
    ctx.save();
    ctx.translate(nx * W, ny * H);
    ctx.rotate(rot);
    // Warm cream sandy beach shoreline
    ctx.fillStyle = "#f7ecc8";
    ctx.beginPath();
    ctx.ellipse(0, 0, rx + 5, ry + 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Sparkling turquoise reservoir water
    const wg = ctx.createRadialGradient(-rx * 0.25, -ry * 0.25, 4, 0, 0, rx * 1.1);
    wg.addColorStop(0, "#70e4ff");
    wg.addColorStop(0.55, "#26a3e8");
    wg.addColorStop(1, "#1670b8");
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#164e82";
    ctx.lineWidth = 2;
    ctx.stroke();
    // Crisp anime water glint streaks
    ctx.strokeStyle = "rgba(255, 255, 255, 0.65)";
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-rx * 0.42, -ry * 0.2);
    ctx.lineTo(rx * 0.12, -ry * 0.2);
    ctx.moveTo(-rx * 0.15, ry * 0.18);
    ctx.lineTo(rx * 0.32, ry * 0.18);
    ctx.stroke();
    ctx.restore();
  };
  drawPond(0.87, 0.30, 62, 40, -0.15);
  drawPond(0.73, 0.33, 27, 17, 0.2);
  drawPond(0.72, 0.47, 25, 16, -0.3);
  drawPond(0.80, 0.55, 22, 14, 0.1);
  drawPond(0.71, 0.70, 30, 14, 0.15);

  // 4) Cute 2.5D Anime Tree Clusters Framing Mountain & Valley Borders
  const trees = [
    [0.05,0.22,12],[0.09,0.28,14],[0.06,0.44,13],[0.10,0.58,15],[0.07,0.74,14],[0.15,0.82,13],
    [0.24,0.86,12],[0.36,0.88,14],[0.44,0.22,11],[0.50,0.20,13],[0.60,0.21,12],[0.88,0.74,14],
    [0.93,0.62,13],[0.92,0.84,15],[0.82,0.86,12],[0.34,0.68,12],[0.18,0.18,11]
  ];
  for (const [tx, ty, tr] of trees) {
    const x = tx * W, y = ty * H;
    ctx.fillStyle = "rgba(18, 62, 34, 0.28)";
    ctx.beginPath(); ctx.ellipse(x + 3, y + tr * 0.65, tr * 0.9, tr * 0.45, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#1b7a42";
    ctx.strokeStyle = "#124228";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, tr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#62db78";
    ctx.beginPath(); ctx.arc(x - tr * 0.25, y - tr * 0.25, tr * 0.55, 0, Math.PI * 2); ctx.fill();
  }

  // 5) Winding 2.5D Tour Fairway Trails (Ivory outline + Course Color!)
  const loopColors = { C: "#ffbe2e", A: "#26a8f0", B: "#22b866" };
  for (const code of ["C", "A", "B"]) {
    const ch = getCourseHoles(code);
    const isAct = code === activeCourseTab;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.globalAlpha = isAct ? 1.0 : 0.48;
    ctx.beginPath();
    ch.forEach((h, idx) => {
      const x = h.mapPos[0] * W, y = h.mapPos[1] * H;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    if (isAct) {
      ctx.strokeStyle = "#fffcf0";
      ctx.lineWidth = 10;
      ctx.stroke();
      ctx.strokeStyle = "#16243e";
      ctx.lineWidth = 6.5;
      ctx.stroke();
      ctx.strokeStyle = loopColors[code];
      ctx.lineWidth = 4;
      ctx.stroke();
    } else {
      ctx.strokeStyle = "#fffcf0";
      ctx.lineWidth = 4;
      ctx.setLineDash([6, 6]);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 6) Cute Illustrated 2.5D Clubhouse Pavilion (Positioned cleanly at 0.545, 0.365 — ZERO overlap with C9!)
  const chx = W * 0.545, chy = H * 0.365;
  ctx.fillStyle = "rgba(16, 42, 28, 0.3)";
  ctx.beginPath(); ctx.ellipse(chx, chy + 14, 20, 7, 0, 0, Math.PI * 2); ctx.fill();
  // Ivory walls
  ctx.fillStyle = "#fffcf0";
  ctx.strokeStyle = "#16243e";
  ctx.lineWidth = 2.4;
  ctx.fillRect(chx - 13, chy - 2, 26, 14);
  ctx.strokeRect(chx - 13, chy - 2, 26, 14);
  // Warm Terracotta Roof
  ctx.fillStyle = "#e85d44";
  ctx.beginPath();
  ctx.moveTo(chx - 18, chy);
  ctx.lineTo(chx, chy - 14);
  ctx.lineTo(chx + 18, chy);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Clean Pill Tag ABOVE Roof (Zero collision with C9 or A1!)
  const drawPillLabel = (txt, px, py, bgCol, txtCol = "#16243e") => {
    ctx.font = `800 11.5px ${APPLE_NUM}`;
    const tw = ctx.measureText(txt).width + 18;
    const th = 22;
    ctx.fillStyle = bgCol;
    ctx.strokeStyle = "#16243e";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(px - tw * 0.5, py - th * 0.5, tw, th, 11);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = txtCol;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(txt, px, py + 0.5);
  };
  drawPillLabel("CLUBHOUSE", chx, chy - 26, "#fffcf0", "#16243e");

  // Clean Zone Pill Banners (iPhone SF Mono!)
  drawPillLabel("MOUNTAIN C · JACK NICKLAUS", W * 0.24, 24, "#ffe26b", "#16243e");
  drawPillLabel("LAKE A · EAST RESERVOIR", W * 0.77, 24, "#7ae4ff", "#16243e");
  drawPillLabel("VALLEY B · SOUTH BOWL", W * 0.55, H - 20, "#96f2a8", "#16243e");

  // 7) Tactile 2.5D Game Stage Nodes (C1..C9, A1..A9, B1..B9)
  const curId = getHole().id;
  for (const h of HOLES_27) {
    const x = h.mapPos[0] * W, y = h.mapPos[1] * H;
    const isCur = h.id === curId;
    const isTab = h.course === activeCourseTab;
    const isPlayed = !!scoreMap[h.id];
    const r = isCur ? 17 : isTab ? 13.5 : 8.5;

    // Grounded drop shadow
    ctx.fillStyle = "rgba(16, 34, 52, 0.34)";
    ctx.beginPath();
    ctx.arc(x, y + 3, r, 0, Math.PI * 2);
    ctx.fill();

    // Glowing golden halo ring around currently selected hole
    if (isCur) {
      ctx.beginPath();
      ctx.arc(x, y, r + 5, 0, Math.PI * 2);
      ctx.strokeStyle = "#fffcf0";
      ctx.lineWidth = 3.5;
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = isCur
      ? "#fffcf0"
      : isPlayed
        ? "#ffd44d"
        : isTab
          ? "#16243e"
          : "rgba(22, 36, 62, 0.72)";
    ctx.fill();
    ctx.lineWidth = isCur ? 3.2 : 2.4;
    ctx.strokeStyle = isCur ? "#16243e" : isTab ? "#fffcf0" : loopColors[h.course];
    ctx.stroke();

    if (isTab || isCur) {
      ctx.font = `800 ${isCur ? 11.5 : 10.5}px ${APPLE_NUM}`;
      ctx.fillStyle = isCur || isPlayed ? "#16243e" : "#ffffff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(h.id, x, y + 0.5);
    }
  }
}

document.getElementById("estate-map-canvas").addEventListener("click", (e) => {
  const canvas = e.currentTarget;
  const rect = canvas.getBoundingClientRect();
  const mx = ((e.clientX - rect.left) / rect.width) * canvas.width;
  const my = ((e.clientY - rect.top) / rect.height) * canvas.height;
  let best = null, bestD = 26;
  for (let i = 0; i < HOLES_27.length; i++) {
    const h = HOLES_27[i];
    const d = Math.hypot(h.mapPos[0] * canvas.width - mx, h.mapPos[1] * canvas.height - my);
    if (d < bestD) { bestD = d; best = i; }
  }
  if (best !== null) {
    document.getElementById("map-modal").classList.add("is-hidden");
    loadHole(best);
  }
});

// ============================================================================
// HUD & MODALS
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

function render27HoleModal() {
  const t = I18N[lang];
  document.getElementById("map-modal-title").textContent =
    lang === "th" ? "เลือกหลุมออกรอบ 27 หลุม" : "Select 27-Hole Tour Stage";

  const tabLabels = {
    C: lang === "th" ? "ภูเขา C" : "Mountain C",
    A: lang === "th" ? "ทะเลสาบ A" : "Lake A",
    B: lang === "th" ? "หุบเขา B" : "Valley B",
  };
  document.querySelectorAll(".gc-ctab").forEach((tab) => {
    const code = tab.dataset.course;
    tab.classList.toggle("active", code === activeCourseTab);
    const done = getCourseHoles(code).filter((h) => scoreMap[h.id]).length;
    tab.textContent = `${tabLabels[code]} ${done}/9 ★`;
  });

  const curId = getHole().id;
  const grid = document.getElementById("hole-grid");
  grid.innerHTML = getCourseHoles(activeCourseTab).map((h) => {
    const sc = scoreMap[h.id];
    const diff = sc ? sc.strokes - h.par : null;
    const starsCount = !sc ? 0 : diff <= -1 ? 3 : diff === 0 ? 2 : 1;
    const starsHtml = [1, 2, 3]
      .map((n) => (n <= starsCount ? "★" : '<span class="off">★</span>'))
      .join("");
    const scoreCls = !sc ? "unplayed" : diff > 0 ? "over" : "";
    const scoreBadge = sc ? `${sc.strokes} (${formatToPar(diff)})` : `HCP ${h.hcp}`;
    const playLbl = h.id === curId ? (lang === "th" ? "กำลังเล่น" : "PLAYING") : "PLAY ▶";
    return `
      <button class="gc-hcard ${h.id === curId ? "active" : ""}" data-hid="${h.id}" type="button">
        <div class="gc-hc-top">
          <span class="gc-hc-id">${h.id}${h.signature ? " ★" : ""}</span>
          <span class="gc-hc-stars" aria-label="${starsCount} stars">${starsHtml}</span>
        </div>
        <div class="gc-hc-mid">
          <span class="gc-hc-yds">${h.blue}y</span>
          <span class="gc-hc-par">PAR ${h.par}</span>
        </div>
        <div class="gc-hc-shape">${lang === "th" ? h.shapeTh : h.shapeEn}</div>
        <div class="gc-hc-foot">
          <span class="gc-hc-score ${scoreCls}">${scoreBadge}</span>
          <span class="gc-hc-play">${playLbl}</span>
        </div>
      </button>
    `;
  }).join("");

  grid.querySelectorAll(".gc-hcard").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = HOLES_27.findIndex((h) => h.id === btn.dataset.hid);
      document.getElementById("map-modal").classList.add("is-hidden");
      if (idx >= 0) loadHole(idx);
    });
  });

  drawEstatePlanMap();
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
    if (physics.trailPoints.length >= 2) tracerGeo.setFromPoints(physics.trailPoints);
    if (ev) onBallEvent(ev);
  } else {
    syncBallVisual();
  }

  computeCameraTargets();
  const lerpK = camMode === "flight" ? 1 - Math.exp(-5.4 * dt) : 1 - Math.exp(-7.2 * dt);
  camera.position.lerp(desiredCamPos, lerpK);
  smoothLook.lerp(desiredCamLook, lerpK);
  camera.lookAt(smoothLook);

  renderer.render(scene, camera);
  updateProjectedPinTag();
  sling.render(dt);
}

loadHole(currentHoleIdx);
animate();
requestAnimationFrame(() => {
  setTimeout(() => document.getElementById("loading-screen").classList.add("hidden"), 220);
});
