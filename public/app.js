import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {
  CLUB_INFO,
  CLUBS,
  COURSES_META,
  HOLES_27,
  I18N,
  getCourseHoles,
  getHoleById,
} from "./data/holes27.js";
import { buildCourseWorld, sampleTerrain } from "./engine/terrain.js";
import { GolfAudio, GolfPhysicsEngine, simulateBallGuide } from "./engine/physics.js";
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

// ============================================================================
// PERSISTENT 27-HOLE SCORECARD & CORE STATE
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
  : 2; // Start directly on Signature Hole C3 (Jack Nicklaus Par 5)!
if (currentHoleIdx < 0) currentHoleIdx = 2;

let activeCourseTab = HOLES_27[currentHoleIdx].course;
let camMode = "sling"; // "sling" (behind-ball Pull-Back) | "aim" (Golf Clash aerial bullseye drag) | "flight"
let strokesOnHole = 0;
let selectedClubId = "dr";
let windMph = 7.4;
let windAngleDeg = 48;
let targetPos = new THREE.Vector3();
let liveCurlRatio = 0;
let livePullPower = 1.0;
let isHoledOut = false;
let latestSnapshotDataUrl = null;
let calloutTimer = null;

const audio = new GolfAudio();
const physics = new GolfPhysicsEngine(audio);

// ============================================================================
// THREE.JS RENDERER, LIGHTING, BALL, BALL-GUIDE & SHOT TRACER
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
renderer.toneMappingExposure = 1.12;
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

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.maxPolarAngle = Math.PI * 0.45;
controls.minDistance = 24;
controls.maxDistance = 320;
controls.enabled = false;

// Vibrant Sun-Drenched Golf Clash Daylight
const hemiLight = new THREE.HemisphereLight(0xd2eeff, 0x3b6340, 1.2);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff2cc, 2.35);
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

// 3D Golf Ball
const ballMesh = new THREE.Mesh(
  new THREE.SphereGeometry(0.12, 18, 14),
  new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.22, metalness: 0.04 })
);
ballMesh.castShadow = true;
scene.add(ballMesh);

// Glowing Cyan-Gold Golf Clash Ball-Guide Trajectory Line (updates live with drag & curl!)
const guideGeo = new THREE.BufferGeometry();
const guideMat = new THREE.LineBasicMaterial({ color: 0x7df2ff, transparent: true, opacity: 0.9 });
const guideLine = new THREE.Line(guideGeo, guideMat);
scene.add(guideLine);

// Golden PGA Shot Tracer Ribbon (rendered during actual flight!)
const tracerGeo = new THREE.BufferGeometry();
const tracerMat = new THREE.LineBasicMaterial({ color: 0xf8d974, transparent: true, opacity: 0.95 });
const tracerLine = new THREE.Line(tracerGeo, tracerMat);
scene.add(tracerLine);

// Splash / Sand Burst Particles
const particles = [];
const particleGeo = new THREE.SphereGeometry(0.15, 6, 6);
function spawnBurst(kind, origin) {
  const mat = new THREE.MeshBasicMaterial({
    color: kind === "water" ? 0xd9f5ff : 0xf2e8c9,
    transparent: true,
    opacity: 0.92,
  });
  for (let i = 0; i < (kind === "water" ? 26 : 18); i++) {
    const m = new THREE.Mesh(particleGeo, mat);
    m.position.copy(origin);
    const a = Math.random() * Math.PI * 2;
    const spd = 2.0 + Math.random() * 4.5;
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
  onPullChange({ active, power, curl, overpower }) {
    livePullPower = active ? Math.max(0.18, power) : 1.0;
    liveCurlRatio = active ? curl : 0;
    updateBallGuide();
    document.getElementById("hud-tip").classList.toggle("is-pulling", active && !overpower);
    if (overpower) {
      document.getElementById("hud-tip").classList.remove("is-pulling");
      document.getElementById("hud-tip").textContent = I18N[lang].overpowerWarn;
    }
  },
  onCancel() {
    livePullPower = 1.0;
    liveCurlRatio = 0;
    document.getElementById("hud-tip").classList.remove("is-pulling");
    updateBallGuide();
    updateHudTip();
  },
  onRelease({ power, curl, needleErr, tag, isPerfect }) {
    livePullPower = 1.0;
    liveCurlRatio = 0;
    document.getElementById("hud-tip").classList.remove("is-pulling");
    fireGolfShot(power, curl, needleErr, tag, isPerfect);
  },
});

// ============================================================================
// HOLE LOADING, SMART TARGET PLACEMENT & AUTO CLUB SELECTION
// ============================================================================
function pickSmartClubForDistance(distYds, surface) {
  if (surface === "green" || (surface === "fringe" && distYds < 18)) return "pt";
  if (surface === "bunker" && distYds < 98) return "sw";
  // Pick shortest club whose full carry covers distYds (from SW up to DR)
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
    // Aim straight at the pin when reachable in 1 shot!
    targetPos.set(hole.pin.x, sampleTerrain(hole, hole.pin.x, hole.pin.z).y, hole.pin.z);
    selectedClubId = pickSmartClubForDistance(distToPinYds, surf);
  } else {
    // On Par 4 / Par 5 tee shots (> 265y), aim cleanly down the dogleg fairway ~245y ahead!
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

  // Calibrated mountain/lake wind in tenths (Golf Clash style: e.g. 7.4 MPH!)
  const [wMin, wMax] = hole.windRange || [4, 11];
  windMph = Math.round((wMin + Math.random() * (wMax - wMin)) * 10) / 10;
  windAngleDeg = Math.round(Math.random() * 360);

  strokesOnHole = 0;
  isHoledOut = false;
  camMode = "sling";
  liveCurlRatio = 0;
  livePullPower = 1.0;

  physics.placeBall(hole, hole.tee.x, hole.tee.z);
  ballMesh.position.copy(physics.pos);
  tracerGeo.setFromPoints([]);
  placeSmartTarget(hole);

  document.getElementById("holed-bar").classList.add("is-hidden");
  document.getElementById("sling-stage").classList.remove("is-hidden");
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
  document.getElementById("btn-cam-toggle").classList.toggle("is-hidden", camMode === "aim");
  controls.enabled = false;
  updateHudTip();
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

  // Base power matched to target distance (so 100% pull into the center ring lands right on your bullseye!)
  const maxClubM = club.carryYds * M_PER_YARD;
  const basePower = club.isPutter
    ? Math.min(1.0, Math.max(0.18, Math.pow(distToTargetM / 28, 0.72)))
    : Math.min(1.0, Math.max(0.22, distToTargetM / Math.max(10, maxClubM)));

  const previewPower = basePower * livePullPower;
  const sim = simulateBallGuide(hole, physics.pos, club, getAimYaw(), previewPower, liveCurlRatio, lie);
  guideGeo.setFromPoints(sim.points);
  guideLine.visible = true;

  // Place Golf Clash Concentric Bullseye cleanly at target ground position
  const ty = sampleTerrain(hole, targetPos.x, targetPos.z).y;
  activeWorld.bullseye.position.set(targetPos.x, Math.max(ty, hole.waterLevel) + 0.14, targetPos.z);
  activeWorld.bullseye.scale.setScalar(club.isPutter ? 0.24 : 1.0);
  activeWorld.bullseye.visible = true;

  // Show green slope grid automatically when putting!
  activeWorld.slopeGrid.visible = lie === "green" || (lie === "fringe" && club.isPutter);
}

// ============================================================================
// SHOT EXECUTION & BALL RESOLUTION
// ============================================================================
function fireGolfShot(pullPower, curlRatio, needleErr, tag, isPerfect) {
  const hole = getHole();
  const club = getClub();
  const lie = sampleTerrain(hole, physics.pos.x, physics.pos.z).surface;
  const distToTargetM = Math.hypot(targetPos.x - physics.pos.x, targetPos.z - physics.pos.z);
  const maxClubM = club.carryYds * M_PER_YARD;

  const basePower = club.isPutter
    ? Math.min(1.0, Math.max(0.18, Math.pow(distToTargetM / 28, 0.72)))
    : Math.min(1.0, Math.max(0.22, distToTargetM / Math.max(10, maxClubM)));

  const finalPower = basePower * pullPower;
  strokesOnHole += 1;
  camMode = "flight";
  syncSlingConfig();
  guideLine.visible = false;
  if (activeWorld) activeWorld.bullseye.visible = false;
  tracerGeo.setFromPoints([]);

  const t = I18N[lang];
  const tagTxt =
    tag === "perfect" ? t.perfectShot : tag === "greatLeft" ? t.greatLeft : tag === "greatRight" ? t.greatRight : t.goodShot;
  const curlTxt = Math.abs(curlRatio) > 0.18 ? (curlRatio < 0 ? " · FADE" : " · DRAW") : "";
  showCallout(tagTxt, `${club.name}${curlTxt}`, 1900);

  physics.launch(hole, club, getAimYaw(), finalPower, curlRatio, needleErr, lie, isPerfect);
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
      ballMesh.position.copy(physics.pos);
      placeSmartTarget(hole);
      camMode = "sling";
      syncSlingConfig();
      updateBallGuide();
      renderHUD();
      drawHoleMiniMap();
    }, 1450);
    return;
  }

  if (ev === "holed") {
    isHoledOut = true;
    audio.playCupSink(strokesOnHole <= hole.par);
    const badge = getScoreBadge(strokesOnHole, hole.par);
    showCallout(badge, `${hole.id} · ${strokesOnHole} STROKES (PAR ${hole.par})`, 3200);

    // Persist best/latest score across all 27 real holes!
    const prev = scoreMap[hole.id];
    if (!prev || strokesOnHole < prev.strokes) {
      scoreMap[hole.id] = { strokes: strokesOnHole, par: hole.par };
      saveScoreMap(scoreMap);
    }

    // Capture crisp 3D snapshot for social scorecard PNG
    renderer.render(scene, camera);
    try { latestSnapshotDataUrl = renderer.domElement.toDataURL("image/jpeg", 0.86); } catch {}

    document.getElementById("sling-stage").classList.add("is-hidden");
    document.getElementById("holed-bar").classList.remove("is-hidden");
    document.getElementById("hb-badge").textContent = badge;
    document.getElementById("hb-meta").textContent = `${hole.id} · ${strokesOnHole} STROKES (PAR ${hole.par})`;
    syncSlingConfig();
    renderHUD();
    return;
  }

  if (ev === "settled") {
    const distM = physics.getDistanceToPinM(hole);
    const surf = sampleTerrain(hole, physics.pos.x, physics.pos.z).surface;

    // Auto tap-in gimme inside 0.45m for silky mobile flow!
    if (distM <= 0.45) {
      strokesOnHole += 1;
      onBallEvent("holed");
      return;
    }

    const carryTxt = physics.carryM > 4 ? `Carry ${physics.getCarryYds()}y · ` : "";
    const remainTxt = distM < 25 ? `${distM.toFixed(1)}m to pin` : `${Math.round(distM * YARDS_PER_M)}y to pin`;
    if (surf === "green") showCallout(t.onGreen, `${carryTxt}${remainTxt}`, 2200);
    else if (surf === "bunker") showCallout(t.bunkerLie, `${carryTxt}${remainTxt}`, 2200);
    else showCallout(`${physics.getCarryYds()} YDS`, remainTxt, 2000);

    // Double-par stroke cap so players always progress cleanly through all 27 holes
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

function showCallout(title, sub, ms = 2200) {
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
// CAMERA CHOREOGRAPHY (SLING BEHIND-BALL / AERIAL TARGET-RING / FLIGHT CHASE)
// ============================================================================
const desiredCamPos = new THREE.Vector3();
const desiredCamLook = new THREE.Vector3();
const smoothLook = new THREE.Vector3();

function computeCameraTargets() {
  const hole = getHole();
  const yaw = getAimYaw();
  const dirX = Math.sin(yaw);
  const dirZ = -Math.cos(yaw);
  const surf = sampleTerrain(hole, physics.pos.x, physics.pos.z).surface;
  const distToPin = physics.getDistanceToPinM(hole);

  if (camMode === "flight") {
    const vx = physics.vel.x, vz = physics.vel.z;
    const hSpd = Math.hypot(vx, vz);
    const bx = hSpd > 0.8 ? -vx / hSpd : -dirX;
    const bz = hSpd > 0.8 ? -vz / hSpd : -dirZ;
    const nearG = distToPin < 28 && physics.hasLanded;
    const back = nearG ? 10.5 : 19.0;
    const up = nearG ? 5.2 : 8.5;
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
    // Classic Golf Clash Aerial Bullseye Aim Camera (elevated over target ring!)
    const isPutt = surf === "green";
    const back = isPutt ? 12 : 44;
    const up = isPutt ? 14 : 46;
    const cx = targetPos.x - dirX * back;
    const cz = targetPos.z - dirZ * back;
    const ty = sampleTerrain(hole, targetPos.x, targetPos.z).y;
    desiredCamPos.set(cx, Math.max(ty + up, sampleTerrain(hole, cx, cz).y + 14), cz);
    desiredCamLook.set(targetPos.x, ty, targetPos.z);
    return;
  }

  // Default Golf Clash Portrait Behind-the-Ball Sling Camera!
  const isPutting = surf === "green" || distToPin < 22;
  const back = isPutting ? Math.min(8.5, Math.max(4.8, distToPin * 0.45)) : 12.8;
  const up = isPutting ? 2.8 : 4.6;
  const cx = physics.pos.x - dirX * back;
  const cz = physics.pos.z - dirZ * back;
  desiredCamPos.set(cx, Math.max(physics.pos.y + up, sampleTerrain(hole, cx, cz).y + 2.1), cz);

  const lookDist = isPutting ? Math.min(distToPin + 1.5, 16) : 58;
  const lx = physics.pos.x + dirX * lookDist;
  const lz = physics.pos.z + dirZ * lookDist;
  const ly = isPutting
    ? sampleTerrain(hole, hole.pin.x, hole.pin.z).y + 0.3
    : THREE.MathUtils.lerp(physics.pos.y, sampleTerrain(hole, targetPos.x, targetPos.z).y, 0.65) + 1.5;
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
// DIRECT ON-CANVAS TARGET BULLSEYE DRAGGING (WORKS IN BOTH SLING & AERIAL AIM!)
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

  // Clamp bullseye within reachable range of the player's current club bag (up to 285y!)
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
  // Golf Clash Auto-Club switching as you drag target bullseye closer or farther!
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
// TACTICAL HOLE MINI-MAP & 27-HOLE REAL SATELLITE ESTATE MAP RENDERERS
// ============================================================================
function drawHoleMiniMap() {
  const canvas = document.getElementById("hole-minimap");
  const ctx = canvas.getContext("2d");
  const W = canvas.width, H = canvas.height;
  const hole = getHole();

  ctx.fillStyle = "#0b1a13";
  ctx.fillRect(0, 0, W, H);

  // Fit hole spline bounds cleanly into mini-map viewport
  const xs = hole.waypoints.map((w) => w.x);
  const zs = hole.waypoints.map((w) => w.z);
  const minX = Math.min(...xs) - 55, maxX = Math.max(...xs) + 55;
  const minZ = Math.min(...zs) - 34, maxZ = Math.max(...zs) + 34;
  const scale = Math.min((W - 18) / (maxX - minX), (H - 18) / (maxZ - minZ));
  const midX = (minX + maxX) * 0.5, midZ = (minZ + maxZ) * 0.5;
  const toPt = (x, z) => [W * 0.5 + (x - midX) * scale, H * 0.5 + (z - midZ) * scale];

  // Draw lakes
  for (const lk of hole.lakes) {
    const [lx, ly] = toPt(lk.x, lk.z);
    ctx.fillStyle = "rgba(31, 141, 168, 0.72)";
    ctx.beginPath();
    ctx.ellipse(lx, ly, lk.rx * scale, lk.rz * scale, lk.rot || 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Draw curved spline fairway corridor
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#358f48";
  ctx.lineWidth = Math.max(10, (hole.fwWidth || 28) * scale);
  ctx.beginPath();
  hole.waypoints.forEach((wp, i) => {
    const [px, py] = toPt(wp.x, wp.z);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();

  // Draw white silica bunkers
  ctx.fillStyle = "#eee5c5";
  for (const b of hole.bunkers) {
    const [bx, by] = toPt(b.x, b.z);
    ctx.beginPath();
    ctx.ellipse(bx, by, Math.max(2.5, b.rx * scale), Math.max(2, b.rz * scale), b.rot || 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Draw green
  const [gx, gy] = toPt(hole.greenCenter.x, hole.greenCenter.z);
  ctx.fillStyle = "#62cf6a";
  ctx.beginPath();
  ctx.ellipse(gx, gy, Math.max(5, hole.greenRadiusX * scale), Math.max(4.5, hole.greenRadiusZ * scale), 0, 0, Math.PI * 2);
  ctx.fill();

  // Draw aim line from ball to target
  const [bx, by] = toPt(physics.pos.x, physics.pos.z);
  const [tx, ty] = toPt(targetPos.x, targetPos.z);
  ctx.strokeStyle = "rgba(125, 242, 255, 0.75)";
  ctx.lineWidth = 1.6;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.lineTo(tx, ty);
  ctx.stroke();
  ctx.setLineDash([]);

  // Target bullseye dot
  ctx.strokeStyle = "#f2c94c";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(tx, ty, 4.5, 0, Math.PI * 2);
  ctx.stroke();

  // Pin flag dot
  const [px, py] = toPt(hole.pin.x, hole.pin.z);
  ctx.fillStyle = "#e04f3d";
  ctx.beginPath();
  ctx.arc(px, py, 3.2, 0, Math.PI * 2);
  ctx.fill();

  // Player ball dot
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(bx, by, 3.8, 0, Math.PI * 2);
  ctx.fill();
}

function drawEstatePlanMap() {
  const canvas = document.getElementById("estate-map-canvas");
  const ctx = canvas.getContext("2d");
  const W = canvas.width, H = canvas.height;

  // Deep forest satellite terrain background
  ctx.fillStyle = "#0e1f17";
  ctx.fillRect(0, 0, W, H);

  // Subtle topographic contour rings reflecting real SRTM elevation (West 108m -> East 54m)
  ctx.strokeStyle = "rgba(243, 239, 230, 0.07)";
  ctx.lineWidth = 1;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.ellipse(W * 0.16, H * 0.48, 95 + i * 72, 130 + i * 52, -0.18, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Real East Reservoirs (matching Google Maps satellite image: Sai Krathaek + Central Lake ponds!)
  const drawPond = (nx, ny, rx, ry, rot = 0) => {
    ctx.fillStyle = "rgba(25, 114, 140, 0.58)";
    ctx.beginPath();
    ctx.ellipse(nx * W, ny * H, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();
  };
  drawPond(0.88, 0.28, 56, 36, -0.15); // Sai Krathaek Reservoir (NE)
  drawPond(0.72, 0.34, 24, 15, 0.2);
  drawPond(0.71, 0.47, 22, 14, -0.3);
  drawPond(0.78, 0.53, 18, 12, 0.1);
  drawPond(0.70, 0.69, 26, 12, 0.15);

  // Draw real 3-Course routing loops (C = Mountain West, A = Lake East, B = Valley South)
  const loopColors = { C: "#c6a463", A: "#52b6d9", B: "#6ec476" };
  for (const code of ["C", "A", "B"]) {
    const ch = getCourseHoles(code);
    ctx.strokeStyle = loopColors[code];
    ctx.globalAlpha = code === activeCourseTab ? 0.9 : 0.38;
    ctx.lineWidth = code === activeCourseTab ? 3.0 : 1.8;
    ctx.beginPath();
    ch.forEach((h, idx) => {
      const x = h.mapPos[0] * W, y = h.mapPos[1] * H;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Central Clubhouse & Driving Range Marker (matching satellite pin at center!)
  ctx.fillStyle = "#f3efe6";
  ctx.fillRect(W * 0.515 - 6, H * 0.43 - 6, 12, 12);
  ctx.font = "600 11px 'IBM Plex Mono', monospace";
  ctx.fillStyle = "#f3efe6";
  ctx.textAlign = "center";
  ctx.fillText("CLUBHOUSE", W * 0.515, H * 0.43 - 12);

  // Course Zone Labels
  ctx.font = "600 12px 'IBM Plex Mono', monospace";
  ctx.fillStyle = "#c6a463";
  ctx.fillText("MOUNTAIN C · JACK NICKLAUS (82–108m)", W * 0.24, 28);
  ctx.fillStyle = "#52b6d9";
  ctx.fillText("LAKE A · EAST RESERVOIR (54–74m)", W * 0.74, 28);
  ctx.fillStyle = "#6ec476";
  ctx.fillText("VALLEY B · SOUTH BOWL (60–90m)", W * 0.55, H - 16);

  // Clickable 27-Hole Nodes
  const curId = getHole().id;
  for (const h of HOLES_27) {
    const x = h.mapPos[0] * W, y = h.mapPos[1] * H;
    const isCur = h.id === curId;
    const isTab = h.course === activeCourseTab;
    const r = isCur ? 13 : isTab ? 10 : 7;

    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = isCur ? "#f3efe6" : scoreMap[h.id] ? "#c6a463" : "#14241d";
    ctx.fill();
    ctx.lineWidth = isCur ? 2.5 : 1.5;
    ctx.strokeStyle = loopColors[h.course];
    ctx.stroke();

    if (isTab || isCur) {
      ctx.font = "600 9.5px 'IBM Plex Mono', monospace";
      ctx.fillStyle = isCur || scoreMap[h.id] ? "#0d1914" : "#f3efe6";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(h.id, x, y + 0.5);
    }
  }
}

// Click directly on any of the 27 hole nodes inside the real satellite estate plan canvas!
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
// HUD & MODAL RENDERING
// ============================================================================
function updateHudTip() {
  const t = I18N[lang];
  const surf = sampleTerrain(getHole(), physics.pos.x, physics.pos.z).surface;
  const tipEl = document.getElementById("hud-tip");
  if (camMode === "aim") tipEl.textContent = t.aimTip;
  else if (surf === "green") tipEl.textContent = t.puttTip;
  else tipEl.textContent = t.slingTip;
}

function renderHUD() {
  const t = I18N[lang];
  const hole = getHole();
  const club = getClub();
  const distM = physics.getDistanceToPinM(hole);
  const surf = sampleTerrain(hole, physics.pos.x, physics.pos.z).surface;
  const playedCount = Object.keys(scoreMap).length;

  document.getElementById("hud-hole-code").textContent = hole.id;
  document.getElementById("hud-hole-meta").textContent = `PAR ${hole.par} · ${hole.blue}y`;
  document.getElementById("hud-total-score").textContent = `${playedCount}/27`;
  document.getElementById("btn-lang").textContent = lang === "th" ? "EN" : "TH";
  document.getElementById("btn-open-book").textContent = t.btnBook;

  document.getElementById("hud-wind").textContent = `${windMph.toFixed(1)}`;
  document.getElementById("wind-arrow").style.transform = `rotate(${windAngleDeg}deg)`;
  document.getElementById("hud-dist").textContent =
    distM < 25 ? `${distM.toFixed(1)}m` : `${Math.round(distM * YARDS_PER_M)}y`;
  document.getElementById("hud-stroke").textContent = String(strokesOnHole + (isHoledOut ? 0 : 1));
  document.getElementById("hud-lie").textContent = surf === "semilow" ? "ROUGH" : surf.toUpperCase();

  document.getElementById("hud-club-short").textContent = club.short;
  document.getElementById("hud-club-yds").textContent = `${club.carryYds}y`;
  document.getElementById("mm-caption").textContent = camMode === "aim" ? "SLING CAM" : "AIM VIEW";

  document.getElementById("btn-cam-toggle").textContent = t.btnAimMode;
  document.getElementById("btn-take-shot").textContent = t.btnTakeShot;
  document.getElementById("btn-retry").textContent = t.btnRetry;
  document.getElementById("btn-next-hole").textContent = t.btnNextHole;
  document.getElementById("btn-holed-share").textContent = t.btnScorecard;

  // Rebuild vertical club drawer
  const drawer = document.getElementById("club-drawer");
  drawer.innerHTML = CLUBS.map((c) => `
    <button class="kk-cd-btn ${c.id === selectedClubId ? "active" : ""}" data-cid="${c.id}" type="button">
      <span>${c.short}</span><span>${c.carryYds}y</span>
    </button>
  `).join("");
  drawer.querySelectorAll(".kk-cd-btn").forEach((b) => {
    b.addEventListener("click", () => {
      selectedClubId = b.dataset.cid;
      drawer.classList.add("is-hidden");
      syncSlingConfig();
      updateBallGuide();
      renderHUD();
    });
  });

  // Booking modal labels
  document.getElementById("book-modal-title").textContent = t.bookTitle;
  document.getElementById("book-rate-ref").textContent = lang === "th" ? CLUB_INFO.rateRefTh : CLUB_INFO.rateRefEn;
  document.getElementById("book-rate-disclaimer").textContent = lang === "th" ? CLUB_INFO.rateDisclaimerTh : CLUB_INFO.rateDisclaimerEn;
  document.getElementById("btn-call-club").textContent = t.callClub;
  document.getElementById("btn-open-maps").textContent = t.openMaps;

  // Friend challenge banner
  if (urlInfo.challenger) {
    const ch = urlInfo.challenger;
    document.getElementById("challenge-banner").classList.remove("is-hidden");
    document.getElementById("challenge-banner-text").textContent = t.challengerBanner(ch.name, ch.holeId, formatToPar(ch.score));
    document.getElementById("btn-accept-challenge").textContent = t.acceptChallenge;
  }

  updateHudTip();
}

function render27HoleModal() {
  const t = I18N[lang];
  document.getElementById("map-modal-title").textContent = t.mapModalTitle;
  document.getElementById("map-modal-sub").textContent = t.mapModalSub;
  document.getElementById("map-tech-note").textContent = t.mapNote;

  document.querySelectorAll(".kk-ctab").forEach((tab) => {
    tab.classList.toggle("active", tab.dataset.course === activeCourseTab);
  });

  const curId = getHole().id;
  const grid = document.getElementById("hole-grid");
  const holes = getCourseHoles(activeCourseTab);
  grid.innerHTML = holes.map((h) => {
    const sc = scoreMap[h.id];
    const scoreBadge = sc ? `${sc.strokes} (${formatToPar(sc.strokes - h.par)})` : `HCP ${h.hcp}`;
    return `
      <button class="kk-hcard ${h.id === curId ? "active" : ""}" data-hid="${h.id}" type="button">
        <div class="kk-hc-top">
          <span class="kk-hc-id num-tnum">${h.id}${h.signature ? " ★" : ""}</span>
          <span class="kk-hc-par num-tnum">PAR ${h.par}</span>
        </div>
        <div class="kk-hc-yds num-tnum">Blue ${h.blue}y · W ${h.white}y</div>
        <div class="kk-hc-shape">${lang === "th" ? h.shapeTh : h.shapeEn}</div>
        <div class="kk-hc-score num-tnum">${scoreBadge}</div>
      </button>
    `;
  }).join("");

  grid.querySelectorAll(".kk-hcard").forEach((btn) => {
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

  // Capture live 3D frame if none saved yet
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
document.querySelectorAll(".kk-ctab").forEach((tab) => {
  tab.addEventListener("click", () => {
    activeCourseTab = tab.dataset.course;
    render27HoleModal();
  });
});

document.getElementById("btn-minimap").addEventListener("click", () => {
  if (physics.state !== "idle" || isHoledOut) return;
  camMode = camMode === "aim" ? "sling" : "aim";
  syncSlingConfig();
  renderHUD();
});
document.getElementById("btn-cam-toggle").addEventListener("click", () => {
  if (physics.state !== "idle" || isHoledOut) return;
  camMode = "aim";
  syncSlingConfig();
  renderHUD();
});
document.getElementById("btn-take-shot").addEventListener("click", () => {
  if (physics.state !== "idle" || isHoledOut) return;
  camMode = "sling";
  syncSlingConfig();
  renderHUD();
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
document.getElementById("btn-audio").addEventListener("click", () => {
  audio.muted = !audio.muted;
  document.getElementById("icon-sound-on").classList.toggle("is-hidden", audio.muted);
  document.getElementById("icon-sound-off").classList.toggle("is-hidden", !audio.muted);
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
// MAIN 60FPS ANIMATION LOOP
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

  // Advance 120Hz Golf Clash Ball Physics
  if (camMode === "flight") {
    const ev = physics.step(hole, dt, getWindVecMps(), (kind, pos) => spawnBurst(kind, pos));
    ballMesh.position.copy(physics.pos);
    if (physics.trailPoints.length >= 2) tracerGeo.setFromPoints(physics.trailPoints);
    if (ev) onBallEvent(ev);
  }

  // Smooth Camera Interpolation
  computeCameraTargets();
  const lerpK = camMode === "flight" ? 1 - Math.exp(-5.4 * dt) : 1 - Math.exp(-7.2 * dt);
  camera.position.lerp(desiredCamPos, lerpK);
  smoothLook.lerp(desiredCamLook, lerpK);
  camera.lookAt(smoothLook);

  // Render 3D world + 60fps Golf Clash Pull-Back Sling Canvas Overlay
  renderer.render(scene, camera);
  sling.render(dt);
}

// ============================================================================
// BOOTSTRAP
// ============================================================================
loadHole(currentHoleIdx);
animate();
requestAnimationFrame(() => {
  setTimeout(() => document.getElementById("loading-screen").classList.add("hidden"), 240);
});
