import * as THREE from "three";
import {
  CLUB_INFO,
  CLUBS,
  HOLES_27,
  I18N,
  getCourseHoles,
} from "./data/holes27.js?v=20261229f";
import { OVERWORLD_HOLE_SHAPES } from "./data/overworldShapes.js?v=20261229d";
import { buildCourseWorld, sampleTerrain, sampleNormal } from "./engine/terrain.js?v=20261229mp26";
import { BALL_RADIUS, GolfAudio, GolfPhysicsEngine, simulateBallGuide, computePuttBaseSpeed, createGolfBallMaps, createSoftShadowTexture } from "./engine/physics.js?v=20261229mp26";
import { GolfClashSling } from "./engine/sling.js?v=20261229mp28";
import {
  buildChallengeUrl,
  buildEmojiScorecard,
  formatToPar,
  parseChallengeFromUrl,
  renderSocialScorecardCanvas,
} from "./engine/sharecard.js?v=20261229mp28";
import {
  MultiplayerClient,
  RemoteGolfers3D,
  buildRoomInviteUrl,
  parseRoomFromUrl,
} from "./engine/multiplayer.js?v=20261229mp28";

const YARDS_PER_M = 1.0936133;
const M_PER_YARD = 0.9144;
const STORAGE_KEY = "kkcc_27h_scores_v2";
const SHOT_LOG_KEY = "kkcc_shot_log_v1";
const RANK_BOARD_KEY = "kkcc_rank_board_v1";
const PLAYER_NAME_KEY = "kkcc_player_name_v1";

// 9 Distinct Lucide React-Style Monoline Golf Club Icons (viewBox 0 0 24 24, zero duplicates, instant club recognition!)
const LUCIDE_CLUB_SHAPES = {
  // Driver: Oversized 460cc bulbous titanium head + ball perched on a tall tee
  dr: `
    <circle class="club-accent" cx="4.8" cy="13.2" r="2"/>
    <path class="club-accent" d="M4.8 15.2v5.3"/>
    <path class="club-sub" d="M3 20.5h3.6"/>
    <path d="M20.5 3.5 16.2 12.2"/>
    <path d="M16.2 12.2c-2.5-1.1-5.6-.3-6.6 2.3-.9 2.3.1 5.4 3.2 5.9 3.6.6 7-1.2 7.3-4.3.2-1.9-.9-3.4-3.9-3.9Z"/>
    <path class="club-sub" d="M12.2 15.2c1.4-.7 3.1-.7 4.4-.1"/>
  `,
  // 3-Wood: Low-profile shallow fairway metal sweeping flat turf + low piercing flight arc
  "3w": `
    <path class="club-accent" d="M12 10.2c-2.6-2.4-5.4-3.7-8.5-4"/>
    <path class="club-accent" d="M6.2 4.5 3.5 6.2l2.1 2.2"/>
    <path d="M20.5 4 16.5 13.8"/>
    <path d="M16.5 13.8h-5.2c-2.4 0-4.1 1-4.3 2.5-.2 1.5.9 2.7 2.8 2.7h7.3c2 0 3.3-1.2 3.1-2.8-.2-1.4-1.6-2.4-3.7-2.4Z"/>
    <path class="club-sub" d="M3 21h18"/>
  `,
  // 5-Iron: Sleek narrow long-iron muscle blade (1 cavity line) + Lucide numeral 5
  "5i": `
    <path class="club-accent" d="M8.2 3.8H4.2v3h2.1a1.8 1.8 0 0 1 0 3.6H4"/>
    <path d="M20.5 3.5 15.8 14.5"/>
    <path class="club-sub" d="M16.2 11.4 18 12.1"/>
    <path d="M15.8 14.5 17.3 17.7c.5 1.2-.4 2.5-1.7 2.5H8.2c-1.5 0-2.5-1.3-2-2.7l.2-.7c.3-.9 1.1-1.5 2-1.6l7.4-.7Z"/>
    <path class="club-sub" d="M9.6 17.7h4.8"/>
  `,
  // 7-Iron: Classic balanced forged mid-iron cavity-back (2 grooves) + Lucide numeral 7
  "7i": `
    <path class="club-accent" d="M3.8 3.8h4.6L5.3 10.4"/>
    <path d="M20 3.5 15.4 13.8"/>
    <path d="M15.4 13.8 17 17.4c.5 1.4-.5 2.9-2 2.9H9c-1.6 0-2.7-1.5-2.2-3.1l.6-1.9c.3-1 1.3-1.7 2.4-1.6l5.6.1Z"/>
    <path class="club-sub" d="M9.5 16.2h4.7M9.2 18.2h4.4"/>
  `,
  // 8-Iron: Steeper taller-toed approach iron (2 grooves) + Lucide numeral 8
  "8i": `
    <circle class="club-accent" cx="6" cy="5.3" r="1.5"/>
    <circle class="club-accent" cx="6" cy="8.6" r="1.8"/>
    <path d="M19.4 3.5 15 13.3"/>
    <path d="M15 13.3 16.7 17.3c.6 1.4-.5 3-2 3H9.6c-1.7 0-2.8-1.6-2.2-3.2l1-2.6c.4-1.1 1.5-1.7 2.7-1.5l3.9.3Z"/>
    <path class="club-sub" d="M10.1 15.8h4.1M9.7 18h4.5"/>
  `,
  // 9-Iron: Compact tall rounded high-loft short-iron (3 grooves) + Lucide numeral 9
  "9i": `
    <circle class="club-accent" cx="6" cy="5.7" r="1.85"/>
    <path class="club-accent" d="M7.85 5.7v2.6a2.1 2.1 0 0 1-2.1 2.1H4.4"/>
    <path d="M18.8 3.5 14.6 12.8"/>
    <path d="M14.6 12.8 16.3 17.2c.5 1.5-.5 3.1-2.1 3.1H10c-1.7 0-2.8-1.6-2.2-3.3l1.3-3.3c.5-1.3 1.9-2 3.3-1.6l2.2.7Z"/>
    <path class="club-sub" d="M10.8 14.9h3M10.2 16.8h3.8M9.8 18.6h4.2"/>
  `,
  // Pitching Wedge: Deep teardrop wedge face (3 grooves) + high steep pitching lob arc dropping softly
  pw: `
    <path class="club-accent" d="M10.6 10.6C9.6 3.2 5.1 3.2 4.2 14.2"/>
    <path class="club-accent" d="M2.6 12.5 4.2 14.5l1.8-1.8"/>
    <path class="club-sub" d="M2.5 19.6h4.2"/>
    <path d="M20.2 4 16 13.2"/>
    <path d="M16 13.2 17.6 17.4c.5 1.5-.6 3-2.2 3h-3.2c-1.8 0-3-1.7-2.4-3.4l1-2.9c.5-1.5 2-2.2 3.5-1.7l1.7.8Z"/>
    <path class="club-sub" d="M12.2 15.4h2.9M11.7 17.4h3.5M11.4 19.1h3.5"/>
  `,
  // Sand Wedge: High-bounce wide-sole wedge + curved bunker sand dune + sand-splash burst
  sw: `
    <path class="club-accent" d="M8.6 11.8c-1.3-1.8-2.7-2.9-4.4-3.4"/>
    <path class="club-accent" d="M7.2 15c-1.6-.6-2.9-.6-4.2-.1"/>
    <path class="club-accent" d="M4.2 5.4h.01M8.2 6.6h.01M3.2 11.5h.01" stroke-width="2.3"/>
    <path d="M20.5 3.5 16.2 12.4"/>
    <path d="M16.2 12.4 17.6 15.6c.5 1.4-.5 2.8-2 2.8h-3.4c-1.7 0-2.9-1.5-2.3-3.1l.9-2.4c.5-1.3 1.8-2 3.2-1.7l2.2 1.2Z"/>
    <path class="club-sub" d="M2.5 20.6c3-1.6 6-1.6 9.2 0 3.2 1.5 6.2 1.5 9.8-.2"/>
  `,
  // Putter: Plumber's-neck flat rectangular blade + rolling golf ball + putting green cup & mini flagstick
  pt: `
    <path class="club-accent" d="M4.4 19.2V8.2l4.2 1.9-4.2 1.9"/>
    <circle class="club-accent" cx="9.2" cy="17.2" r="1.65"/>
    <path d="M19 3.5v9.8l-1.5 1.7"/>
    <rect x="12.6" y="15" width="8" height="4.2" rx="1.6"/>
    <path class="club-accent" d="M16.4 15v1.6"/>
    <path class="club-sub" d="M2.2 19.4h1v1.8h2.4v-1.8h16.2"/>
  `,
};

function getForgedClubSvg(clubId) {
  const inner = LUCIDE_CLUB_SHAPES[clubId] || LUCIDE_CLUB_SHAPES["7i"];
  return `<svg class="lucide-club" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}

// ============================================================================
// PERSISTENT 27-HOLE STATE + REAL SHOT LOG + LIVE KAENG KRACHAN WEATHER
// ============================================================================
const isTouchMobile =
  window.matchMedia("(pointer: coarse)").matches ||
  /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

function loadJson(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key) || "null") ?? fallback; } catch { return fallback; }
}
function saveJson(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
}

const urlInfo = parseChallengeFromUrl();
let lang = "th";
let scoreMap = loadJson(STORAGE_KEY, {});
let shotLog = loadJson(SHOT_LOG_KEY, []); // [{ holeId, outcome: 'fw'|'left'|'right', carryYds }]
let rankBoard = loadJson(RANK_BOARD_KEY, []); // [{ id, name, diff, holes, totalHoles, course, kind: 'saved'|'challenger', ts }]
let playerName = loadJson(PLAYER_NAME_KEY, "") || "";
let rankFilterCourse = "ALL";

// Auto-register incoming friend challenge into local Rank standings so players can truly race against them!
if (urlInfo.challenger) {
  const ch = urlInfo.challenger;
  const chId = `ch-${ch.name.toLowerCase()}-${ch.holeId}`;
  const exists = rankBoard.find((r) => r.id === chId);
  if (!exists) {
    rankBoard.push({
      id: chId,
      name: ch.name,
      diff: ch.score,
      holes: 1,
      totalHoles: 27,
      course: "ALL",
      kind: "challenger",
      note: ch.holeId,
      ts: Date.now(),
    });
    saveJson(RANK_BOARD_KEY, rankBoard);
  }
}

// ============================================================================
// REAL-TIME KAENG KRACHAN WEATHER TELEMETRY (OPEN-METEO @ 12.8823°N, 99.7564°E)
// Zero fake values or artificial wind clamping — auto-refreshes every 5 minutes
// ============================================================================
const WEATHER_CACHE_KEY = "kkcc_weather_cache_v1";
const WEATHER_REFRESH_MS = 5 * 60 * 1000;
const KAENG_KRACHAN_WEATHER_URL =
  "https://api.open-meteo.com/v1/forecast?latitude=12.8823&longitude=99.7564" +
  "&current=temperature_2m,apparent_temperature,relative_humidity_2m,is_day,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,wind_gusts_10m" +
  "&hourly=temperature_2m,precipitation_probability,wind_speed_10m,weather_code" +
  "&wind_speed_unit=mph&timezone=Asia%2FBangkok&forecast_hours=6";

const liveWeather = {
  status: "sync", // "sync" | "live" | "offline"
  tempC: null,
  feelsC: null,
  humidPct: null,
  windMph: null,
  gustMph: null,
  windFromDeg: null, // Meteorological bearing FROM which wind blows (0=N, 90=E, 180=S, 270=W)
  weatherCode: null,
  isDay: 1,
  precipMm: 0,
  cloudPct: null,
  rainProbPct: null,
  obsTime: "",
  hourly: [],
  fetchedAt: 0,
};

// Official Thai Meteorological Department (กรมอุตุนิยมวิทยา) standard sky & weather nomenclature
function decodeWmoWeather(code, isDay = 1) {
  const c = typeof code === "number" ? code : -1;
  if (c === 0) return { th: "ท้องฟ้าโปร่ง", en: isDay ? "Clear Sky" : "Clear Night", icon: isDay ? "sun" : "moon" };
  if (c === 1) return { th: "ท้องฟ้าแจ่มใส", en: "Mainly Clear", icon: isDay ? "sun" : "moon" };
  if (c === 2) return { th: "มีเมฆบางส่วน", en: "Partly Cloudy", icon: "partly" };
  if (c === 3) return { th: "มีเมฆมาก", en: "Overcast", icon: "cloud" };
  if (c === 45 || c === 48) return { th: "มีหมอก", en: "Foggy", icon: "fog" };
  if (c >= 51 && c <= 55) return { th: "ฝนละออง", en: "Drizzle", icon: "rain" };
  if (c >= 56 && c <= 57) return { th: "ฝนละอองเย็นจัด", en: "Freezing Drizzle", icon: "rain" };
  if (c === 61) return { th: "ฝนตกเล็กน้อย", en: "Light Rain", icon: "rain" };
  if (c === 63) return { th: "ฝนตกปานกลาง", en: "Moderate Rain", icon: "rain" };
  if (c === 65) return { th: "ฝนตกหนัก", en: "Heavy Rain", icon: "rain" };
  if (c >= 66 && c <= 67) return { th: "ฝนเย็นจัด", en: "Freezing Rain", icon: "rain" };
  if (c >= 80 && c <= 81) return { th: "ฝนตกเป็นแห่งๆ", en: "Rain Showers", icon: "rain" };
  if (c === 82) return { th: "ฝนตกหนักมาก", en: "Heavy Showers", icon: "rain" };
  if (c === 95) return { th: "มีฝนฟ้าคะนอง", en: "Thunderstorm", icon: "storm" };
  if (c >= 96) return { th: "พายุฝนฟ้าคะนอง", en: "Severe Storm", icon: "storm" };
  return { th: "กำลังตรวจวัด", en: "Observing", icon: "partly" };
}

function getWeatherIconSvg(icon) {
  if (icon === "sun") {
    return `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M2 12h2.5M19.5 12H22M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></svg>`;
  }
  if (icon === "moon") {
    return `<svg viewBox="0 0 24 24"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>`;
  }
  if (icon === "partly") {
    return `<svg viewBox="0 0 24 24"><path d="M12 3v2M5.6 5.6l1.4 1.4M3 12h2M18.4 5.6 17 7"/><path d="M8.5 11a3.5 3.5 0 0 1 6.7-1.4"/><path d="M18 19H8.5a4 4 0 0 1-.4-8 4.8 4.8 0 0 1 9.2 1.2A3.4 3.4 0 0 1 18 19z"/></svg>`;
  }
  if (icon === "cloud") {
    return `<svg viewBox="0 0 24 24"><path d="M17.5 19H7a4.5 4.5 0 0 1-.4-9 6 6 0 0 1 11.6 1.5A3.8 3.8 0 0 1 17.5 19z"/></svg>`;
  }
  if (icon === "fog") {
    return `<svg viewBox="0 0 24 24"><path d="M4 10h16M3 14h18M6 18h12M7 6h10"/></svg>`;
  }
  if (icon === "storm") {
    return `<svg viewBox="0 0 24 24"><path d="M18 14.5A3.5 3.5 0 0 0 17 8h-1.2A5.5 5.5 0 1 0 5.5 13"/><path d="m13 12-3 5h4l-2 5"/></svg>`;
  }
  return `<svg viewBox="0 0 24 24"><path d="M18 14.2A3.8 3.8 0 0 0 17 7h-1.2A5.8 5.8 0 1 0 5 13.4"/><path d="M8 16v3M12 17v4M16 16v3"/></svg>`;
}

// Convert meteorological FROM-bearing (Open-Meteo) into hole-local wind blow angle (0°=Tailwind along -Z, 180°=Headwind, +90°=L-to-R)
function computeHoleLocalWindDeg(hole, windFromDeg) {
  if (typeof windFromDeg !== "number") return 0;
  const windToDeg = (windFromDeg + 180) % 360;
  const holeBearing = typeof hole?.bearingDeg === "number" ? hole.bearingDeg : 0;
  return ((windToDeg - holeBearing) % 360 + 360) % 360;
}

function syncHoleWindFromLiveWeather() {
  if (typeof mp !== "undefined" && mp?.inRoom && Number.isFinite(mp.room?.windMph)) {
    windMph = mp.room.windMph;
    windAngleDeg = mp.room.windAngleDeg ?? 0;
    return;
  }
  if (liveWeather.windMph === null) return;
  windMph = liveWeather.windMph;
  windAngleDeg = computeHoleLocalWindDeg(getHole(), liveWeather.windFromDeg);
}

function applyOpenMeteoPayload(data, isLive = true) {
  const cur = data?.current;
  if (!cur) return false;
  if (typeof cur.temperature_2m === "number") liveWeather.tempC = Math.round(cur.temperature_2m * 10) / 10;
  if (typeof cur.apparent_temperature === "number") liveWeather.feelsC = Math.round(cur.apparent_temperature * 10) / 10;
  if (typeof cur.relative_humidity_2m === "number") liveWeather.humidPct = Math.round(cur.relative_humidity_2m);
  if (typeof cur.wind_speed_10m === "number") liveWeather.windMph = Math.max(0, Math.round(cur.wind_speed_10m * 10) / 10);
  if (typeof cur.wind_gusts_10m === "number") liveWeather.gustMph = Math.max(0, Math.round(cur.wind_gusts_10m * 10) / 10);
  if (typeof cur.wind_direction_10m === "number") liveWeather.windFromDeg = Math.round(((cur.wind_direction_10m % 360) + 360) % 360);
  if (typeof cur.weather_code === "number") liveWeather.weatherCode = cur.weather_code;
  if (typeof cur.is_day === "number") liveWeather.isDay = cur.is_day;
  if (typeof cur.precipitation === "number") liveWeather.precipMm = Math.round(cur.precipitation * 10) / 10;
  if (typeof cur.cloud_cover === "number") liveWeather.cloudPct = Math.round(cur.cloud_cover);
  liveWeather.obsTime = typeof cur.time === "string" && cur.time.includes("T") ? cur.time.slice(11, 16) : "";

  const h = data?.hourly;
  const slots = [];
  if (h && Array.isArray(h.time)) {
    const curHourPrefix = typeof cur.time === "string" ? cur.time.slice(0, 13) : "";
    let startIdx = h.time.findIndex((ts) => typeof ts === "string" && ts.slice(0, 13) > curHourPrefix);
    if (startIdx < 0) startIdx = Math.min(1, h.time.length);
    // Current hour rain probability (index 0 or matching curHourPrefix)
    const nowIdx = Math.max(0, h.time.findIndex((ts) => typeof ts === "string" && ts.slice(0, 13) === curHourPrefix));
    const curProb = h.precipitation_probability?.[nowIdx];
    const nextProbs = h.precipitation_probability?.slice(nowIdx, nowIdx + 4).filter((v) => typeof v === "number") || [];
    liveWeather.rainProbPct = typeof curProb === "number"
      ? Math.round(Math.max(curProb, ...(nextProbs.length ? [nextProbs[0]] : [0])))
      : null;

    for (let i = startIdx; i < Math.min(startIdx + 4, h.time.length); i++) {
      slots.push({
        hour: h.time[i].slice(11, 16),
        tempC: typeof h.temperature_2m?.[i] === "number" ? Math.round(h.temperature_2m[i]) : null,
        windMph: typeof h.wind_speed_10m?.[i] === "number" ? Math.round(h.wind_speed_10m[i]) : null,
        rainPct: typeof h.precipitation_probability?.[i] === "number" ? Math.round(h.precipitation_probability[i]) : 0,
        code: typeof h.weather_code?.[i] === "number" ? h.weather_code[i] : cur.weather_code,
      });
    }
  }
  liveWeather.hourly = slots;
  liveWeather.status = isLive ? "live" : "offline";
  liveWeather.fetchedAt = Date.now();
  return true;
}

async function fetchKaengKrachanWeather(manual = false) {
  if (liveWeather.status !== "live" && !manual) liveWeather.status = "sync";
  try {
    const res = await fetch(KAENG_KRACHAN_WEATHER_URL, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!applyOpenMeteoPayload(data, true)) throw new Error("Empty payload");
    saveJson(WEATHER_CACHE_KEY, { data, savedAt: Date.now() });
    if (physics.state === "idle") {
      if (typeof mp !== "undefined" && mp?.inRoom && mp.isHost) {
        const hole = getHole();
        const nextMph = liveWeather.windMph ?? 0;
        const nextDeg = computeHoleLocalWindDeg(hole, liveWeather.windFromDeg);
        mp.sendAction("sync_wind", { windMph: nextMph, windAngleDeg: nextDeg });
      }
      syncHoleWindFromLiveWeather();
    }
    renderHUD();
  } catch {
    // Honest offline disclosure: only use last real observation if cached; never fabricate live values
    const cached = loadJson(WEATHER_CACHE_KEY, null);
    if (cached?.data && liveWeather.tempC === null) {
      applyOpenMeteoPayload(cached.data, false);
      if (physics.state === "idle") syncHoleWindFromLiveWeather();
    } else if (liveWeather.status !== "live") {
      liveWeather.status = "offline";
    }
    renderHUD();
  }
}

let currentHoleIdx = urlInfo.holeId
  ? HOLES_27.findIndex((h) => h.id === urlInfo.holeId)
  : 2; // Open directly on Signature Hole C3 (Jack Nicklaus Par 5 · 538y)
if (currentHoleIdx < 0) currentHoleIdx = 2;

// Spatial camera modes:
//   "drone" = Main Home / Tactics Broadcast Dashboard (with weather/telemetry rails & Enter Course CTA)
//   "green" = Aerial Green Complex & Approach Focus View
//   "sling" = In-Game Behind-the-Ball Playable Pull-Back Sling Mode
//   "aim"   = In-Game Elevated Target Dragging Mode
//   "scout" = In-Game Overhead Drone Camera (stays inside active round without exiting to Home!)
//   "flight"= In-Game Ball-Locked Live Shot Flight Camera
let camMode = "drone";
let droneOrbitOffset = 0; // Interactive orbit angle around hole in Drone view (right-drag / Shift+drag)
let droneZoomScale = 1.0; // Interactive aerial zoom multiplier (0.22 .. 1.65)
let dronePanX = 0; // Interactive horizontal pan offset in Drone / Scout / Green view
let dronePanZ = 0;
let playZoomScale = 1.0;  // Interactive Play / Aim / Putting zoom multiplier (0.52 .. 1.85)

let strokesOnHole = 0;
let selectedClubId = "dr";
let windMph = 0;
let windAngleDeg = 0;
let spinAdjust = 0; // -1 (Backspin) .. +1 (Topspin)
let targetPos = new THREE.Vector3();
let liveCurlRatio = 0;
let liveAimOffsetRad = 0;
let livePullPower = 1.0;
let lastShotErr = 0;
let isHoledOut = false;
let latestSnapshotDataUrl = null;
let calloutTimer = null;

const audio = new GolfAudio();
const physics = new GolfPhysicsEngine(audio);

// ============================================================================
// THREE.JS RENDERER, GOLDEN-HOUR AERIAL LIGHTING, BALL & TRACER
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
  window.innerWidth < 768 ? 50 : 42,
  window.innerWidth / window.innerHeight,
  0.2,
  1400
);

// Balanced late-afternoon aerial sunlight (rich emerald highlights + deep forest shadow contrast)
const hemiLight = new THREE.HemisphereLight(0xcbe4f5, 0x1b341e, 1.05);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff1d0, 2.55);
sunLight.castShadow = true;
const sRes = isTouchMobile ? 1024 : 2048;
sunLight.shadow.mapSize.set(sRes, sRes);
sunLight.shadow.camera.left = -260;
sunLight.shadow.camera.right = 260;
sunLight.shadow.camera.top = 310;
sunLight.shadow.camera.bottom = -310;
sunLight.shadow.camera.near = 20;
sunLight.shadow.camera.far = 750;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight);

// Realistic 332-Dimple Tour Urethane Golf Ball + Soft Contact Shadow + Slim Wooden Tee Peg
const selfBallMaps = createGolfBallMaps("#1d2c21", { isPeer: false });
const ballMesh = new THREE.Mesh(
  new THREE.SphereGeometry(BALL_RADIUS, 32, 24),
  new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: selfBallMaps?.map || null,
    bumpMap: selfBallMaps?.bumpMap || null,
    bumpScale: 0.022,
    roughnessMap: selfBallMaps?.roughnessMap || null,
    roughness: selfBallMaps ? 1.0 : 0.40,
    metalness: 0.0,
  })
);
ballMesh.castShadow = true;
ballMesh.renderOrder = 2;
scene.add(ballMesh);

const ballShadowGeo = new THREE.CircleGeometry(BALL_RADIUS * 1.48, 22);
ballShadowGeo.rotateX(-Math.PI * 0.5);
const ballShadowMat = new THREE.MeshBasicMaterial({
  color: 0x040d06,
  map: createSoftShadowTexture(),
  transparent: true,
  opacity: 0.50,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -1,
});
const ballShadow = new THREE.Mesh(ballShadowGeo, ballShadowMat);
ballShadow.renderOrder = 1;
scene.add(ballShadow);

const teePeg = new THREE.Mesh(
  new THREE.CylinderGeometry(0.017, 0.007, 0.095, 10),
  new THREE.MeshStandardMaterial({ color: 0xe6c884, roughness: 0.68 })
);
scene.add(teePeg);

const upAxis = new THREE.Vector3(0, 1, 0);
const ballRollAxis = new THREE.Vector3();
let lastBallVisX = null;
let lastBallVisZ = null;
function syncBallVisual(dt = 0.016) {
  if (!activeWorld) return;
  const px = physics.pos.x;
  const pz = physics.pos.z;
  const groundY = activeWorld.getExactMeshY(px, pz);

  const isPlayCam = camMode === "sling" || camMode === "aim" || camMode === "scout" || camMode === "flight";
  const spectatingPeer = typeof mp !== "undefined" && mp?.inRoom && isPlayCam && !mp.isMyTurn;

  if (physics.state === "holed" || physics.state === "water" || spectatingPeer) {
    ballMesh.visible = false;
    ballShadow.visible = false;
    teePeg.visible = false;
    lastBallVisX = null;
    lastBallVisZ = null;
    return;
  }

  teePeg.visible = strokesOnHole === 0 && physics.state === "idle";
  ballMesh.visible = true;
  const rawAlt = Math.max(0, physics.pos.y - (groundY + BALL_RADIUS));
  // Strict real USGA golf-ball scale on tee/fairway/green; gentle airborne visibility assist only in high flight!
  let visScale = 1.0;
  if (camMode === "flight" && rawAlt > 0.55) {
    const camDist = camera.position.distanceTo(physics.pos);
    const targetScale = THREE.MathUtils.clamp(1.0 + (camDist - 6.0) * 0.10, 1.0, 2.65);
    const airBlend = THREE.MathUtils.clamp((rawAlt - 0.55) / 1.6, 0, 1);
    visScale = 1.0 + (targetScale - 1.0) * airBlend;
  }
  ballMesh.scale.setScalar(visScale);

  const visR = BALL_RADIUS * visScale;
  const teeLift = teePeg.visible ? 0.036 : 0.0;
  const supportY = activeWorld.getBallSupportY(px, pz, visR) + teeLift;
  const visY = Math.max(physics.pos.y + teeLift + (visR - BALL_RADIUS), supportY);
  ballMesh.position.set(px, visY, pz);

  // Authentic physical roll rotation (dimples & Tour alignment stripe tumble naturally along velocity!)
  if (teePeg.visible) {
    // On the tee, line the Tour sightline cleanly over the top crown pointing down the target fairway!
    ballMesh.rotation.order = "YXZ";
    ballMesh.rotation.set(0, -getAimYaw(), Math.PI * 0.5);
    lastBallVisX = px;
    lastBallVisZ = pz;
  } else {
    if (lastBallVisX !== null && lastBallVisZ !== null) {
      const dx = px - lastBallVisX;
      const dz = pz - lastBallVisZ;
      const moveDist = Math.hypot(dx, dz);
      if (moveDist > 0.0003 && moveDist < 12) {
        ballRollAxis.set(dz / moveDist, 0, -dx / moveDist);
        const isAir = physics.state === "flying" && rawAlt > 0.12;
        const spinAng = isAir ? -Math.min(dt, 0.05) * 14.0 : (moveDist / BALL_RADIUS);
        ballMesh.rotateOnWorldAxis(ballRollAxis, spinAng);
      }
    }
    lastBallVisX = px;
    lastBallVisZ = pz;
  }

  const alt = Math.max(0, visY - supportY);
  ballShadow.visible = alt < 24 && camMode !== "drone" && camMode !== "green";
  if (ballShadow.visible) {
    const triN = activeWorld.getExactMeshNormal(px, pz);
    ballShadow.position.set(px, groundY + 0.008, pz);
    ballShadow.quaternion.setFromUnitVectors(upAxis, triN);
    ballShadow.scale.setScalar(Math.max(0.45, 1.0 - alt * 0.04));
    ballShadowMat.opacity = Math.max(0.06, 0.50 - alt * 0.026);
  }
}

// Luminous Volt Ball Guide Arc (visible during Sling / Aim play mode)
// frustumCulled = false prevents Three.js from culling the dynamic arc using a stale tee-box bounding sphere on Shot 2+!
const guideGeo = new THREE.BufferGeometry();
const guideMat = new THREE.LineBasicMaterial({ color: 0xd2fa28, transparent: true, opacity: 0.94 });
const guideLine = new THREE.Line(guideGeo, guideMat);
guideLine.frustumCulled = false;
guideLine.renderOrder = 12;
scene.add(guideLine);

// Broadcast Volt Shot Tracer Ribbon + Luminous Comet Trail Beads
const tracerGeo = new THREE.BufferGeometry();
const tracerMat = new THREE.LineBasicMaterial({ color: 0xd2fa28, transparent: true, opacity: 0.96 });
const tracerLine = new THREE.Line(tracerGeo, tracerMat);
tracerLine.frustumCulled = false;
tracerLine.renderOrder = 12;
scene.add(tracerLine);

const TRAIL_DOT_COUNT = 22;
const trailDotGeo = new THREE.SphereGeometry(0.075, 7, 7);
const trailDots = [];
for (let i = 0; i < TRAIL_DOT_COUNT; i++) {
  const frac = (i + 1) / TRAIL_DOT_COUNT;
  const mat = new THREE.MeshBasicMaterial({
    color: frac > 0.72 ? 0xf6ffbe : 0xd2fa28,
    transparent: true,
    opacity: 0.12 + frac * 0.62,
    depthWrite: false,
  });
  const m = new THREE.Mesh(trailDotGeo, mat);
  m.visible = false;
  scene.add(m);
  trailDots.push(m);
}

function clearShotVisuals() {
  tracerGeo.setFromPoints([]);
  updateFlightComet([]);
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
    const dot = trailDots[i];
    dot.visible = true;
    dot.position.copy(pts[idx]);
    dot.scale.setScalar(0.24 + frac * 0.86);
  }
}

// Splash / Sand / Leaf Foliage / Hardwood Bark Burst Particles
const particles = [];
const particleGeo = new THREE.SphereGeometry(0.15, 6, 6);
function spawnBurst(kind, origin) {
  const color =
    kind === "water" ? 0xd9f7ff :
    kind === "leaves" ? 0x45a33a :
    kind === "wood" ? 0xc8a172 : 0xe9dec2;
  const count = kind === "water" ? 26 : kind === "leaves" ? 24 : kind === "wood" ? 14 : 18;
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.92,
  });
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(particleGeo, mat);
    m.position.copy(origin);
    if (kind === "leaves") m.scale.set(1.5, 0.35, 1.1);
    else if (kind === "wood") m.scale.set(0.85, 0.85, 1.45);
    const a = Math.random() * Math.PI * 2;
    const spd = kind === "leaves" ? (1.2 + Math.random() * 3.2) : (2.0 + Math.random() * 4.6);
    const vy = kind === "leaves" ? (0.4 + Math.random() * 2.4) : (3.0 + Math.random() * 4.5);
    const grav = kind === "leaves" ? 3.2 : 9.81;
    const life = kind === "leaves" ? 1.15 : 0.85;
    scene.add(m);
    particles.push({ mesh: m, vx: Math.cos(a) * spd, vy, vz: Math.sin(a) * spd, grav, life, mat });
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

// Compass & relative wind helpers (100% synced to physics wind vector!)
function getCompassLabel(deg) {
  const dirsEn = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const dirsTh = ["เหนือ", "NE", "ตะวันออก", "SE", "ใต้", "SW", "ตะวันตก", "NW"];
  const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return lang === "th" ? dirsTh[idx] : dirsEn[idx];
}

function getRelativeWindInfo() {
  const aimDeg = THREE.MathUtils.radToDeg(getAimYaw());
  let diff = ((windAngleDeg - aimDeg) % 360 + 540) % 360 - 180; // -180..+180 (0 = Tailwind, ±180 = Headwind, +90 = Left-to-Right)
  const rad = THREE.MathUtils.degToRad(diff);
  const along = Math.cos(rad) * windMph; // >0 tailwind, <0 headwind
  const cross = Math.sin(rad) * windMph; // >0 blows right, <0 blows left
  let label;
  if (Math.abs(along) > Math.abs(cross) * 1.15) {
    label = along > 0
      ? (lang === "th" ? "ลมส่งหลัง" : "Tailwind")
      : (lang === "th" ? "ลมต้านหน้า" : "Headwind");
  } else {
    label = cross > 0
      ? (lang === "th" ? "ลมขวางขวา" : "Crosswind Right")
      : (lang === "th" ? "ลมขวางซ้าย" : "Crosswind Left");
  }
  return { along, cross, label };
}

// ============================================================================
// PULL-BACK THUMB SLING WIDGET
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
    lastShotErr = needleErr;
    fireGolfShot(power, curl, finalOffset, needleErr, tag, isPerfect);
  },
});

// ============================================================================
// SPIN SLIDER (REAL PHYSICS + BALL GUIDE + LIVE TOTAL CARRY ESTIMATE!)
// ============================================================================
const spinRangeEl = document.getElementById("spin-range");
const spinValEl = document.getElementById("spin-val");
spinRangeEl.addEventListener("input", () => {
  const bars = Number(spinRangeEl.value) || 0;
  spinAdjust = bars / 5;
  spinValEl.textContent = bars > 0 ? `+${bars}` : String(bars);
  updateBallGuide();
  renderHUD();
});

// ============================================================================
// MODE MANAGEMENT (TACTICS DRONE / GREEN / PLAY SLING / AIM / FLIGHT)
// ============================================================================
function setMode(nextMode) {
  const isActivelyMoving = physics.state === "flying" || physics.state === "rolling";
  if (isActivelyMoving && nextMode !== "flight") return;
  camMode = nextMode;
  document.body.dataset.mode = camMode;

  const isPlayFlow = camMode === "sling" || camMode === "aim" || camMode === "scout" || camMode === "flight";
  if (activeWorld && activeWorld.arOverlay) {
    activeWorld.arOverlay.visible = !isPlayFlow;
  }

  document.getElementById("nav-tactics").classList.toggle("active", !isPlayFlow);

  // Close mobile telemetry sheet & club drawer cleanly when entering play
  if (isPlayFlow) {
    document.getElementById("telemetry-drawer").classList.remove("sheet-open");
    document.getElementById("club-drawer").classList.add("is-hidden");
  }

  if (camMode !== "flight") {
    clearShotVisuals();
  }

  syncSlingConfig();
  updateBallGuide();
  if (typeof mp !== "undefined" && mp?.inRoom) renderMultiplayerUI();
  renderHUD();
}

function syncSlingConfig() {
  const club = getClub();
  const inMp = typeof mp !== "undefined" && mp?.inRoom;
  const myTurn = !inMp || mp.isMyTurn;
  const holeSummaryOpen = Boolean(inMp && mp.holeSummaryOpen);
  const showSling = camMode === "sling" && !isHoledOut && physics.state === "idle" && myTurn && !holeSummaryOpen;
  const showReturnShot = (camMode === "aim" || camMode === "scout") && !isHoledOut && physics.state === "idle" && myTurn && !holeSummaryOpen;
  const stage = document.getElementById("sling-stage");
  stage.classList.toggle("is-hidden", !(showSling || showReturnShot));
  document.getElementById("sling-canvas").classList.toggle("is-hidden", !showSling);
  sling.setConfig({
    enabled: showSling,
    isPutter: !!club.isPutter,
    needleSpeed: club.needleSpd || 1.1,
  });
  document.getElementById("btn-take-shot").classList.toggle("is-hidden", !showReturnShot);
  document.getElementById("btn-back-drone").classList.toggle("active", camMode === "scout");
  document.getElementById("btn-cam-toggle").classList.toggle("active", camMode === "aim");
  document.getElementById("btn-retry").classList.toggle("is-hidden", inMp);
}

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
    // Advance strictly forward along the hole's fairway centerline polyline (never backward toward Tee on Shot 2+!)
    const wps = hole.waypoints;
    let bestSeg = 0;
    let bestT = 0;
    let bestD2 = Infinity;
    for (let i = 0; i < wps.length - 1; i++) {
      const a = wps[i], b = wps[i + 1];
      const dx = b.x - a.x, dz = b.z - a.z;
      const len2 = dx * dx + dz * dz || 1;
      const t = THREE.MathUtils.clamp(((from.x - a.x) * dx + (from.z - a.z) * dz) / len2, 0, 1);
      const px = a.x + dx * t, pz = a.z + dz * t;
      const d2 = (from.x - px) ** 2 + (from.z - pz) ** 2;
      if (d2 < bestD2) { bestD2 = d2; bestSeg = i; bestT = t; }
    }

    let rem = Math.min(235, distToPinM - 15);
    let tx = hole.pin.x;
    let tz = hole.pin.z;
    for (let i = bestSeg; i < wps.length - 1; i++) {
      const a = wps[i], b = wps[i + 1];
      const t0 = i === bestSeg ? bestT : 0;
      const sx = a.x + (b.x - a.x) * t0;
      const sz = a.z + (b.z - a.z) * t0;
      const segRem = Math.hypot(b.x - sx, b.z - sz);
      if (segRem >= rem && segRem > 0.01) {
        const u = rem / segRem;
        tx = sx + (b.x - sx) * u;
        tz = sz + (b.z - sz) * u;
        rem = 0;
        break;
      }
      rem -= segRem;
    }
    targetPos.set(tx, sampleTerrain(hole, tx, tz).y, tz);
    selectedClubId = pickSmartClubForDistance(Math.hypot(tx - from.x, tz - from.z) * YARDS_PER_M, surf);
  }
}

function loadHole(idx, targetMode = "drone", opts = {}) {
  const fromSync = Boolean(opts.fromSync);
  currentHoleIdx = ((idx % HOLES_27.length) + HOLES_27.length) % HOLES_27.length;
  const hole = getHole();

  if (activeWorld) activeWorld.dispose();
  activeWorld = buildCourseWorld(scene, hole, isTouchMobile);

  // Late-afternoon directional sun angle that sculpts realistic tree shadows across the fairway
  sunLight.color.setHex(0xfff0cc);
  sunLight.position.set(145, 96, -85);

  if (mp?.inRoom && !fromSync && mp.isHost && liveWeather.windMph !== null) {
    // Host computes live wind for the new hole, then pushes it so all friends play identical fair wind
    windMph = liveWeather.windMph;
    windAngleDeg = computeHoleLocalWindDeg(hole, liveWeather.windFromDeg);
  } else if (mp?.inRoom && Number.isFinite(mp.room?.windMph)) {
    windMph = mp.room.windMph;
    windAngleDeg = mp.room.windAngleDeg ?? 0;
  } else if (liveWeather.windMph !== null) {
    syncHoleWindFromLiveWeather();
  } else {
    windMph = 0;
    windAngleDeg = 0;
  }

  strokesOnHole = 0;
  spinAdjust = 0;
  spinRangeEl.value = "0";
  spinValEl.textContent = "0";
  isHoledOut = false;
  droneOrbitOffset = 0;
  droneZoomScale = 1.0;
  dronePanX = 0;
  dronePanZ = 0;
  playZoomScale = 1.0;
  liveCurlRatio = 0;
  livePullPower = 1.0;

  physics.placeBall(hole, hole.tee.x, hole.tee.z);
  const exactTeeY = activeWorld.getExactMeshY(hole.tee.x, hole.tee.z);
  teePeg.position.set(hole.tee.x, exactTeeY + 0.018, hole.tee.z);
  teePeg.visible = true;
  lastBallVisX = null;
  lastBallVisZ = null;
  syncBallVisual(0.016);
  tracerGeo.setFromPoints([]);
  updateFlightComet([]);
  placeSmartTarget(hole);

  document.getElementById("holed-bar").classList.add("is-hidden");
  document.getElementById("club-drawer").classList.add("is-hidden");
  hideCallout();

  if (typeof remoteGolfers !== "undefined" && remoteGolfers) {
    remoteGolfers.clearAllTrails();
    if (mp?.inRoom) remoteGolfers.syncRoomPlayers(mp.room, mp.playerId, hole);
  }

  if (mp?.inRoom && !fromSync) {
    if (mp.isHost) {
      if (mp.room) {
        mp.room.holeId = hole.id;
        mp.room.holeSummaryOpen = false;
      }
      mp.sendAction("change_hole", {
        holeId: hole.id,
        windMph,
        windAngleDeg,
        targetMode,
      });
    } else if (opts.isRetry) {
      mp.sendAction("reset_hole", {
        ball: { x: physics.pos.x, y: physics.pos.y, z: physics.pos.z },
      });
    }
  }

  setMode(targetMode);
  snapCamera(true);
}

const WORLD_UP = new THREE.Vector3(0, 1, 0);
const aimLandingPos = new THREE.Vector3();

function computeShotBasePower(distToTargetM, maxClubM, deltaY = 0) {
  const effDistM = Math.max(4, distToTargetM + deltaY * 0.9);
  return Math.min(1.0, Math.max(0.06, effDistM / Math.max(10, maxClubM)));
}

function updateBallGuide() {
  const notMyTurn = typeof mp !== "undefined" && mp?.inRoom && !mp.isMyTurn;
  if (physics.state !== "idle" || isHoledOut || !activeWorld || camMode === "drone" || camMode === "green" || notMyTurn) {
    guideLine.visible = false;
    if (activeWorld) {
      activeWorld.bullseye.visible = false;
      activeWorld.slopeGrid.visible = false;
    }
    return;
  }

  const hole = getHole();
  const lie = sampleTerrain(hole, physics.pos.x, physics.pos.z).surface;
  if (lie === "green" && selectedClubId !== "pt") {
    selectedClubId = "pt";
    syncSlingConfig();
  }
  const club = getClub();
  activeWorld.slopeGrid.visible = lie === "green" || (lie === "fringe" && club.isPutter);

  // Putting mode: keep the green completely clean (NO long guide line, read slope via green grid)
  if (club.isPutter) {
    guideLine.visible = false;
    activeWorld.bullseye.visible = false;
    aimLandingPos.copy(targetPos);
    return;
  }

  const distToTargetM = Math.hypot(targetPos.x - physics.pos.x, targetPos.z - physics.pos.z);
  const maxClubM = club.carryYds * M_PER_YARD;
  const dY = targetPos.y - physics.pos.y;
  const basePower = computeShotBasePower(distToTargetM, maxClubM, dY);

  const sim = simulateBallGuide(
    hole,
    physics.pos,
    club,
    getAimYaw() + liveAimOffsetRad,
    basePower * livePullPower,
    liveCurlRatio,
    lie,
    spinAdjust,
    null
  );

  for (const pt of sim.points) {
    const gy = activeWorld.getExactMeshY(pt.x, pt.z) + 0.14;
    if (pt.y < gy) pt.y = gy;
  }

  guideGeo.setFromPoints(sim.points);
  guideGeo.computeBoundingSphere();
  guideMat.color.setHex(0xd2fa28);
  guideLine.visible = sim.points.length >= 2;

  // AIM Bullseye sits DEAD CENTER at the exact touchdown coordinate where the flight arc lands!
  const lx = sim.landingPos.x;
  const lz = sim.landingPos.z;
  const lSamp = sampleTerrain(hole, lx, lz);
  const ly = activeWorld.getExactMeshY(lx, lz);
  const bullY = lSamp.surface === "water" && lSamp.waterY !== null ? Math.max(ly, lSamp.waterY) : ly;
  aimLandingPos.set(lx, bullY, lz);
  activeWorld.bullseye.position.set(lx, bullY + 0.16, lz);
  if (lSamp.surface === "water") {
    activeWorld.bullseye.quaternion.identity();
  } else {
    const nrm = activeWorld.getExactMeshNormal(lx, lz);
    activeWorld.bullseye.quaternion.setFromUnitVectors(WORLD_UP, nrm);
  }
  activeWorld.bullseye.visible = true;
}

// ============================================================================
// SHOT EXECUTION & REAL SHOT DISPERSION RECORDING
// ============================================================================
function fireGolfShot(pullPower, curlRatio, aimOffsetRad, needleErr, tag, isPerfect) {
  if (typeof mp !== "undefined" && mp?.inRoom && !mp.isMyTurn) return;
  const hole = getHole();
  const lie = sampleTerrain(hole, physics.pos.x, physics.pos.z).surface;
  if (lie === "green" && selectedClubId !== "pt") selectedClubId = "pt";
  const club = getClub();
  const distToTargetM = Math.hypot(targetPos.x - physics.pos.x, targetPos.z - physics.pos.z);
  const maxClubM = club.carryYds * M_PER_YARD;

  const puttBaseSpeed = club.isPutter ? computePuttBaseSpeed(hole, physics.pos, targetPos, lie) : null;
  const basePower = club.isPutter
    ? 1.0
    : computeShotBasePower(distToTargetM, maxClubM, targetPos.y - physics.pos.y);

  strokesOnHole += 1;
  const launchYaw = getAimYaw() + aimOffsetRad;
  flightDir.set(Math.sin(launchYaw), 0, -Math.cos(launchYaw)).normalize();
  teePeg.visible = false;
  document.getElementById("club-drawer").classList.add("is-hidden");
  tracerGeo.setFromPoints([]);
  updateFlightComet([]);

  setMode("flight");

  const t = I18N[lang];
  const tagTxt =
    tag === "perfect" ? t.perfectShot : tag === "greatLeft" ? t.greatLeft : tag === "greatRight" ? t.greatRight : t.goodShot;
  const curlTxt = Math.abs(curlRatio) > 0.18 ? (curlRatio < 0 ? " · FADE" : " · DRAW") : "";
  showCallout(tagTxt, `${club.name}${curlTxt}`, 1800);

  const launchStartX = physics.pos.x;
  const launchStartY = physics.pos.y;
  const launchStartZ = physics.pos.z;
  const shotPower = basePower * pullPower;
  physics.launch(hole, club, launchYaw, shotPower, curlRatio, needleErr, lie, isPerfect, spinAdjust, puttBaseSpeed);
  if (mp?.inRoom) {
    mp.sendAction("shot_start", {
      holeId: hole.id,
      strokes: strokesOnHole,
      clubId: club.id,
      clubName: club.name,
      ball: { x: launchStartX, y: launchStartY, z: launchStartZ },
      launch: {
        x: Number(launchStartX.toFixed(4)),
        y: Number(launchStartY.toFixed(4)),
        z: Number(launchStartZ.toFixed(4)),
        clubId: club.id,
        yaw: Number(launchYaw.toFixed(5)),
        power: Number(shotPower.toFixed(5)),
        curl: Number(curlRatio.toFixed(4)),
        err: Number(needleErr.toFixed(4)),
        lie,
        isPerfect: Boolean(isPerfect),
        spin: Number(spinAdjust.toFixed(4)),
        puttSpd: puttBaseSpeed === null ? null : Number(puttBaseSpeed.toFixed(4)),
        windMph: Number(windMph.toFixed(3)),
        windDeg: Number(windAngleDeg.toFixed(2)),
      },
    });
  }
  renderHUD();
}

function recordRealShotDispersion(hole, surface, carryYds) {
  if (carryYds < 18) return; // Only log full swings (tee/approach), not tap-in putts
  let outcome = "fw";
  if (surface === "fairway" || surface === "green" || surface === "fringe") {
    outcome = "fw";
  } else {
    outcome = lastShotErr < 0 ? "left" : "right";
  }
  shotLog.push({ holeId: hole.id, outcome, carryYds });
  if (shotLog.length > 20) shotLog = shotLog.slice(-20);
  saveJson(SHOT_LOG_KEY, shotLog);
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
    clearShotVisuals();
    recordRealShotDispersion(hole, "water", physics.getCarryYds());
    if (strokesOnHole >= hole.par * 2) {
      physics.placeBall(hole, physics.lastSafePos.x, physics.lastSafePos.z);
      syncBallVisual();
      onBallEvent("holed");
      return;
    }
    if (mp?.inRoom) {
      mp.sendAction("water", {
        strokes: strokesOnHole,
        ball: { x: physics.lastSafePos.x, y: physics.lastSafePos.y, z: physics.lastSafePos.z },
      });
    }
    showCallout(t.waterHazard, `SHOT ${strokesOnHole}`, 1800);
    setTimeout(() => {
      physics.placeBall(hole, physics.lastSafePos.x, physics.lastSafePos.z);
      syncBallVisual();
      placeSmartTarget(hole);
      setMode("sling");
    }, 1400);
    return;
  }

  if (ev === "holed") {
    isHoledOut = true;
    clearShotVisuals();
    audio.playCupSink(strokesOnHole <= hole.par);
    const badge = getScoreBadge(strokesOnHole, hole.par);
    showCallout(badge, `${hole.id} · ${strokesOnHole} STROKES`, 2600);

    const prev = scoreMap[hole.id];
    if (!prev || strokesOnHole < prev.strokes) {
      scoreMap[hole.id] = { strokes: strokesOnHole, par: hole.par };
      saveJson(STORAGE_KEY, scoreMap);
    }

    renderer.render(scene, camera);
    try { latestSnapshotDataUrl = renderer.domElement.toDataURL("image/jpeg", 0.86); } catch {}

    if (mp?.inRoom) {
      // Wait for ALL players in the room to hole out before opening the synchronized Hole Summary!
      mp.sendAction("holed", {
        holeId: hole.id,
        strokes: strokesOnHole,
        par: hole.par,
        badge,
        ball: { x: hole.pin.x, y: hole.pin.y || 0, z: hole.pin.z },
      });
      setMode("sling"); // Automatically enters spectator watch if friends are still finishing!
      renderMultiplayerUI();
      renderHUD();
      return;
    }

    document.getElementById("sling-stage").classList.add("is-hidden");
    document.getElementById("holed-bar").classList.remove("is-hidden");
    renderSoloPostHoleOlympic(hole, strokesOnHole, badge);
    renderMultiplayerUI();
    renderHUD();
    return;
  }

  if (ev === "settled") {
    clearShotVisuals();
    const distM = physics.getDistanceToPinM(hole);
    const surf = sampleTerrain(hole, physics.pos.x, physics.pos.z).surface;
    recordRealShotDispersion(hole, surf, physics.getCarryYds());

    if (distM <= 0.45) {
      strokesOnHole += 1;
      onBallEvent("holed");
      return;
    }

    if (strokesOnHole >= hole.par * 2) {
      onBallEvent("holed");
      return;
    }

    if (mp?.inRoom) {
      mp.sendAction("shot_settled", {
        strokes: strokesOnHole,
        distToPinM: Number(distM.toFixed(2)),
        ball: { x: physics.pos.x, y: physics.pos.y, z: physics.pos.z },
      });
    }

    const carryTxt = physics.carryM > 4 ? `${physics.getCarryYds()} YDS CARRY · ` : "";
    const remainTxt = distM < 25 ? `${distM.toFixed(1)}m TO PIN` : `${Math.round(distM * YARDS_PER_M)}y TO PIN`;
    if (surf === "green") showCallout(t.onGreen, `${carryTxt}${remainTxt}`, 2100);
    else if (surf === "bunker") showCallout(t.bunkerLie, `${carryTxt}${remainTxt}`, 2100);
    else showCallout(`${physics.getCarryYds()} YDS`, remainTxt, 1900);

    placeSmartTarget(hole);
    setMode("sling");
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
// IN-WORLD 3D AR TELEMETRY PROJECTION (YARDAGE PILLS + PIN + CALLOUT)
// ============================================================================
const projVec = new THREE.Vector3();
const arPinEl = document.getElementById("ar-pin-badge");
const arSegEls = [0, 1, 2].map((i) => document.getElementById(`ar-seg-${i}`));
const arCalloutEl = document.getElementById("ar-callout");
const pinTagEl = document.getElementById("pin-flag-tag");
const pinYdsEl = document.getElementById("pin-flag-yds");

function projectToScreen(x, y, z) {
  projVec.set(x, y, z).project(camera);
  if (projVec.z > 1) return null;
  const sx = (projVec.x * 0.5 + 0.5) * window.innerWidth;
  const sy = (-projVec.y * 0.5 + 0.5) * window.innerHeight;
  if (sx < 16 || sx > window.innerWidth - 16 || sy < 52 || sy > window.innerHeight - 64) return null;
  return { sx, sy };
}

function updateProjectedAR() {
  if (!activeWorld) return;
  const hole = getHole();
  const isTactics = camMode === "drone" || camMode === "green";

  // 1. Play/Flight compact distance pill over flagstick (reflects active friend's distance when spectating!)
  const spectatingActive = typeof mp !== "undefined" && mp?.inRoom && !mp.isMyTurn && mp.turnPlayerId && !mp.holeSummaryOpen;
  if (!isTactics && (!isHoledOut || spectatingActive)) {
    const py = activeWorld.getExactMeshY(hole.pin.x, hole.pin.z) + 4.4;
    const p = projectToScreen(hole.pin.x, py, hole.pin.z);
    if (p) {
      pinTagEl.classList.remove("is-hidden");
      pinTagEl.style.left = `${p.sx.toFixed(1)}px`;
      pinTagEl.style.top = `${p.sy.toFixed(1)}px`;
      let distM = physics.getDistanceToPinM(hole);
      if (spectatingActive && typeof remoteGolfers !== "undefined") {
        const fs = remoteGolfers.getPeerFlightState(mp.turnPlayerId);
        if (fs && fs.pos) distM = Math.hypot(hole.pin.x - fs.pos.x, hole.pin.z - fs.pos.z);
      }
      pinYdsEl.textContent = distM < 25 ? `${distM.toFixed(1)}m` : `${Math.round(distM * YARDS_PER_M)}y`;
    } else {
      pinTagEl.classList.add("is-hidden");
    }
  } else {
    pinTagEl.classList.add("is-hidden");
  }

  // 2. Drone / Green Broadcast AR Overlays (Pin Icon + Segment Yardage Pills + Tactical Callout)
  if (!isTactics) {
    arPinEl.classList.add("is-hidden");
    arCalloutEl.classList.add("is-hidden");
    arSegEls.forEach((el) => el.classList.add("is-hidden"));
    return;
  }

  const nodes = activeWorld.tacticalNodes || [];
  // Volt Flag Badge on Pin
  const pinScr = projectToScreen(hole.pin.x, activeWorld.getExactMeshY(hole.pin.x, hole.pin.z) + 3.2, hole.pin.z);
  if (pinScr) {
    arPinEl.classList.remove("is-hidden");
    arPinEl.style.left = `${pinScr.sx.toFixed(1)}px`;
    arPinEl.style.top = `${pinScr.sy.toFixed(1)}px`;
  } else {
    arPinEl.classList.add("is-hidden");
  }

  // Segment Yardage Pills (exact computed meter -> yard segments along real waypoints!)
  for (let i = 0; i < arSegEls.length; i++) {
    const el = arSegEls[i];
    if (i < nodes.length - 1) {
      const a = nodes[i], b = nodes[i + 1];
      const mx = (a.x + b.x) * 0.5;
      const mz = (a.z + b.z) * 0.5;
      const my = activeWorld.getExactMeshY(mx, mz) + 2.2;
      const segYds = Math.round(Math.hypot(b.x - a.x, b.z - a.z) * YARDS_PER_M);
      const scr = projectToScreen(mx, my, mz);
      // Avoid clipping under desktop side rails (290px margins on >= 1080px)
      const isDesk = window.innerWidth >= 1080;
      const safeX = !isDesk || (scr && scr.sx > 304 && scr.sx < window.innerWidth - 304);
      if (scr && safeX) {
        el.classList.remove("is-hidden");
        el.style.left = `${scr.sx.toFixed(1)}px`;
        el.style.top = `${scr.sy.toFixed(1)}px`;
        el.textContent = `${segYds} yd`;
      } else {
        el.classList.add("is-hidden");
      }
    } else {
      el.classList.add("is-hidden");
    }
  }

  // Tactical Dark-Glass Callout anchored to primary landing node (or midpoint on Par 3)
  const anchorNode = nodes.length >= 3 ? nodes[1] : {
    x: (hole.tee.x + hole.pin.x) * 0.5,
    z: (hole.tee.z + hole.pin.z) * 0.5,
    y: activeWorld.getExactMeshY((hole.tee.x + hole.pin.x) * 0.5, (hole.tee.z + hole.pin.z) * 0.5),
  };
  const coScr = projectToScreen(anchorNode.x, anchorNode.y + 4.5, anchorNode.z);
  const isDesk = window.innerWidth >= 1080;
  const maxCallX = isDesk ? window.innerWidth - 475 : window.innerWidth - 110;
  const minCallX = isDesk ? 295 : 100;
  if (coScr) {
    arCalloutEl.classList.remove("is-hidden");
    arCalloutEl.style.left = `${THREE.MathUtils.clamp(coScr.sx, minCallX, maxCallX).toFixed(1)}px`;
    arCalloutEl.style.top = `${THREE.MathUtils.clamp(coScr.sy, 110, window.innerHeight - 155).toFixed(1)}px`;
  } else {
    arCalloutEl.classList.add("is-hidden");
  }
}

// ============================================================================
// SPATIAL CAMERA CHOREOGRAPHY (DRONE AERIAL / GREEN / TEE SLING / AIM / FLIGHT)
// ============================================================================
const desiredCamPos = new THREE.Vector3();
const desiredCamLook = new THREE.Vector3();
const smoothLook = new THREE.Vector3();
const flightDir = new THREE.Vector3(0, 0, -1);
const specFlightDir = new THREE.Vector3(0, 0, -1);
const ballNdcVec = new THREE.Vector3();
let slingLookBiasY = 0;

// Real-time Tree Canopy & Trunk Camera Occlusion Solver (zero cameras stuck inside foliage!)
function isCamOccludedByTree(hole, ballX, ballY, ballZ, camX, camY, camZ) {
  const colliders = hole && hole.treeColliders;
  if (!colliders || colliders.length === 0) return false;
  const dx = camX - ballX, dy = camY - ballY, dz = camZ - ballZ;
  const halfDiag = Math.hypot(dx, dz) * 0.5;
  const midX = (ballX + camX) * 0.5;
  const midZ = (ballZ + camZ) * 0.5;

  for (let i = 0; i < colliders.length; i++) {
    const tr = colliders[i];
    const rx = tr.canopyRx + 1.25;
    const ry = tr.canopyRy + 1.15;
    const maxRange = halfDiag + rx + 1.5;
    const bdx = midX - tr.x, bdz = midZ - tr.z;
    if (bdx * bdx + bdz * bdz > maxRange * maxRange) continue;

    const trunkPad = tr.trunkR + 1.05;
    const trunkPadSq = trunkPad * trunkPad;
    const invRx2 = 1 / (rx * rx);
    const invRy2 = 1 / (ry * ry);

    // Sample 6 points along the ball -> camera ray including the camera lens itself
    for (let k = 1; k <= 6; k++) {
      const u = 0.22 + k * 0.13; // 0.35 .. 1.00
      const sx = ballX + dx * u;
      const sy = ballY + dy * u;
      const sz = ballZ + dz * u;
      const tx = sx - tr.x;
      const tz = sz - tr.z;
      const h2 = tx * tx + tz * tz;
      if (sy >= tr.baseY - 0.5 && sy <= tr.trunkTopY + 0.6 && h2 < trunkPadSq) return true;
      const ty = sy - tr.canopyY;
      if (h2 * invRx2 + ty * ty * invRy2 < 1.0) return true;
    }
  }
  return false;
}

function placeClearBehindBallCamera(hole, ballX, ballY, ballZ, dirX, dirZ, baseBack, baseUp, minClearY) {
  const evalPos = (angOffset, backScale, upExtra) => {
    const c = Math.cos(angOffset), s = Math.sin(angOffset);
    const rx = dirX * c - dirZ * s;
    const rz = dirX * s + dirZ * c;
    const dist = baseBack * backScale;
    const cx = ballX - rx * dist;
    const cz = ballZ - rz * dist;
    const camG = sampleTerrain(hole, cx, cz).y;
    const cy = Math.max(ballY + baseUp + upExtra, camG + minClearY);
    return { cx, cy, cz };
  };

  const def = evalPos(0, 1.0, 0);
  if (!isCamOccludedByTree(hole, ballX, ballY, ballZ, def.cx, def.cy, def.cz)) return def;

  // Step closer in front of foliage, orbit slightly around trunk, or rise cleanly over the tree canopy
  const candidates = [
    [0, 0.66, 0],
    [0, 0.44, -0.35],
    [0.34, 0.82, 0.4],
    [-0.34, 0.82, 0.4],
    [0.62, 0.72, 0.7],
    [-0.62, 0.72, 0.7],
    [0, 0.84, 6.2],
    [0, 1.02, 9.8],
    [0.44, 0.92, 7.6],
    [-0.44, 0.92, 7.6],
  ];
  for (let i = 0; i < candidates.length; i++) {
    const [ang, bSc, uEx] = candidates[i];
    const cand = evalPos(ang, bSc, uEx);
    if (!isCamOccludedByTree(hole, ballX, ballY, ballZ, cand.cx, cand.cy, cand.cz)) return cand;
  }
  return evalPos(0, 0.90, 13.0);
}

function computeCameraTargets(dt = 0.016) {
  const hole = getHole();

  // 1. PHOTOREALISTIC AERIAL DRONE CAMERA (HOME TACTICS & IN-GAME SCOUT MODE — FULL PAN + ZOOM + ORBIT!)
  if (camMode === "drone" || camMode === "scout") {
    const midX = (hole.tee.x + hole.greenCenter.x) * 0.5;
    const midZ = (hole.tee.z + hole.greenCenter.z) * 0.5;
    const focusX = midX + dronePanX;
    const focusZ = midZ + dronePanZ;
    const focusY = sampleTerrain(hole, focusX, focusZ).y;
    const span = Math.max(150, hole.lenM);
    const isPortrait = window.innerWidth < window.innerHeight;
    // Steeper overhead aerial broadcast angle so lush forest fills 100% of frame edge-to-edge (zero empty sky corners!)
    const dist = span * (isPortrait ? 0.72 : 0.56) * droneZoomScale;
    const height = span * (isPortrait ? 0.80 : 0.74) * droneZoomScale;
    const baseAngle = (hole.doglegM >= 0 ? -0.34 : 0.34) + droneOrbitOffset;
    const camX = focusX + Math.sin(baseAngle) * dist;
    const camZ = focusZ + Math.cos(baseAngle) * dist;
    const camTerrainY = sampleTerrain(hole, camX, camZ).y;
    desiredCamPos.set(
      camX,
      Math.max(focusY + height, camTerrainY + 14),
      camZ
    );
    desiredCamLook.set(focusX, focusY - 4 * droneZoomScale, focusZ + span * 0.015 * droneZoomScale);
    return;
  }

  // 2. AERIAL GREEN COMPLEX APPROACH CAMERA (CAM 3 — FULL PAN + ZOOM + ORBIT!)
  if (camMode === "green") {
    const gc = hole.greenCenter;
    const focusX = gc.x + dronePanX;
    const focusZ = gc.z + dronePanZ;
    const gy = sampleTerrain(hole, focusX, focusZ).y;
    const ang = 0.42 + droneOrbitOffset;
    const dist = 56 * droneZoomScale;
    const camX = focusX + Math.sin(ang) * dist;
    const camZ = focusZ + Math.cos(ang) * dist;
    desiredCamPos.set(
      camX,
      Math.max(gy + 42 * droneZoomScale, sampleTerrain(hole, camX, camZ).y + 10),
      camZ
    );
    desiredCamLook.set(focusX, gy, focusZ);
    return;
  }

  const yaw = getAimYaw();
  const dirX = Math.sin(yaw), dirZ = -Math.cos(yaw);
  const surf = sampleTerrain(hole, physics.pos.x, physics.pos.z).surface;
  const distToPin = physics.getDistanceToPinM(hole);
  const ballGroundY = activeWorld
    ? activeWorld.getExactMeshY(physics.pos.x, physics.pos.z)
    : sampleTerrain(hole, physics.pos.x, physics.pos.z).y;
  const ballY = Math.max(physics.pos.y, ballGroundY + BALL_RADIUS);

  // 3. BALL-LOCKED FLIGHT CAMERA (ONLY while OUR OWN ball is actively flying/rolling!)
  const ownBallMoving = physics.state === "flying" || physics.state === "rolling";
  if (camMode === "flight" && (ownBallMoving || !mp?.inRoom || mp.isMyTurn)) {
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
    const back = nearGreen ? Math.max(5.4, Math.min(10.6, distToPin * 0.36 + 3.8)) : 8.6 + alt * 0.40;
    const up = nearGreen ? Math.max(2.9, alt * 0.40 + 3.4) : 3.0 + alt * 0.34;
    const cx = physics.pos.x - flightDir.x * back;
    const cz = physics.pos.z - flightDir.z * back;
    const camGround = sampleTerrain(hole, cx, cz).y;
    desiredCamPos.set(cx, Math.max(ballY + up, camGround + 2.4), cz);
    desiredCamLook.set(
      physics.pos.x + flightDir.x * (nearGreen ? 0.5 : 1.1),
      ballY + 0.22,
      physics.pos.z + flightDir.z * (nearGreen ? 0.5 : 1.1)
    );
    return;
  }

  // 4. LIVE SPECTATOR CAMERA WHEN WATCHING A FRIEND'S TURN (ALWAYS switches smoothly to active friend's perspective!)
  if (typeof mp !== "undefined" && mp?.inRoom && !mp.isMyTurn && mp.turnPlayerId && typeof remoteGolfers !== "undefined") {
    const tp = mp.turnPlayer;
    const fs = remoteGolfers.getPeerFlightState(mp.turnPlayerId);
    if (tp && fs && fs.pos) {
      const pPos = fs.pos;
      const pGroundY = activeWorld
        ? activeWorld.getExactMeshY(pPos.x, pPos.z)
        : sampleTerrain(hole, pPos.x, pPos.z).y;
      const pY = fs.isAirborne ? Math.max(pPos.y, pGroundY + BALL_RADIUS) : (pGroundY + BALL_RADIUS);
      const pAlt = fs.isAirborne ? Math.max(0, pY - (pGroundY + BALL_RADIUS)) : 0;
      const isFly = fs.isFlying || pAlt > 0.8;

      if (isFly) {
        if (fs.vel) {
          const hSpd = Math.hypot(fs.vel.x, fs.vel.z);
          if (hSpd > 2.5) {
            const blend = 1 - Math.exp(-2.6 * dt);
            specFlightDir.x += (fs.vel.x / hSpd - specFlightDir.x) * blend;
            specFlightDir.z += (fs.vel.z / hSpd - specFlightDir.z) * blend;
            const sl = Math.hypot(specFlightDir.x, specFlightDir.z) || 1;
            specFlightDir.x /= sl;
            specFlightDir.z /= sl;
          }
        } else if (Number.isFinite(fs.launchYaw)) {
          specFlightDir.set(Math.sin(fs.launchYaw), 0, -Math.cos(fs.launchYaw)).normalize();
        }
        const pDistToPin = Math.hypot(hole.pin.x - pPos.x, hole.pin.z - pPos.z);
        const nearGreen = pDistToPin < 24 && pAlt < 1.2;
        const sBack = nearGreen ? Math.max(7.2, pDistToPin * 0.38 + 4.8) : 9.6 + pAlt * 0.38;
        const sUp = nearGreen ? Math.max(3.6, pAlt * 0.40 + 4.0) : 3.5 + pAlt * 0.34;
        const clear = placeClearBehindBallCamera(hole, pPos.x, pY, pPos.z, specFlightDir.x, specFlightDir.z, sBack, sUp, 2.4);
        desiredCamPos.set(clear.cx, clear.cy, clear.cz);
        desiredCamLook.set(
          pPos.x + specFlightDir.x * (nearGreen ? 0.5 : 1.4),
          pY + 0.25,
          pPos.z + specFlightDir.z * (nearGreen ? 0.5 : 1.4)
        );
        return;
      }

      const pSurf = sampleTerrain(hole, pPos.x, pPos.z).surface;
      const pDistToPin = Math.hypot(hole.pin.x - pPos.x, hole.pin.z - pPos.z);
      const isSpecPutting = pSurf === "green" || pDistToPin < 22;
      const pYaw = Math.atan2(hole.pin.x - pPos.x, -(hole.pin.z - pPos.z));
      specFlightDir.set(Math.sin(pYaw), 0, -Math.cos(pYaw)).normalize();
      const sBack = (isSpecPutting ? Math.min(6.4, Math.max(3.6, pDistToPin * 0.44)) : 8.4) * playZoomScale;
      const sUp = (isSpecPutting ? 2.4 : 2.55) * Math.pow(playZoomScale, 0.85);
      const clear = placeClearBehindBallCamera(hole, pPos.x, pY, pPos.z, specFlightDir.x, specFlightDir.z, sBack, sUp, 1.75);
      desiredCamPos.set(clear.cx, clear.cy, clear.cz);

      const lookDist = isSpecPutting ? Math.min(pDistToPin + 2.5, 18) : 42;
      const rawLookY = isSpecPutting
        ? sampleTerrain(hole, hole.pin.x, hole.pin.z).y + 0.15
        : THREE.MathUtils.lerp(pY, sampleTerrain(hole, hole.pin.x, hole.pin.z).y, 0.38);
      desiredCamLook.set(
        pPos.x + specFlightDir.x * lookDist,
        THREE.MathUtils.clamp(rawLookY, pY - 5.5, pY + 1.2),
        pPos.z + specFlightDir.z * lookDist
      );
      return;
    }
  }

  // 5. ELEVATED 3/4 AIM LANDING CAMERA (FRAMED ON EXACT TOUCHDOWN BULLSEYE SO FULL ARC + 2 HOPS ARE CLEAR!)
  if (camMode === "aim") {
    const isPutt = surf === "green";
    const focusX = isPutt ? targetPos.x : aimLandingPos.x;
    const focusZ = isPutt ? targetPos.z : aimLandingPos.z;
    const focusY = sampleTerrain(hole, focusX, focusZ).y;
    const rightX = Math.cos(yaw), rightZ = Math.sin(yaw);
    const back = (isPutt ? 10 : 34) * playZoomScale;
    const side = (isPutt ? 0 : 13) * playZoomScale;
    const up = (isPutt ? 12 : 28) * playZoomScale;
    const cx = focusX - dirX * back + rightX * side;
    const cz = focusZ - dirZ * back + rightZ * side;
    desiredCamPos.set(cx, Math.max(focusY + up, sampleTerrain(hole, cx, cz).y + 10), cz);
    desiredCamLook.set(focusX, focusY + 0.5, focusZ);
    return;
  }

  // 6. BEHIND-THE-BALL PLAY / SLING CAMERA (WITH LIVE ZOOM IN / OUT, TREE AVOIDANCE & CLEAN FLAG SIGHTLINE!)
  const isPutting = surf === "green" || distToPin < 22;
  const back = (isPutting ? Math.min(6.4, Math.max(3.6, distToPin * 0.44)) : 8.2) * playZoomScale;
  const up = (isPutting ? 2.35 : 2.55) * Math.pow(playZoomScale, 0.85);
  const clear = placeClearBehindBallCamera(hole, physics.pos.x, ballY, physics.pos.z, dirX, dirZ, back, up, 1.65);
  desiredCamPos.set(clear.cx, clear.cy, clear.cz);

  const lookDist = isPutting ? Math.min(distToPin + 2.5, 18) : 56;
  const lx = physics.pos.x + dirX * lookDist;
  const lz = physics.pos.z + dirZ * lookDist;
  const rawLookY = isPutting
    ? sampleTerrain(hole, hole.pin.x, hole.pin.z).y + 0.15
    : THREE.MathUtils.lerp(ballY, sampleTerrain(hole, targetPos.x, targetPos.z).y, 0.45) - 0.9;
  const clampedLookY = THREE.MathUtils.clamp(rawLookY, ballY - 6.0, ballY + 0.8) + slingLookBiasY;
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
// ON-CANVAS INTERACTION (FREE DRONE PAN · RIGHT-DRAG ORBIT · TARGET DRAG · PINCH/WHEEL ZOOM!)
// ============================================================================
function adjustCameraZoom(factor) {
  if (camMode === "drone" || camMode === "green" || camMode === "scout") {
    droneZoomScale = THREE.MathUtils.clamp(droneZoomScale * factor, 0.22, 1.65);
  } else if (camMode === "sling" || camMode === "aim") {
    playZoomScale = THREE.MathUtils.clamp(playZoomScale * factor, 0.52, 1.85);
  }
}

const activePointers = new Map();
let lastPinchDist = null;
let draggingCanvas = false;
let dragOrbitMode = false;
let lastPtrX = 0, lastPtrY = 0;

renderer.domElement.addEventListener("contextmenu", (e) => e.preventDefault());

renderer.domElement.addEventListener("pointerdown", (e) => {
  const isAerial = camMode === "drone" || camMode === "green" || camMode === "scout";
  if (!isAerial && physics.state !== "idle") return;
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  renderer.domElement.setPointerCapture?.(e.pointerId);
  if (activePointers.size === 2) {
    const [p1, p2] = [...activePointers.values()];
    lastPinchDist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    draggingCanvas = false;
    return;
  }
  draggingCanvas = true;
  dragOrbitMode = e.button === 2 || e.shiftKey;
  lastPtrX = e.clientX;
  lastPtrY = e.clientY;
});

renderer.domElement.addEventListener("pointermove", (e) => {
  if (activePointers.has(e.pointerId)) {
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }
  // Smooth two-finger pinch-to-zoom across ALL modes (Drone, Green, Play, Aim!)
  if (activePointers.size === 2) {
    const [p1, p2] = [...activePointers.values()];
    const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    if (lastPinchDist && dist > 12) {
      adjustCameraZoom(lastPinchDist / dist);
    }
    lastPinchDist = dist;
    return;
  }

  const isAerial = camMode === "drone" || camMode === "green" || camMode === "scout";
  if (!draggingCanvas || (!isAerial && physics.state !== "idle")) return;
  const dx = e.clientX - lastPtrX;
  const dy = e.clientY - lastPtrY;
  lastPtrX = e.clientX;
  lastPtrY = e.clientY;

  if (isAerial) {
    if (dragOrbitMode) {
      droneOrbitOffset = THREE.MathUtils.clamp(droneOrbitOffset - dx * 0.0055, -Math.PI, Math.PI);
      droneZoomScale = THREE.MathUtils.clamp(droneZoomScale + dy * 0.0022, 0.22, 1.65);
      return;
    }
    const hole = getHole();
    const span = Math.max(150, hole.lenM);
    const ang = camMode === "green"
      ? (0.42 + droneOrbitOffset)
      : ((hole.doglegM >= 0 ? -0.34 : 0.34) + droneOrbitOffset);
    // Screen-aligned ground pan: dragging right pulls terrain right (focus moves -right); dragging down pulls terrain down (focus moves +forward)
    const fwdX = -Math.sin(ang), fwdZ = -Math.cos(ang);
    const rightX = Math.cos(ang), rightZ = -Math.sin(ang);
    const panSpeed = camMode === "green"
      ? Math.max(0.08, 0.20 * droneZoomScale)
      : Math.max(0.18, span * 0.00155 * droneZoomScale);
    dronePanX += (-rightX * dx + fwdX * dy) * panSpeed;
    dronePanZ += (-rightZ * dx + fwdZ * dy) * panSpeed;
    const maxPanX = Math.max(145, Math.abs(hole.greenCenter.x - hole.tee.x) * 0.65 + 115);
    const maxPanZ = hole.lenM * 0.65 + 85;
    dronePanX = THREE.MathUtils.clamp(dronePanX, -maxPanX, maxPanX);
    dronePanZ = THREE.MathUtils.clamp(dronePanZ, -maxPanZ, maxPanZ);
    return;
  }

  if (isHoledOut) return;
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
});

const stopCanvasDrag = (e) => {
  if (e) activePointers.delete(e.pointerId);
  if (activePointers.size < 2) lastPinchDist = null;
  if (activePointers.size === 0) draggingCanvas = false;
};
renderer.domElement.addEventListener("pointerup", stopCanvasDrag);
renderer.domElement.addEventListener("pointercancel", stopCanvasDrag);
// Block iOS Safari / LINE WKWebView pull-to-refresh & sheet drag-down on 3D canvas gestures
renderer.domElement.addEventListener("touchmove", (e) => {
  e.preventDefault();
}, { passive: false });

renderer.domElement.addEventListener("wheel", (e) => {
  if (camMode === "flight") return;
  e.preventDefault();
  adjustCameraZoom(e.deltaY > 0 ? 1.09 : 0.91);
}, { passive: false });

// ============================================================================
// REAL AI CADDIE RECOMMENDATION + SPATIAL TELEMETRY HUD RENDERER
// ============================================================================
function computeCaddieRecommendation(hole, club, relWind) {
  const elevFt = hole.elevationFt || 0; // +ft uphill, -ft downhill
  const windCarryDelta = Math.round(relWind.along * 1.15);
  const elevCarryDelta = Math.round(-elevFt * 0.32);
  const expectedCarry = Math.max(12, club.carryYds + windCarryDelta + elevCarryDelta);
  const isWet = liveWeather.precipMm >= 0.2 || (liveWeather.rainProbPct ?? 0) >= 65;
  const hasStrongGusts = liveWeather.gustMph !== null && liveWeather.windMph !== null && (liveWeather.gustMph - liveWeather.windMph) >= 5.5;
  const rollMult = isWet ? 0.65 : 1.0;
  const rollBonus = club.isPutter ? 0 : Math.round(((1.0 - club.spin) * 18 + spinAdjust * 8) * rollMult);
  const totalEst = Math.max(expectedCarry, expectedCarry + rollBonus);

  // Recommend optimal club for current shot distance
  const distYds = Math.round(physics.getDistanceToPinM(hole) * YARDS_PER_M);
  const surf = sampleTerrain(hole, physics.pos.x, physics.pos.z).surface;
  const effDist = distYds + Math.round(elevFt * 0.35) - Math.round(relWind.along * 1.1);
  const recId = pickSmartClubForDistance(effDist, surf);
  const recClub = CLUBS.find((c) => c.id === recId) || club;
  const recCarry = Math.max(12, recClub.carryYds + windCarryDelta + elevCarryDelta);
  const elevTxt = elevFt > 2
    ? (lang === "th" ? `ขึ้นเนิน +${elevFt} ft` : `uphill +${elevFt} ft`)
    : elevFt < -2
      ? (lang === "th" ? `ลงเนิน ${elevFt} ft` : `downhill ${elevFt} ft`)
      : (lang === "th" ? "พื้นระดับ" : "flat lie");

  const planNoteTh = isWet
    ? ` · พื้นเปียกลูกวิ่งน้อย`
    : hasStrongGusts
      ? ` · ระวังลมกระโชก ${liveWeather.gustMph.toFixed(1)} mph`
      : "";
  const planNoteEn = isWet
    ? ` · Wet turf, expect less roll.`
    : hasStrongGusts
      ? ` · Gusts to ${liveWeather.gustMph.toFixed(1)} mph — keep trajectory controlled.`
      : "";

  const windDisp = liveWeather.windMph !== null ? `${windMph.toFixed(1)} mph` : (lang === "th" ? "กำลังซิงค์ลม" : "syncing wind");
  const tipHtml = lang === "th"
    ? `แนะนำ <strong>${recClub.name}</strong> บนหลุม <strong>${hole.id}</strong> (${relWind.label} ${windDisp} · ${elevTxt}${planNoteTh}) ระยะแคร์รีคาดการณ์ <strong>${recCarry} yds ±5</strong>`
    : `Try <strong>${recClub.name}</strong> on <strong>Hole ${hole.id}</strong>, ${relWind.label.toLowerCase()} at ${windDisp} (${elevTxt}).${planNoteEn} Expected carry: <strong>${recCarry} yds ±5</strong>.`;

  return { recClubId: recClub.id, expectedCarry, totalEst, tipHtml };
}

function renderHUD() {
  const t = I18N[lang];
  const hole = getHole();
  const club = getClub();
  const surf = sampleTerrain(hole, physics.pos.x, physics.pos.z).surface;
  const playedCount = Object.keys(scoreMap).length;
  const relWind = getRelativeWindInfo();
  const caddie = computeCaddieRecommendation(hole, club, relWind);
  const elevFt = hole.elevationFt || 0;
  const elevFtStr = elevFt > 0 ? `+${elevFt} ft` : `${elevFt} ft`;

  // Top nav localized labels
  document.getElementById("lbl-nav-tactics").textContent = lang === "th" ? "วางแผน" : "Tactics";
  document.getElementById("lbl-nav-map").textContent = lang === "th" ? "27 หลุม" : "27H Map";
  document.getElementById("lbl-nav-mp").textContent = lang === "th" ? "ออนไลน์" : "Online";
  document.getElementById("lbl-nav-score").textContent = "Event";
  document.getElementById("btn-lang").textContent = lang === "th" ? "EN" : "TH";
  document.getElementById("lbl-book-short").textContent = lang === "th" ? "จองออกรอบ" : "Book Tee";

  // Left hero title cluster (inline LIVE badge right after Kaeng Krachan)
  document.getElementById("hud-venue-title").textContent = lang === "th" ? "แก่งกระจาน" : "Kaeng Krachan";
  const liveBadge = document.getElementById("hud-live-badge");
  const liveLabel = document.getElementById("hud-live-label");
  liveBadge.classList.toggle("is-live", liveWeather.status === "live");
  liveBadge.classList.toggle("is-sync", liveWeather.status === "sync");
  liveBadge.classList.toggle("is-offline", liveWeather.status === "offline");
  liveLabel.textContent = liveWeather.status === "offline" ? "OFFLINE" : "LIVE";
  liveBadge.title = liveWeather.status === "live"
    ? (lang === "th" ? `ข้อมูลสดจากสถานีแก่งกระจาน (อัปเดต ${liveWeather.obsTime} น.)` : `Live telemetry at Kaeng Krachan (updated ${liveWeather.obsTime})`)
    : (lang === "th" ? "กำลังเชื่อมต่อสภาพอากาศสดแก่งกระจาน" : "Connecting live Kaeng Krachan telemetry");

  const now = new Date();
  const dateFmt = now.toLocaleDateString(lang === "th" ? "th-TH" : "en-GB", { day: "numeric", month: "short", year: "numeric" });
  document.getElementById("hud-date").textContent = dateFmt;
  document.getElementById("hud-course-name").textContent =
    hole.course === "C" ? "Mountain C · Nicklaus" : hole.course === "A" ? "Lake A · Reservoir" : "Valley B · South Bowl";

  // Card 1: 100% Real Live Course Conditions + 4H Planning Strip (Official TMD sky header)
  const wxInfo = decodeWmoWeather(liveWeather.weatherCode, liveWeather.isDay);
  const hasRealWx = liveWeather.tempC !== null;
  document.getElementById("hud-wx-icon").innerHTML = getWeatherIconSvg(wxInfo.icon);
  document.getElementById("hud-wx-cond").textContent = hasRealWx
    ? (lang === "th" ? wxInfo.th : wxInfo.en)
    : (liveWeather.status === "offline" ? (lang === "th" ? "เชื่อมต่อไม่ได้" : "Offline") : (lang === "th" ? "กำลังตรวจวัด..." : "Syncing..."));

  document.getElementById("hud-wind-rel").textContent = liveWeather.windMph !== null
    ? (windMph < 1.5 ? (lang === "th" ? "ลมสงบ" : "Calm") : relWind.label)
    : "—";

  const gustEl = document.getElementById("hud-wind-gust");
  if (liveWeather.gustMph !== null && liveWeather.gustMph >= (liveWeather.windMph ?? 0) + 2.5) {
    gustEl.classList.remove("is-hidden");
    gustEl.classList.toggle("is-strong", liveWeather.gustMph >= 15);
    gustEl.textContent = lang === "th"
      ? `กระโชก ${liveWeather.gustMph.toFixed(1)}`
      : `Gust ${liveWeather.gustMph.toFixed(1)}`;
  } else {
    gustEl.classList.add("is-hidden");
    gustEl.textContent = "";
  }

  document.getElementById("hud-wind").textContent = liveWeather.windMph !== null ? windMph.toFixed(1) : "—";
  const dirFromLabel = liveWeather.windFromDeg !== null
    ? (lang === "th" ? `Mph · ลม${getCompassLabel(liveWeather.windFromDeg)} ${liveWeather.windFromDeg}°` : `Mph · From ${getCompassLabel(liveWeather.windFromDeg)} ${liveWeather.windFromDeg}°`)
    : "Mph";
  document.getElementById("hud-wind-dir").textContent = dirFromLabel;
  document.getElementById("wind-arrow-g").setAttribute("transform", `rotate(${Math.round(windAngleDeg)} 48 24)`);

  document.getElementById("hud-temp").textContent = hasRealWx ? `${liveWeather.tempC.toFixed(1)}°` : "—°";
  document.getElementById("lbl-temp").textContent = liveWeather.feelsC !== null
    ? (lang === "th" ? `รู้สึก ${Math.round(liveWeather.feelsC)}°` : `Feels ${Math.round(liveWeather.feelsC)}°`)
    : (lang === "th" ? "อุณหภูมิ" : "Temp");

  document.getElementById("hud-humid").textContent = liveWeather.humidPct !== null ? `${liveWeather.humidPct}%` : "—%";
  document.getElementById("lbl-humid").textContent = liveWeather.cloudPct !== null
    ? (lang === "th" ? `เมฆ ${liveWeather.cloudPct}%` : `Cloud ${liveWeather.cloudPct}%`)
    : (lang === "th" ? "ความชื้น" : "Humidity");

  const isRainingNow = liveWeather.precipMm >= 0.1;
  document.getElementById("hud-rain").textContent = isRainingNow
    ? `${liveWeather.precipMm.toFixed(1)}mm`
    : (liveWeather.rainProbPct !== null ? `${liveWeather.rainProbPct}%` : "—%");
  document.getElementById("lbl-rain").textContent = isRainingNow
    ? (lang === "th" ? "ฝนกำลังตก" : "Rain Now")
    : (lang === "th" ? "โอกาสฝน" : "Rain Prob");

  const forecastEl = document.getElementById("hud-wx-forecast");
  if (liveWeather.hourly.length > 0) {
    forecastEl.innerHTML = liveWeather.hourly.map((slot) => {
      const slotWx = decodeWmoWeather(slot.code, 1);
      const rainFlag = slot.rainPct >= 20;
      const metaText = rainFlag
        ? `${slot.rainPct}%`
        : (slot.windMph !== null ? `${slot.windMph}m` : "—");
      return `
        <div class="sp-wxf-slot" title="${slot.hour} · ${lang === "th" ? slotWx.th : slotWx.en} · ${slot.tempC ?? "—"}°C · ${slot.windMph ?? "—"} mph · ${lang === "th" ? "ฝน" : "Rain"} ${slot.rainPct}%">
          <span class="sp-wxf-hr">${slot.hour}</span>
          <span class="sp-wxf-ico">${getWeatherIconSvg(slotWx.icon)}</span>
          <span class="sp-wxf-temp">${slot.tempC !== null ? `${slot.tempC}°` : "—"}</span>
          <span class="sp-wxf-meta ${rainFlag ? "is-rain" : ""}">${metaText}</span>
        </div>
      `;
    }).join("");
  } else {
    forecastEl.innerHTML = "";
  }

  // Card 2: AI Caddie Tip
  document.getElementById("lbl-ai-title").textContent = lang === "th" ? "AI Caddie แนะนำ" : "AI Tip";
  document.getElementById("hud-ai-meta").textContent = lang === "th"
    ? `คำนวณสด · ระยะ ${hole.blue}y`
    : `Live Telemetry · ${hole.blue}y Blue`;
  document.getElementById("hud-ai-text").innerHTML = caddie.tipHtml;
  document.getElementById("btn-apply-tip").dataset.recClub = caddie.recClubId;

  // Mobile compact weather strip & full 5-card sheet header
  document.getElementById("mob-wx-icon").innerHTML = getWeatherIconSvg(wxInfo.icon);
  document.getElementById("mob-wind-chip").textContent = hasRealWx
    ? `${liveWeather.tempC.toFixed(1)}° · ${windMph.toFixed(1)} Mph`
    : (lang === "th" ? "ซิงค์สด..." : "Syncing...");
  document.getElementById("lbl-mob-sheet-cta").textContent = lang === "th" ? "ข้อมูลสนาม ▾" : "Telemetry ▾";
  document.getElementById("lbl-sheet-title").textContent = lang === "th" ? "ข้อมูลสนาม · Telemetry" : "Course Telemetry & Club";

  // Card 3: Hole Telemetry (100% Real Copernicus DEM + Scorecard!)
  document.getElementById("lbl-hole-stats").textContent = lang === "th" ? "ข้อมูลภูมิประเทศหลุม" : "Hole Telemetry";
  document.getElementById("lbl-st-elev").textContent = lang === "th" ? "ต่างระดับ DEM" : "Elevation";
  document.getElementById("stat-elev").textContent = elevFtStr;
  document.getElementById("lbl-st-hcp").textContent = lang === "th" ? "ความยาก" : "Hole Rank";
  document.getElementById("stat-hcp").textContent = `HCP ${hole.hcp}`;
  document.getElementById("lbl-st-tees").textContent = lang === "th" ? "หมุดขาว / แดง" : "White / Red";
  document.getElementById("stat-tees").textContent = `${hole.white}/${hole.red}y`;
  document.getElementById("lbl-st-best").textContent = lang === "th" ? "สถิติดีสุด" : "Best Score";
  const best = scoreMap[hole.id];
  document.getElementById("stat-best").textContent = best ? `${best.strokes} (${formatToPar(best.strokes - hole.par)})` : "—";

  // Card 4: Shot Dispersion (100% Real Played Shots!)
  document.getElementById("lbl-tee-shots").textContent = lang === "th" ? "ทิศทางช็อตจริง" : "Tee Shots";
  document.getElementById("stat-shot-count").textContent = lang === "th" ? `${shotLog.length} ช็อต` : `${shotLog.length} shots`;
  const barsWrap = document.getElementById("dispersion-bars");
  let barsHtml = "";
  for (let i = 0; i < 20; i++) {
    const rec = shotLog[i];
    if (rec) {
      const h = Math.min(40, Math.max(14, Math.round((rec.carryYds / 270) * 38)));
      barsHtml += `<span class="sp-db ${rec.outcome}" style="height:${h}px"></span>`;
    } else {
      barsHtml += `<span class="sp-db" style="height:18px"></span>`;
    }
  }
  barsWrap.innerHTML = barsHtml;

  if (shotLog.length > 0) {
    const lCnt = shotLog.filter((s) => s.outcome === "left").length;
    const fCnt = shotLog.filter((s) => s.outcome === "fw").length;
    const rCnt = shotLog.filter((s) => s.outcome === "right").length;
    document.getElementById("stat-miss-l").textContent = `${Math.round((lCnt / shotLog.length) * 100)}%`;
    document.getElementById("stat-fw-pct").textContent = `${Math.round((fCnt / shotLog.length) * 100)}%`;
    document.getElementById("stat-miss-r").textContent = `${Math.round((rCnt / shotLog.length) * 100)}%`;
    document.getElementById("dispersion-empty").textContent = "";
  } else {
    document.getElementById("stat-miss-l").textContent = "—";
    document.getElementById("stat-fw-pct").textContent = "—";
    document.getElementById("stat-miss-r").textContent = "—";
    document.getElementById("dispersion-empty").textContent = lang === "th"
      ? "กด ออกรอบตี เพื่อตีเก็บสถิติทิศทางลูกจริง"
      : "Tap TAKE SHOT to record real dispersion telemetry.";
  }

  // Card 5: Club Analytics
  document.getElementById("lbl-club-analytics").textContent = lang === "th" ? "วิเคราะห์ไม้กอล์ฟ" : "Club Analytics";
  document.getElementById("hud-club-short").textContent = `${club.name} · ${club.loftDeg}°`;
  const clubSvg = getForgedClubSvg(club.id);
  document.getElementById("hud-club-svg").innerHTML = clubSvg;
  document.getElementById("club-stat-carry").textContent = String(club.carryYds);
  document.getElementById("club-stat-total").textContent = String(caddie.totalEst);
  document.getElementById("club-stat-loft").textContent = `${club.loftDeg}°`;

  // In-world AR callout data
  document.getElementById("ar-co-par").textContent = String(hole.par);
  document.getElementById("ar-co-dist-lbl").textContent = lang === "th" ? "ระยะถึงธง" : "Distance to Hole";
  document.getElementById("ar-co-dist").textContent = `${hole.blue} yd`;
  document.getElementById("ar-co-elev-lbl").textContent = lang === "th" ? "ความต่างระดับ" : "Elevation Change";
  document.getElementById("ar-co-elev").textContent = elevFtStr;

  // Bottom Spatial Dock
  document.getElementById("lbl-dock-yards").textContent = lang === "th" ? "ระยะ" : "Yards";
  document.getElementById("dock-yards").textContent = String(hole.blue);
  document.getElementById("dock-par").textContent = String(hole.par);
  document.getElementById("dock-hole-num").textContent = hole.id;
  document.getElementById("dock-hcp").textContent = String(hole.hcp);
  document.getElementById("lbl-enter-play").textContent = lang === "th" ? "ออกรอบตี" : "TAKE SHOT";

  // Play Mode Compact HUD
  document.getElementById("lbl-exit-course").textContent = lang === "th" ? "ออกจากสนาม" : "Exit Course";
  document.getElementById("play-hole-code").textContent = hole.id;
  document.getElementById("play-hole-meta").textContent = `PAR ${hole.par} · ${hole.blue}y`;
  document.getElementById("hud-stroke").textContent = String(strokesOnHole + (isHoledOut ? 0 : 1));
  document.getElementById("hud-lie").textContent = surf === "semilow" ? "ROUGH" : surf.toUpperCase();
  document.getElementById("play-wind-val").textContent = windMph.toFixed(1);
  document.getElementById("play-wind-arrow").style.transform = `rotate(${windAngleDeg}deg)`;
  document.getElementById("lbl-aim-orb").textContent = camMode === "aim" ? (lang === "th" ? "กลับไปตี" : "Sling") : "Aim";
  document.getElementById("lbl-back-drone").textContent = lang === "th" ? "มุมโดรน" : "Drone";
  document.getElementById("btn-take-shot").textContent = lang === "th" ? "กลับไปตี" : "BACK TO SHOT";
  document.getElementById("play-club-svg").innerHTML = clubSvg;
  document.getElementById("play-club-name").textContent = club.name;
  const pinDistM = physics.getDistanceToPinM(hole);
  document.getElementById("hud-club-yds").textContent = club.isPutter
    ? `${pinDistM.toFixed(1)} M PUTT`
    : `${club.carryYds} YD`;
  const nextHoleBtn = document.getElementById("btn-next-hole");
  if (typeof mp === "undefined" || !mp?.inRoom) {
    const nextH = HOLES_27[(currentHoleIdx + 1) % HOLES_27.length];
    nextHoleBtn.disabled = false;
    nextHoleBtn.textContent = lang === "th" ? `หลุมถัดไป (${nextH.id}) →` : `Next Hole (${nextH.id}) →`;
  }
  document.getElementById("btn-holed-share").textContent = lang === "th" ? "ตารางเต็ม 27 หลุม" : "Full Scorecard";

  // Live Play-Mode Olympic Scorecard Pill (always accessible during Play / Aim / Flight!)
  const playScLbl = document.getElementById("lbl-play-scorecard");
  const playScVal = document.getElementById("play-sc-topar");
  if (playScLbl && playScVal) {
    playScLbl.textContent = lang === "th" ? "สกอร์" : "Score";
    let liveDiff = null;
    if (typeof mp !== "undefined" && mp?.inRoom && mp.me) {
      liveDiff = (mp.me.holesDone || 0) > 0 ? (mp.me.totalDiff || 0) : null;
    } else {
      const soloSt = computeScoresSummary(scoreMap, null);
      liveDiff = soloSt.thru > 0 ? soloSt.diff : null;
    }
    playScVal.textContent = liveDiff === null ? "—" : formatToPar(liveDiff);
    playScVal.classList.toggle("is-under", liveDiff !== null && liveDiff < 0);
  }
  if (!document.getElementById("olympic-modal")?.classList.contains("is-hidden")) {
    renderOlympicModal();
  }

  // Shared 9-Club Drawer (on the putting green, restrict to Putter so players never blast a wood/wedge on the green!)
  const drawer = document.getElementById("club-drawer");
  const visibleClubs = surf === "green" ? CLUBS.filter((c) => c.isPutter) : CLUBS;
  const clubItemsHtml = visibleClubs.map((c) => `
    <button class="gc-cd-btn ${c.id === selectedClubId ? "active" : ""}" data-cid="${c.id}" type="button">
      <span class="gc-cd-left">
        <span class="gc-cd-ico">${getForgedClubSvg(c.id)}</span>
        <span>${c.name}</span>
      </span>
      <span class="gc-cd-yds">${c.carryYds}y</span>
    </button>
  `).join("");
  drawer.innerHTML = `
    <div class="gc-cd-head">
      <span>${lang === "th" ? "เลือกไม้กอล์ฟ" : "Select Club"}</span>
      <button class="gc-cd-close" id="btn-close-club-drawer" type="button" aria-label="ปิด">×</button>
    </div>
    <div class="gc-cd-list">${clubItemsHtml}</div>
  `;
  drawer.querySelector("#btn-close-club-drawer")?.addEventListener("click", () => {
    drawer.classList.add("is-hidden");
  });
  drawer.querySelectorAll(".gc-cd-btn").forEach((b) => {
    b.addEventListener("click", () => {
      selectedClubId = b.dataset.cid;
      drawer.classList.add("is-hidden");
      syncSlingConfig();
      updateBallGuide();
      renderHUD();
    });
  });

  // Booking modal strings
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

// ============================================================================
// REAL 1:1 27-HOLE OVERWORLD MAP MODAL (PAN & ZOOM + 3 REAL LOOPS)
// ============================================================================
const OVERWORLD_IMG = "/assets/maps/overworld_27h.webp?v=20261229d";
const OW_SIZE = 1000;
const OW_CLUBHOUSE = { ox: 0.525, oy: 0.358 };
const OW_ZONES = [
  { code: "C", ox: 0.258, oy: 0.448, th: "ภูเขา C · Nicklaus", en: "Mountain C · Nicklaus", sub: "3,406y · 71–98m" },
  { code: "A", ox: 0.872, oy: 0.382, th: "ทะเลสาบ A · Lake",  en: "Lake A · Reservoir",   sub: "3,663y · 60–69m" },
  { code: "B", ox: 0.482, oy: 0.692, th: "หุบเขา B · Valley",  en: "Valley B · Bowl",      sub: "3,668y · 67–83m" },
];
const OW_CAMERA_FOCUS = {
  ALL: { cx: 500, cy: 500, spanX: 980, spanY: 980 },
  C:   { cx: 280, cy: 390, spanX: 430, spanY: 490 },
  A:   { cx: 836, cy: 585, spanX: 430, spanY: 595 },
  B:   { cx: 590, cy: 615, spanX: 430, spanY: 615 },
};

let owFocusMode = "ALL";
let owSelectedHoleId = null;
let owHoverHoleId = null;
let owHoverCourse = null;
let owScale = 0.36;
let owTx = 0;
let owTy = 0;
let owBoundEvents = false;
let _preloadedOverworld = null;

function preloadOverworldMap() {
  if (_preloadedOverworld) return;
  const im = new Image();
  im.decoding = "sync";
  im.src = OVERWORLD_IMG;
  im.decode?.().catch(() => {});
  _preloadedOverworld = im;
}

function clampOverworldPan(scale, tx, ty) {
  const vp = document.getElementById("ow-viewport");
  if (!vp) return { scale, tx, ty };
  const vw = vp.clientWidth || 350;
  const vh = vp.clientHeight || 420;
  const fitScale = Math.min((vw - 8) / OW_SIZE, (vh - 8) / OW_SIZE);
  const s = Math.max(fitScale * 0.96, Math.min(1.85, scale));
  const mapW = OW_SIZE * s;
  const mapH = OW_SIZE * s;
  const nx = mapW <= vw ? (vw - mapW) * 0.5 : Math.max(vw - mapW - 18, Math.min(18, tx));
  const ny = mapH <= vh ? (vh - mapH) * 0.5 : Math.max(vh - mapH - 18, Math.min(18, ty));
  return { scale: s, tx: nx, ty: ny };
}

function applyOverworldTransform(scale, tx, ty) {
  const clamped = clampOverworldPan(scale, tx, ty);
  owScale = clamped.scale;
  owTx = clamped.tx;
  owTy = clamped.ty;
  const stage = document.getElementById("ow-stage");
  if (stage) stage.style.transform = `translate3d(${Math.round(owTx)}px, ${Math.round(owTy)}px, 0) scale(${owScale.toFixed(4)})`;
}

function focusOverworldMode(mode) {
  owFocusMode = mode;
  const vp = document.getElementById("ow-viewport");
  if (!vp) return;
  const vw = vp.clientWidth || 350;
  const vh = vp.clientHeight || 420;
  const f = OW_CAMERA_FOCUS[mode] || OW_CAMERA_FOCUS.ALL;
  const scale = mode === "ALL"
    ? Math.min((vw - 8) / OW_SIZE, (vh - 8) / OW_SIZE)
    : Math.min((vw - 16) / f.spanX, (vh - 16) / f.spanY);
  applyOverworldTransform(scale, vw * 0.5 - f.cx * scale, vh * 0.5 - f.cy * scale);

  document.querySelectorAll(".gc-ctab").forEach((tab) => tab.classList.toggle("active", tab.dataset.course === mode));
  syncOverworldHighlightState();
}

function updateOverworldDock(holeId, previewOnly = false) {
  const hole = HOLES_27.find((h) => h.id === holeId) || getHole();
  if (!previewOnly) owSelectedHoleId = hole.id;
  document.getElementById("ow-dock-code").textContent = hole.id;
  document.getElementById("ow-dock-meta").textContent = `PAR ${hole.par} · ${hole.blue}y (W ${hole.white}y)`;
  const dElev = (hole.demGreenM ?? 75) - (hole.demTeeM ?? 75);
  const sign = dElev > 0 ? `+${dElev}m` : `${dElev}m`;
  document.getElementById("ow-dock-elev").textContent = `${hole.demTeeM ?? 75}→${hole.demGreenM ?? 75}m (${sign})`;
  document.getElementById("ow-dock-note").textContent = lang === "th" ? hole.noteTh : hole.noteEn;
  document.getElementById("btn-ow-play").textContent = lang === "th" ? `เปิดหลุม ${hole.id} →` : `VIEW ${hole.id} →`;

  if (!previewOnly) syncOverworldHighlightState();
}

function syncOverworldHighlightState() {
  const mode = owFocusMode;
  const hHole = owHoverHoleId;
  const hCourse = owHoverCourse;

  document.querySelectorAll(".gc-ow-hole-g").forEach((el) => {
    const hid = el.dataset.hid;
    const c = el.dataset.course;
    const isHov = hid === hHole;
    const isCourseHov = hCourse === c;
    const isSel = hid === owSelectedHoleId;
    const dimByMode = mode !== "ALL" && c !== mode;
    el.classList.toggle("is-hovered", isHov);
    el.classList.toggle("is-course-hover", isCourseHov && !isHov);
    el.classList.toggle("is-selected", isSel);
    el.classList.toggle("is-dim", Boolean(dimByMode));
  });

  document.querySelectorAll(".gc-ow-node").forEach((el) => {
    const hid = el.dataset.hid;
    const c = el.dataset.course;
    const isSel = hid === owSelectedHoleId;
    const isHov = hid === hHole;
    const dimByMode = mode !== "ALL" && c !== mode;
    el.classList.toggle("is-selected", isSel);
    el.classList.toggle("is-hovered", isHov && !isSel);
    el.classList.toggle("is-dim", Boolean(dimByMode));
  });

  document.querySelectorAll(".gc-ow-zone").forEach((el) => {
    const c = el.dataset.course;
    const dimByMode = mode !== "ALL" && c !== mode;
    el.classList.toggle("is-hovered", hCourse === c);
    el.classList.toggle("is-dim", Boolean(dimByMode));
  });
}

function setOverworldHover(holeId, courseCode) {
  owHoverHoleId = holeId || null;
  owHoverCourse = courseCode || null;
  syncOverworldHighlightState();
  if (owHoverHoleId) {
    updateOverworldDock(owHoverHoleId, true);
  } else if (owSelectedHoleId) {
    updateOverworldDock(owSelectedHoleId, true);
  }
}

let owRenderedLang = null;

function bindOverworldInteractions() {
  if (owBoundEvents) return;
  owBoundEvents = true;
  const vp = document.getElementById("ow-viewport");
  const owPtrs = new Map();
  let dragId = null, sx = 0, sy = 0, startTx = 0, startTy = 0, moved = false;
  let pinchDist = null;

  vp.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".gc-ow-zoom-bar")) return;
    owPtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (owPtrs.size === 2) {
      dragId = null;
      const [p1, p2] = [...owPtrs.values()];
      pinchDist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      moved = true;
      return;
    }
    dragId = e.pointerId;
    sx = e.clientX; sy = e.clientY;
    startTx = owTx; startTy = owTy;
    moved = false;
  });
  window.addEventListener("pointermove", (e) => {
    if (owPtrs.has(e.pointerId)) owPtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (owPtrs.size === 2) {
      const [p1, p2] = [...owPtrs.values()];
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      if (pinchDist && dist > 14) {
        const rect = vp.getBoundingClientRect();
        const mx = (p1.x + p2.x) * 0.5 - rect.left;
        const my = (p1.y + p2.y) * 0.5 - rect.top;
        const nextScale = Math.max(0.32, Math.min(1.85, owScale * (dist / pinchDist)));
        const ratio = nextScale / owScale;
        applyOverworldTransform(nextScale, mx - (mx - owTx) * ratio, my - (my - owTy) * ratio);
        pinchDist = dist;
        vp.dataset.justDragged = String(Date.now());
      }
      return;
    }
    if (dragId === null || e.pointerId !== dragId) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (!moved && Math.hypot(dx, dy) > 6) {
      moved = true;
      vp.classList.add("is-panning");
    }
    if (moved) applyOverworldTransform(owScale, startTx + dx, startTy + dy);
  });
  const endDrag = (e) => {
    if (e) owPtrs.delete(e.pointerId);
    if (owPtrs.size < 2) pinchDist = null;
    if (dragId === null || (e && e.pointerId !== dragId)) return;
    dragId = null;
    vp.classList.remove("is-panning");
    if (moved) vp.dataset.justDragged = String(Date.now());
  };
  window.addEventListener("pointerup", endDrag);
  window.addEventListener("pointercancel", endDrag);

  vp.addEventListener("wheel", (e) => {
    e.preventDefault();
    const rect = vp.getBoundingClientRect();
    const mx = e.clientX - rect.left, my = e.clientY - rect.top;
    const nextScale = Math.max(0.32, Math.min(1.85, owScale * (e.deltaY < 0 ? 1.18 : 0.85)));
    const ratio = nextScale / owScale;
    applyOverworldTransform(nextScale, mx - (mx - owTx) * ratio, my - (my - owTy) * ratio);
  }, { passive: false });

  const zoomCenter = (mult) => {
    const vw = vp.clientWidth || 350, vh = vp.clientHeight || 420;
    const nextScale = owScale * mult;
    const ratio = nextScale / owScale;
    applyOverworldTransform(nextScale, vw * 0.5 - (vw * 0.5 - owTx) * ratio, vh * 0.5 - (vh * 0.5 - owTy) * ratio);
  };
  document.getElementById("btn-ow-zin").addEventListener("click", () => zoomCenter(1.28));
  document.getElementById("btn-ow-zout").addEventListener("click", () => zoomCenter(0.78));
  document.getElementById("btn-ow-zfit").addEventListener("click", () => focusOverworldMode("ALL"));
  document.getElementById("btn-ow-play").addEventListener("click", () => {
    const idx = HOLES_27.findIndex((h) => h.id === owSelectedHoleId);
    document.getElementById("map-modal").classList.add("is-hidden");
    if (idx >= 0) loadHole(idx, "drone");
  });
}

function render27HoleModal(resetFocus = false) {
  bindOverworldInteractions();
  document.getElementById("map-modal-title").textContent =
    lang === "th" ? "แผนที่สนามจริง 27 หลุม" : "Kaeng Krachan 27-Hole Real Map";

  const tabLabels = {
    ALL: lang === "th" ? "27 หลุม" : "All 27H",
    C:   lang === "th" ? "ภูเขา C" : "Mtn C",
    A:   lang === "th" ? "ทะเลสาบ A" : "Lake A",
    B:   lang === "th" ? "หุบเขา B" : "Valley B",
  };
  document.querySelectorAll(".gc-ctab").forEach((tab) => {
    const code = tab.dataset.course;
    const dot = code === "ALL" ? "" : `<span class="gc-tab-dot ${code.toLowerCase()}"></span>`;
    tab.innerHTML = `${dot}<span>${tabLabels[code]}</span>`;
  });

  const curId = owSelectedHoleId || getHole().id;
  const world = document.getElementById("ow-world");
  const vp = document.getElementById("ow-viewport");

  if (world.childElementCount === 0 || owRenderedLang !== lang) {
    owRenderedLang = lang;
    const zonesHtml = OW_ZONES.map((z) => `
      <button class="gc-ow-zone" data-course="${z.code}" type="button" style="left:${z.ox * 100}%;top:${z.oy * 100}%">
        <strong><span class="gc-tab-dot ${z.code.toLowerCase()}"></span>${lang === "th" ? z.th : z.en}</strong>
        <span>${z.sub}</span>
      </button>
    `).join("");

    const nodesHtml = HOLES_27.map((h) => {
      const [ox, oy] = h.mapPos || [0.5, 0.5];
      const sc = scoreMap[h.id];
      const diff = sc ? sc.strokes - h.par : null;
      const isSel = h.id === curId;
      const cls = ["gc-ow-node", `course-${h.course}`, isSel ? "is-selected" : "", sc ? "is-done" : ""].filter(Boolean).join(" ");
      const miniScore = sc ? `<span class="gc-ow-score">${formatToPar(diff)}</span>` : "";

      return `
        <button class="${cls}" data-hid="${h.id}" data-course="${h.course}" type="button" style="left:${ox * 100}%;top:${oy * 100}%">
          <div class="gc-ow-orb">
            <span class="gc-ow-code">${h.id}</span>
            ${miniScore}
          </div>
        </button>
      `;
    }).join("");

    const holesSvg = OVERWORLD_HOLE_SHAPES.map((s) => `
      <g class="gc-ow-hole-g course-${s.course}" data-hid="${s.id}" data-course="${s.course}">
        <path class="gc-ow-hole-hit" d="${s.d}" />
        <path class="gc-ow-hole-center" d="${s.centerD}" />
      </g>
    `).join("");

    world.innerHTML = `
      <img class="gc-ow-bg" src="${OVERWORLD_IMG}" alt="Kaeng Krachan 27-Hole Real Satellite Map" width="1000" height="1000" decoding="sync" draggable="false" />
      <svg class="gc-ow-svg" viewBox="0 0 1000 1000" aria-hidden="true">
        ${holesSvg}
      </svg>
      <div class="gc-ow-clubhouse" style="left:${OW_CLUBHOUSE.ox * 100}%;top:${OW_CLUBHOUSE.oy * 100}%">
        <span class="gc-ow-hub-dot"></span>
        <span class="gc-ow-hub-pill">CLUBHOUSE · 95m</span>
      </div>
      ${zonesHtml}
      ${nodesHtml}
    `;

    const selectOrOpenHole = (hid) => {
      if (Date.now() - Number(vp.dataset.justDragged || 0) < 180) return;
      // Clear any residual hover so touch taps never leave two holes glowing simultaneously!
      owHoverHoleId = null;
      owHoverCourse = null;
      // 2nd tap on already-previewed hole opens it immediately; 1st tap only highlights + previews dock with ZERO jump-zoom!
      if (hid === owSelectedHoleId) {
        const idx = HOLES_27.findIndex((h) => h.id === hid);
        document.getElementById("map-modal").classList.add("is-hidden");
        if (idx >= 0) loadHole(idx, "drone");
        return;
      }
      updateOverworldDock(hid);
    };

    // Mouse-only hover prevents stuck ghost hover states & text flicker on iOS/Android touch taps
    world.querySelectorAll(".gc-ow-hole-g").forEach((g) => {
      const hid = g.dataset.hid;
      const hit = g.querySelector(".gc-ow-hole-hit");
      hit.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") setOverworldHover(hid, null); });
      hit.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && owHoverHoleId === hid) setOverworldHover(null, null); });
      hit.addEventListener("click", () => selectOrOpenHole(hid));
    });

    world.querySelectorAll(".gc-ow-zone").forEach((btn) => {
      const c = btn.dataset.course;
      btn.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") setOverworldHover(null, c); });
      btn.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && owHoverCourse === c) setOverworldHover(null, null); });
      btn.addEventListener("click", () => {
        if (Date.now() - Number(vp.dataset.justDragged || 0) < 180) return;
        owHoverHoleId = null;
        owHoverCourse = null;
        focusOverworldMode(c);
      });
    });

    world.querySelectorAll(".gc-ow-node").forEach((btn) => {
      const hid = btn.dataset.hid;
      btn.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") setOverworldHover(hid, null); });
      btn.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && owHoverHoleId === hid) setOverworldHover(null, null); });
      btn.addEventListener("click", () => selectOrOpenHole(hid));
    });
  } else {
    // Fast in-place score badge refresh without nuking DOM or flashing map image
    world.querySelectorAll(".gc-ow-node").forEach((btn) => {
      const hid = btn.dataset.hid;
      const h = HOLES_27.find((item) => item.id === hid);
      const sc = scoreMap[hid];
      btn.classList.toggle("is-done", Boolean(sc));
      const orb = btn.querySelector(".gc-ow-orb");
      if (!orb || !h) return;
      let scEl = orb.querySelector(".gc-ow-score");
      if (sc) {
        if (!scEl) {
          scEl = document.createElement("span");
          scEl.className = "gc-ow-score";
          orb.appendChild(scEl);
        }
        scEl.textContent = formatToPar(sc.strokes - h.par);
      } else if (scEl) {
        scEl.remove();
      }
    });
  }

  owHoverHoleId = null;
  owHoverCourse = null;
  updateOverworldDock(curId);
  focusOverworldMode(resetFocus ? "ALL" : owFocusMode);
}

// ============================================================================
// SPATIAL CLUBHOUSE RANK / LEADERBOARD MODAL
// ============================================================================
function getCourseBenchmarks(courseCode) {
  const isAll = courseCode === "ALL";
  const maxH = isAll ? 27 : 9;
  return [
    {
      id: `bm-scratch-${courseCode}`,
      name: lang === "th" ? "เป้าหมายแชมเปียนชิพ (Scratch)" : "Championship Scratch Target",
      sub: lang === "th" ? "เกณฑ์อ้างอิงนักกอล์ฟระดับทัวร์" : "Official Course Target · Tour Scratch",
      diff: isAll ? -4 : -2,
      holes: maxH,
      totalHoles: maxH,
      kind: "benchmark",
    },
    {
      id: `bm-par-${courseCode}`,
      name: lang === "th" ? `มาตรฐานพาร์สนาม (Par ${isAll ? 108 : 36})` : `Course Par Standard (Par ${isAll ? 108 : 36})`,
      sub: lang === "th" ? "เกณฑ์พาร์ทางการ แก่งกระจาน" : "Kaeng Krachan Official Par",
      diff: 0,
      holes: maxH,
      totalHoles: maxH,
      kind: "benchmark",
    },
    {
      id: `bm-hcp10-${courseCode}`,
      name: lang === "th" ? "ระดับซิงเกิลแฮนดิแคป (HCP 10)" : "Single-Digit Club Tier (HCP 10)",
      sub: lang === "th" ? "เกณฑ์เฉลี่ยนักกอล์ฟประจำคลับ" : "Club Member Benchmark",
      diff: isAll ? 10 : 3,
      holes: maxH,
      totalHoles: maxH,
      kind: "benchmark",
    },
    {
      id: `bm-hcp18-${courseCode}`,
      name: lang === "th" ? "ระดับออกรอบวันหยุด (HCP 18)" : "Weekend Resort Tier (HCP 18)",
      sub: lang === "th" ? "เกณฑ์อ้างอิงโบกี้กอล์ฟ" : "Bogey Golfer Reference",
      diff: isAll ? 18 : 6,
      holes: maxH,
      totalHoles: maxH,
      kind: "benchmark",
    },
  ];
}

function getRankTierLabel(playedCount, diff) {
  if (playedCount === 0) return lang === "th" ? "พร้อมจัดอันดับ" : "UNRANKED";
  const per9 = (diff / playedCount) * 9;
  if (per9 <= -1.5) return "TOUR PRO";
  if (per9 <= 0.5) return "SCRATCH";
  if (per9 <= 4.5) return "SINGLE HCP";
  if (per9 <= 9.5) return "CLUB PLAYER";
  return "CHALLENGER";
}

function computeCourseStats(courseCode) {
  const list = courseCode === "ALL" ? HOLES_27 : getCourseHoles(courseCode);
  const played = list.filter((h) => scoreMap[h.id]);
  const diff = played.reduce((acc, h) => acc + (scoreMap[h.id].strokes - h.par), 0);
  return { playedCount: played.length, totalHoles: list.length, diff };
}

function buildRankRows(courseCode, currentName) {
  const me = computeCourseStats(courseCode);
  const rows = [...getCourseBenchmarks(courseCode)];

  // Include local saved rounds & friend challengers for this filter
  for (const r of rankBoard) {
    if (courseCode === "ALL" || r.course === courseCode || r.course === "ALL") {
      rows.push({
        id: r.id,
        name: r.name,
        sub: r.kind === "challenger"
          ? (lang === "th" ? `คำท้าจากหลุม ${r.note || "C3"}` : `Friend Challenge · ${r.note || "C3"}`)
          : (lang === "th" ? "สถิติที่บันทึกไว้ในเครื่องนี้" : "Saved Clubhouse Round"),
        diff: r.diff,
        holes: r.holes,
        totalHoles: r.totalHoles || (courseCode === "ALL" ? 27 : 9),
        kind: r.kind,
        removable: true,
      });
    }
  }

  // Insert live player row
  rows.push({
    id: "__you__",
    name: currentName,
    sub: me.playedCount > 0
      ? (lang === "th" ? `สกอร์สดปัจจุบัน · เล่นแล้ว ${me.playedCount}/${me.totalHoles} หลุม` : `Live Round · ${me.playedCount}/${me.totalHoles} Holes`)
      : (lang === "th" ? "ยังไม่จบรอบ — ตีลงหลุมแรกเพื่อจัดอันดับจริง" : "Finish your first hole to post a live score"),
    diff: me.playedCount > 0 ? me.diff : 999,
    holes: me.playedCount,
    totalHoles: me.totalHoles,
    kind: "you",
  });

  // Sort: lowest Score-to-Par first, then more holes completed first
  rows.sort((a, b) => {
    if (a.diff !== b.diff) return a.diff - b.diff;
    if (b.holes !== a.holes) return b.holes - a.holes;
    return a.kind === "you" ? -1 : 1;
  });

  const myIndex = rows.findIndex((r) => r.kind === "you");
  return { rows, myPos: myIndex >= 0 ? myIndex + 1 : rows.length, me };
}

let rankEventsBound = false;
function renderRankModal() {
  const nameInput = document.getElementById("input-player-name");
  const defaultName = lang === "th" ? "โปรแก่งกระจาน" : "KKCC Golfer";
  if (!nameInput.value) nameInput.value = playerName || defaultName;
  const activeName = nameInput.value.trim() || defaultName;

  document.getElementById("rank-modal-kicker").textContent =
    lang === "th" ? "แก่งกระจาน 27 หลุม · ตารางอันดับคลับเฮาส์" : "KAENG KRACHAN · CLUBHOUSE LEADERBOARD";
  document.getElementById("share-modal-title").textContent =
    lang === "th" ? "อันดับและสถิติสนาม 27 หลุม" : "Clubhouse Rank & Standings";
  document.getElementById("lbl-rank-score").textContent = lang === "th" ? "สกอร์" : "To Par";
  document.getElementById("lbl-rank-holes").textContent = lang === "th" ? "หลุม" : "Holes";
  document.getElementById("lbl-rank-fw").textContent = lang === "th" ? "แฟร์เวย์" : "Fairway";
  document.getElementById("lbl-rcol-player").textContent = lang === "th" ? "ผู้เล่น / เกณฑ์สนาม" : "Player / Benchmark";
  document.getElementById("lbl-rcol-holes").textContent = lang === "th" ? "หลุม" : "Holes";
  document.getElementById("lbl-rcol-score").textContent = lang === "th" ? "สกอร์" : "Score";
  document.getElementById("btn-save-rank").textContent = lang === "th" ? "บันทึกสกอร์ขึ้นบอร์ด" : "Post Score to Rank";
  document.getElementById("btn-open-olympic-from-rank").textContent = lang === "th" ? "ใบสกอร์" : "Scorecard";
  document.getElementById("btn-download-card").textContent = lang === "th" ? "การ์ด PNG" : "PNG Card";
  document.getElementById("btn-copy-emoji").textContent = lang === "th" ? "ส่ง LINE" : "Copy LINE";
  document.getElementById("btn-copy-link").textContent = lang === "th" ? "ท้าเพื่อน" : "Challenge";

  // Course filter tabs
  const tabLabels = {
    ALL: lang === "th" ? "27 หลุม" : "All 27H",
    C:   lang === "th" ? "ภูเขา C" : "Mtn C",
    A:   lang === "th" ? "ทะเลสาบ A" : "Lake A",
    B:   lang === "th" ? "หุบเขา B" : "Valley B",
  };
  document.querySelectorAll(".sp-rtab").forEach((btn) => {
    const c = btn.dataset.rcourse;
    btn.classList.toggle("active", c === rankFilterCourse);
    const dot = c === "ALL" ? "" : `<span class="gc-tab-dot ${c.toLowerCase()}"></span>`;
    btn.innerHTML = `${dot}<span>${tabLabels[c]}</span>`;
  });

  const { rows, myPos, me } = buildRankRows(rankFilterCourse, activeName);
  const tier = getRankTierLabel(me.playedCount, me.diff);

  // Real Fairway accuracy from shotLog
  const totalShots = shotLog.length;
  const fwPct = totalShots > 0 ? `${Math.round((shotLog.filter((s) => s.outcome === "fw").length / totalShots) * 100)}%` : "—";

  // Hero strip
  document.getElementById("rank-my-pos").textContent = me.playedCount > 0 ? `#${myPos}` : "—";
  document.getElementById("rank-my-tier").textContent = tier;
  const scoreEl = document.getElementById("rank-my-score");
  scoreEl.textContent = me.playedCount > 0 ? formatToPar(me.diff) : "—";
  scoreEl.classList.toggle("is-under", me.playedCount > 0 && me.diff <= 0);
  document.getElementById("rank-my-holes").textContent = `${me.playedCount}/${me.totalHoles}`;
  document.getElementById("rank-my-fw").textContent = fwPct;

  // Standings rows
  const esc = (str) => String(str).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const listEl = document.getElementById("rank-list");
  listEl.innerHTML = rows.map((r, idx) => {
    const posStr = r.diff === 999 ? "—" : String(idx + 1).padStart(2, "0");
    const isYou = r.kind === "you";
    const isTop1 = idx === 0 && r.diff !== 999;
    const tagText =
      r.kind === "you" ? (lang === "th" ? "คุณ · สด" : "YOU · LIVE") :
      r.kind === "challenger" ? (lang === "th" ? "คำท้าเพื่อน" : "CHALLENGER") :
      r.kind === "saved" ? (lang === "th" ? "บันทึกไว้" : "SAVED") :
      (lang === "th" ? "เกณฑ์สนาม" : "BENCHMARK");
    const tagCls =
      r.kind === "you" ? "tag-you" :
      r.kind === "challenger" ? "tag-challenger" :
      r.kind === "saved" ? "tag-saved" : "";
    const scoreStr = r.diff === 999 ? "—" : formatToPar(r.diff);
    const scoreCls = r.diff === 999 ? "" : r.diff < 0 ? "is-under" : r.diff > 0 ? "is-over" : "";
    const delBtn = r.removable
      ? `<button class="sp-rr-del" data-del-rank="${esc(r.id)}" type="button" title="ลบรายการ">×</button>`
      : "";

    return `
      <div class="sp-rank-row ${isYou ? "is-you" : ""} ${isTop1 ? "is-top1" : ""}">
        <div class="sp-rr-pos">${posStr}</div>
        <div class="sp-rr-name-wrap">
          <div class="sp-rr-name-line">
            <span class="sp-rr-name">${esc(r.name)}</span>
            <span class="sp-rr-tag ${tagCls}">${tagText}</span>
          </div>
          <span class="sp-rr-sub">${esc(r.sub)}</span>
        </div>
        <div class="sp-rr-holes">${r.holes}/${r.totalHoles}</div>
        <div class="sp-rr-score-cell">
          <span class="sp-rr-score ${scoreCls}">${scoreStr}</span>
          ${delBtn}
        </div>
      </div>
    `;
  }).join("");

  listEl.querySelectorAll("[data-del-rank]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.delRank;
      rankBoard = rankBoard.filter((item) => item.id !== id);
      saveJson(RANK_BOARD_KEY, rankBoard);
      renderRankModal();
    });
  });

  // 3-Course progress tiles
  const coursesEl = document.getElementById("rank-courses-grid");
  const cList = [
    { code: "C", name: lang === "th" ? "ภูเขา C" : "Mountain C" },
    { code: "A", name: lang === "th" ? "ทะเลสาบ A" : "Lake A" },
    { code: "B", name: lang === "th" ? "หุบเขา B" : "Valley B" },
  ];
  coursesEl.innerHTML = cList.map((c) => {
    const st = computeCourseStats(c.code);
    return `
      <button class="sp-rc-tile ${rankFilterCourse === c.code ? "is-active" : ""}" data-rcjump="${c.code}" type="button">
        <div class="sp-rc-top">
          <span class="sp-rc-name"><span class="gc-tab-dot ${c.code.toLowerCase()}"></span>${c.name}</span>
          <span class="sp-rc-score">${st.playedCount > 0 ? formatToPar(st.diff) : "—"}</span>
        </div>
        <span class="sp-rc-meta">${st.playedCount}/9 ${lang === "th" ? "หลุม" : "Holes"}</span>
      </button>
    `;
  }).join("");
  coursesEl.querySelectorAll("[data-rcjump]").forEach((btn) => {
    btn.addEventListener("click", () => {
      rankFilterCourse = rankFilterCourse === btn.dataset.rcjump ? "ALL" : btn.dataset.rcjump;
      renderRankModal();
    });
  });

  // Transparent disclosure (Anti-Potemkin: clearly states local standings + official course benchmarks)
  document.getElementById("rank-footnote").textContent =
    lang === "th"
      ? "จัดอันดับสดเทียบเกณฑ์พาร์ทางการของสนาม + สถิติในเครื่องและคำท้าจากลิงก์เพื่อน (Local Board · พร้อมเชื่อมต่อฐานข้อมูลกลางของสนาม)"
      : "Live standings compare your round against official course par benchmarks, locally saved rounds, and friend challenge links.";
}

function bindRankModalEvents() {
  if (rankEventsBound) return;
  rankEventsBound = true;

  const nameInput = document.getElementById("input-player-name");
  nameInput.addEventListener("input", () => {
    playerName = nameInput.value.trim().slice(0, 20);
    saveJson(PLAYER_NAME_KEY, playerName);
    renderRankModal();
  });

  document.querySelectorAll(".sp-rtab").forEach((btn) => {
    btn.addEventListener("click", () => {
      rankFilterCourse = btn.dataset.rcourse;
      renderRankModal();
    });
  });

  document.getElementById("btn-save-rank").addEventListener("click", () => {
    const defaultName = lang === "th" ? "โปรแก่งกระจาน" : "KKCC Golfer";
    const pName = (nameInput.value.trim() || defaultName).slice(0, 20);
    const st = computeCourseStats(rankFilterCourse);
    const btn = document.getElementById("btn-save-rank");
    if (st.playedCount === 0) {
      btn.textContent = lang === "th" ? "ตีจบอย่างน้อย 1 หลุมก่อน" : "Finish 1 hole first";
      setTimeout(() => renderRankModal(), 1600);
      return;
    }
    rankBoard.unshift({
      id: `sv-${Date.now()}`,
      name: pName,
      diff: st.diff,
      holes: st.playedCount,
      totalHoles: st.totalHoles,
      course: rankFilterCourse,
      kind: "saved",
      ts: Date.now(),
    });
    rankBoard = rankBoard.slice(0, 20);
    saveJson(RANK_BOARD_KEY, rankBoard);
    renderRankModal();
    btn.textContent = lang === "th" ? "บันทึกขึ้นบอร์ดแล้ว!" : "Posted to Rank!";
    setTimeout(() => renderRankModal(), 1600);
  });

  document.getElementById("btn-copy-emoji").addEventListener("click", async () => {
    const hole = getHole();
    const pName = nameInput.value.trim() || "KKCC Golfer";
    const txt = buildEmojiScorecard(pName, scoreMap, hole.id, lang);
    try { await navigator.clipboard.writeText(txt); } catch { window.prompt("Copy Emoji Scorecard:", txt); }
    const btn = document.getElementById("btn-copy-emoji");
    btn.textContent = lang === "th" ? "คัดลอกแล้ว!" : "Copied!";
    setTimeout(() => renderRankModal(), 1600);
  });

  document.getElementById("btn-copy-link").addEventListener("click", async () => {
    const hole = getHole();
    const pName = nameInput.value.trim() || "KKCC Golfer";
    const st = computeCourseStats("ALL");
    const url = buildChallengeUrl(pName, hole.id, st.diff);
    try { await navigator.clipboard.writeText(url); } catch { window.prompt("Copy Challenge URL:", url); }
    const btn = document.getElementById("btn-copy-link");
    btn.textContent = lang === "th" ? "คัดลอกลิงก์แล้ว!" : "Link Copied!";
    setTimeout(() => renderRankModal(), 1600);
  });

  document.getElementById("btn-download-card").addEventListener("click", async () => {
    const hole = getHole();
    const pName = nameInput.value.trim() || "KKCC Golfer";
    const { myPos, me } = buildRankRows("ALL", pName);
    const tier = getRankTierLabel(me.playedCount, me.diff);
    if (!latestSnapshotDataUrl) {
      renderer.render(scene, camera);
      try { latestSnapshotDataUrl = renderer.domElement.toDataURL("image/jpeg", 0.86); } catch {}
    }
    const cardCanvas = await renderSocialScorecardCanvas({
      playerName: pName,
      scoreMap,
      activeHole: hole,
      lang,
      snapshotDataUrl: latestSnapshotDataUrl,
      rankPos: myPos,
      rankTier: tier,
    });
    const a = document.createElement("a");
    a.download = `kaeng-krachan-rank-${hole.id}.png`;
    a.href = cardCanvas.toDataURL("image/png");
    a.click();
  });
}

async function openShareModal() {
  bindRankModalEvents();
  if (!latestSnapshotDataUrl) {
    renderer.render(scene, camera);
    try { latestSnapshotDataUrl = renderer.domElement.toDataURL("image/jpeg", 0.86); } catch {}
  }
  renderRankModal();
  document.getElementById("share-modal").classList.remove("is-hidden");
}

// ============================================================================
// UI EVENT WIRING (ZERO DEAD CONTROLS!)
// ============================================================================
const openMapModal = () => {
  owSelectedHoleId = getHole().id;
  document.getElementById("map-modal").classList.remove("is-hidden");
  render27HoleModal(true);
};

const goToMainHome = () => {
  document.getElementById("map-modal").classList.add("is-hidden");
  document.getElementById("share-modal").classList.add("is-hidden");
  document.getElementById("olympic-modal").classList.add("is-hidden");
  document.getElementById("event-modal").classList.add("is-hidden");
  document.getElementById("book-modal").classList.add("is-hidden");
  document.getElementById("mp-modal").classList.add("is-hidden");
  document.getElementById("club-drawer").classList.add("is-hidden");
  toggleMobileSheet(false);
  droneOrbitOffset = 0;
  droneZoomScale = 1.0;
  dronePanX = 0;
  dronePanZ = 0;
  setMode("drone");
};

document.getElementById("hud-live-badge").addEventListener("click", () => fetchKaengKrachanWeather(true));
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && Date.now() - liveWeather.fetchedAt > 180_000) {
    fetchKaengKrachanWeather(false);
  }
});

document.getElementById("btn-brand-map").addEventListener("click", goToMainHome);
document.getElementById("nav-map").addEventListener("click", openMapModal);
document.getElementById("btn-hub-hole").addEventListener("click", openMapModal);
document.getElementById("btn-close-map").addEventListener("click", () => document.getElementById("map-modal").classList.add("is-hidden"));

document.getElementById("nav-tactics").addEventListener("click", goToMainHome);
document.getElementById("nav-score").addEventListener("click", () => openEventModal());

document.getElementById("btn-enter-play").addEventListener("click", () => {
  setMode("sling");
  if (mp?.inRoom) {
    const hole = getHole();
    mp.sendBallPosThrottled(hole.id, physics.pos, physics.getDistanceToPinM(hole), "aiming", true);
  }
});
document.getElementById("btn-exit-course").addEventListener("click", () => {
  if (physics.state !== "idle") {
    const hole = getHole();
    const safe = physics.lastSafePos || hole.tee;
    physics.placeBall(hole, safe.x, safe.z);
    syncBallVisual();
  }
  document.getElementById("holed-bar").classList.add("is-hidden");
  hideCallout();
  setMode("drone");
});
document.getElementById("btn-back-drone").addEventListener("click", () => {
  if (camMode !== "scout") {
    dronePanX = 0;
    dronePanZ = 0;
  }
  setMode(camMode === "scout" ? "sling" : "scout");
});
document.getElementById("btn-take-shot").addEventListener("click", () => setMode("sling"));
document.getElementById("btn-cam-toggle").addEventListener("click", () => setMode(camMode === "aim" ? "sling" : "aim"));

document.getElementById("btn-prev-hole").addEventListener("click", () => loadHole(currentHoleIdx - 1, "drone"));
document.getElementById("btn-next-hole-dock").addEventListener("click", () => loadHole(currentHoleIdx + 1, "drone"));
document.getElementById("btn-next-hole").addEventListener("click", () => {
  if (mp?.inRoom && !mp.isHost) return;
  loadHole(currentHoleIdx + 1, "sling");
});
document.getElementById("btn-retry").addEventListener("click", () => loadHole(currentHoleIdx, "sling", { isRetry: true }));

document.getElementById("btn-zoom-in").addEventListener("click", () => adjustCameraZoom(0.84));
document.getElementById("btn-zoom-out").addEventListener("click", () => adjustCameraZoom(1.18));
document.getElementById("btn-play-zin").addEventListener("click", () => adjustCameraZoom(0.82));
document.getElementById("btn-play-zout").addEventListener("click", () => adjustCameraZoom(1.20));

document.getElementById("btn-apply-tip").addEventListener("click", (e) => {
  const rec = e.currentTarget.dataset.recClub;
  if (rec) selectedClubId = rec;
  setMode("sling");
});

const toggleClubDrawer = () => document.getElementById("club-drawer").classList.toggle("is-hidden");
document.getElementById("btn-club-cycle").addEventListener("click", toggleClubDrawer);
document.getElementById("btn-club-toggle").addEventListener("click", toggleClubDrawer);
document.addEventListener("pointerdown", (e) => {
  const drawer = document.getElementById("club-drawer");
  if (!drawer || drawer.classList.contains("is-hidden")) return;
  if (e.target.closest("#club-drawer, #btn-club-cycle, #btn-club-toggle")) return;
  drawer.classList.add("is-hidden");
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    document.getElementById("club-drawer")?.classList.add("is-hidden");
    document.getElementById("olympic-modal")?.classList.add("is-hidden");
    document.getElementById("event-modal")?.classList.add("is-hidden");
  }
});

const toggleMobileSheet = (force) => {
  const drawer = document.getElementById("telemetry-drawer");
  const isOpen = typeof force === "boolean"
    ? drawer.classList.toggle("sheet-open", force)
    : drawer.classList.toggle("sheet-open");
  if (!isOpen) document.getElementById("club-drawer")?.classList.add("is-hidden");
};
document.getElementById("btn-ms-open-sheet").addEventListener("click", () => toggleMobileSheet());
document.getElementById("btn-close-sheet").addEventListener("click", () => toggleMobileSheet(false));
document.getElementById("canvas-wrap").addEventListener("pointerdown", () => {
  if (document.getElementById("telemetry-drawer").classList.contains("sheet-open")) {
    toggleMobileSheet(false);
  }
});

document.querySelectorAll(".gc-ctab").forEach((tab) => {
  const code = tab.dataset.course;
  tab.addEventListener("pointerenter", (e) => {
    if (e.pointerType === "mouse" && code !== "ALL") setOverworldHover(null, code);
  });
  tab.addEventListener("pointerleave", (e) => {
    if (e.pointerType === "mouse" && owHoverCourse === code) setOverworldHover(null, null);
  });
  tab.addEventListener("click", () => {
    setOverworldHover(null, null);
    focusOverworldMode(code);
    if (code !== "ALL") {
      const firstH = getCourseHoles(code)[0];
      if (firstH && HOLES_27.find((h) => h.id === owSelectedHoleId)?.course !== code) {
        updateOverworldDock(firstH.id);
      }
    }
  });
});

document.getElementById("btn-holed-share").addEventListener("click", () => openOlympicModal());
document.getElementById("btn-play-scorecard").addEventListener("click", () => openOlympicModal());
document.getElementById("btn-close-olympic").addEventListener("click", closeOlympicModal);
document.getElementById("olympic-modal").addEventListener("click", (e) => {
  if (e.target === e.currentTarget) closeOlympicModal();
});
document.getElementById("btn-close-event").addEventListener("click", closeEventModal);
document.getElementById("event-modal").addEventListener("click", (e) => {
  if (e.target === e.currentTarget) closeEventModal();
});
document.querySelectorAll("[data-evtab]").forEach((btn) => {
  btn.addEventListener("click", () => {
    eventFilterTab = btn.dataset.evtab;
    renderEventModal();
  });
});
document.getElementById("btn-oly-to-rank").addEventListener("click", () => {
  closeOlympicModal();
  openShareModal();
});
document.getElementById("btn-open-olympic-from-rank").addEventListener("click", () => {
  document.getElementById("share-modal").classList.add("is-hidden");
  openOlympicModal();
});
document.querySelectorAll("[data-ocourse]").forEach((btn) => {
  btn.addEventListener("click", () => {
    olympicModalCourse = btn.dataset.ocourse;
    renderOlympicModal();
  });
});
document.getElementById("btn-close-share").addEventListener("click", () => document.getElementById("share-modal").classList.add("is-hidden"));
document.getElementById("btn-open-book").addEventListener("click", () => document.getElementById("book-modal").classList.remove("is-hidden"));
document.getElementById("btn-close-book").addEventListener("click", () => document.getElementById("book-modal").classList.add("is-hidden"));

document.getElementById("btn-lang").addEventListener("click", () => {
  lang = lang === "th" ? "en" : "th";
  document.documentElement.lang = lang;
  renderHUD();
  renderMultiplayerUI();
  if (!mp?.inRoom && isHoledOut && !document.getElementById("holed-bar").classList.contains("is-hidden")) {
    const hole = getHole();
    renderSoloPostHoleOlympic(hole, strokesOnHole, getScoreBadge(strokesOnHole, hole.par));
  }
  if (!document.getElementById("share-modal").classList.contains("is-hidden")) {
    renderRankModal();
  }
  if (!document.getElementById("event-modal").classList.contains("is-hidden")) {
    renderEventModal();
  }
});

document.getElementById("btn-mute").addEventListener("click", () => {
  audio.muted = !audio.muted;
  document.getElementById("icon-vol-on").classList.toggle("is-hidden", audio.muted);
  document.getElementById("icon-vol-off").classList.toggle("is-hidden", !audio.muted);
});

document.getElementById("btn-accept-challenge").addEventListener("click", () => {
  document.getElementById("challenge-banner").classList.add("is-hidden");
  setMode("sling");
});

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    document.getElementById("map-modal").classList.add("is-hidden");
    document.getElementById("share-modal").classList.add("is-hidden");
    document.getElementById("book-modal").classList.add("is-hidden");
    document.getElementById("mp-modal").classList.add("is-hidden");
    document.getElementById("club-drawer").classList.add("is-hidden");
    toggleMobileSheet(false);
  }
});

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.fov = window.innerWidth < 768 ? 50 : 42;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  sling.resize();
});

// ============================================================================
// MAIN 60FPS RENDER LOOP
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
    p.vy -= (p.grav ?? 9.81) * dt;
    p.mesh.position.x += p.vx * dt;
    p.mesh.position.y += p.vy * dt;
    p.mesh.position.z += p.vz * dt;
    p.mat.opacity = Math.max(0, Math.min(1, p.life));
    if (p.life <= 0) {
      scene.remove(p.mesh);
      particles.splice(i, 1);
    }
  }

  if (camMode === "flight") {
    const ev = physics.step(hole, dt, getWindVecMps(), (kind, pos) => spawnBurst(kind, pos));
    syncBallVisual(dt);
    if (mp?.inRoom) {
      mp.sendBallPosThrottled(hole.id, physics.pos, physics.getDistanceToPinM(hole), "flight");
    }
    if (physics.trailPoints.length >= 2) {
      tracerGeo.setFromPoints(physics.trailPoints);
      tracerGeo.computeBoundingSphere();
      updateFlightComet(physics.trailPoints);
    }
    if (ev) onBallEvent(ev);
  } else {
    syncBallVisual(dt);
  }

  if (typeof remoteGolfers !== "undefined" && remoteGolfers) {
    const inMpPlay = mp?.inRoom && (camMode === "sling" || camMode === "aim" || camMode === "scout" || camMode === "flight");
    remoteGolfers.update(dt, camera, activeWorld, hole, {
      ghostMode: Boolean(inMpPlay && mp.isMyTurn),
      activePlayerId: inMpPlay && !mp.isMyTurn && mp.turnPlayerId ? mp.turnPlayerId : null,
      selfPos: physics.pos,
    });
  }

  computeCameraTargets(dt);
  const specFly = Boolean(mp?.inRoom && !mp.isMyTurn && mp.turnPlayerId && remoteGolfers?.getPeerFlightState(mp.turnPlayerId)?.isFlying);
  const posK = (camMode === "flight" || specFly) ? 1 - Math.exp(-9.5 * dt) : 1 - Math.exp(-6.5 * dt);
  const lookK = (camMode === "flight" || specFly) ? 1 - Math.exp(-18.0 * dt) : 1 - Math.exp(-8.5 * dt);
  camera.position.lerp(desiredCamPos, posK);
  smoothLook.lerp(desiredCamLook, lookK);
  camera.lookAt(smoothLook);

  // Screen-space ball framing guard in Play / Flight modes (skip when spectating friend's turn!)
  const isMyPlayCam = !mp?.inRoom || mp.isMyTurn;
  if (ballMesh.visible && isMyPlayCam && (camMode === "flight" || camMode === "sling")) {
    ballNdcVec.copy(ballMesh.position).project(camera);
    if (camMode === "flight") {
      if (ballNdcVec.z > 1 || Math.abs(ballNdcVec.x) > 0.48 || ballNdcVec.y < -0.42 || ballNdcVec.y > 0.48) {
        smoothLook.lerp(ballMesh.position, 0.72);
        camera.lookAt(smoothLook);
      }
    } else if (camMode === "sling") {
      // Keep the 3D ball cleanly visible above the elevated pull-back sling on both desktop & mobile!
      if (ballNdcVec.y < -0.18 || ballNdcVec.y > 0.08) {
        const err = ballNdcVec.y < -0.18 ? (ballNdcVec.y + 0.12) : (ballNdcVec.y - 0.02);
        slingLookBiasY = THREE.MathUtils.clamp(slingLookBiasY + err * 24.0 * dt, -14.0, 8.0);
      }
    }
  }

  renderer.render(scene, camera);
  updateProjectedAR();
  sling.render(dt);
}

// ============================================================================
// REAL-TIME SIMULTANEOUS MULTIPLAYER CONTROLLER (2-4 FRIENDS, LIVE 3D SYNC)
// ============================================================================
function escapeHtml(raw) {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const remoteGolfers = new RemoteGolfers3D(scene, document.getElementById("mp-ar-layer"), {
  audio,
  onBurst: (kind, pos) => spawnBurst(kind, pos),
});
let mpToastTimer = null;

function showMpToast(text, colorHex = "#D2FA28", ms = 3200) {
  const el = document.getElementById("mp-toast");
  document.getElementById("mp-toast-dot").style.background = colorHex || "#D2FA28";
  document.getElementById("mp-toast-text").textContent = text;
  el.classList.remove("is-hidden");
  clearTimeout(mpToastTimer);
  mpToastTimer = setTimeout(() => el.classList.add("is-hidden"), ms);
}

function setMpStatus(text, isOk = false) {
  if (!text) {
    clearTimeout(mpToastTimer);
    document.getElementById("mp-toast").classList.add("is-hidden");
    return;
  }
  showMpToast(text, isOk ? "#D2FA28" : "#FF5E8A", 2600);
}

function getMpErrorMessage(err) {
  const code = err?.code || "";
  if (code === "ROOM_NOT_FOUND") return lang === "th" ? "ไม่พบรหัสห้องนี้ กรุณาตรวจสอบรหัสจากเพื่อนอีกครั้ง" : "Room code not found. Please check the code.";
  if (code === "ROOM_FULL") return lang === "th" ? "ห้องนี้เต็มแล้ว (สูงสุด 4 คน)" : "This room is full (max 4 players).";
  if (code === "INVALID_CODE") return lang === "th" ? "กรุณากรอกรหัสห้อง 6 หลักให้ถูกต้อง" : "Please enter a valid 6-character room code.";
  if (code === "SERVER_UNAVAILABLE" || code === "REDIS_NOT_CONFIGURED") return lang === "th" ? "ยังไม่ได้เชื่อมต่อฐานข้อมูลห้องออนไลน์ (Upstash Redis) บน Vercel" : "Online room storage (Upstash Redis) is not connected yet.";
  return lang === "th" ? `เชื่อมต่อห้องไม่สำเร็จ (${code || "network"})` : `Connection failed (${code || "network"})`;
}

function mpPlayerStateLabel(p) {
  if (!p.connected) return lang === "th" ? "กำลังเชื่อมต่อใหม่..." : "Reconnecting...";
  if (p.holed) {
    if (p.strokes > 0) return lang === "th" ? `ลงหลุมแล้ว (${p.strokes})` : `Holed (${p.strokes})`;
    return lang === "th" ? "รอเริ่มหลุมถัดไป" : "Next hole";
  }
  if (p.state === "flight") return lang === "th" ? `ลูกกำลังลอย · ช็อต #${p.strokes}` : `In Flight · Shot #${p.strokes}`;
  const isTurnNow = mp?.room?.phase === "playing" && mp?.room?.turnPlayerId === p.id;
  if (p.state === "aiming" || mp?.room?.phase === "playing") {
    const d = Number.isFinite(p.distToPinM)
      ? (p.distToPinM < 25 ? ` · ${p.distToPinM.toFixed(1)}m` : ` · ${Math.round(p.distToPinM * YARDS_PER_M)}y`)
      : "";
    if (isTurnNow) {
      return lang === "th" ? `กำลังเล่น · ช็อต ${p.strokes + 1}${d}` : `Playing · Shot ${p.strokes + 1}${d}`;
    }
    return lang === "th"
      ? (p.strokes > 0 ? `รอคิว · ช็อต ${p.strokes}${d}` : "รอคิว")
      : (p.strokes > 0 ? `On deck · Shot ${p.strokes}${d}` : "On deck");
  }
  return lang === "th" ? "พร้อมออกรอบ" : "Ready";
}

// Host Room Config & Live Server Browser State
const MP_COURSES = [
  { code: "C", startHole: "C3", dot: "c", th: "ภูเขา C · Mountain", en: "Mountain C · Nicklaus", sub: "Jack Nicklaus · C1–C9 · 3,663y" },
  { code: "A", startHole: "A1", dot: "a", th: "ทะเลสาบ A · Lake", en: "Lake A · Reservoir", sub: "Water Hazards · A1–A9 · 3,663y" },
  { code: "B", startHole: "B1", dot: "b", th: "หุบเขา B · Valley", en: "Valley B · South Bowl", sub: "Twin Valleys · B1–B9 · 3,668y" },
  { code: "ALL", startHole: "C1", dot: "b", th: "ครบทั้ง 27 หลุม", en: "Full 27-Hole Tour", sub: "All 3 Courses · 10,994y" },
];
const MP_HOLE_OPTS = [3, 9, 18, 27];
const MP_MAXP_OPTS = [2, 3, 4];
const mpHostCfg = { courseIdx: 0, holeIdx: 1, maxpIdx: 2, isPublic: true };
let mpPublicRooms = [];
let mpLobbyPollTimer = null;
let mpQmTimer = null;
let mpQmStartedAt = 0;

function stopQuickMatchTimer() {
  if (mpQmTimer) {
    clearInterval(mpQmTimer);
    mpQmTimer = null;
  }
}

function startQuickMatchTimer() {
  stopQuickMatchTimer();
  mpQmStartedAt = Date.now();
  const tick = () => {
    const el = document.getElementById("mp-qm-timer");
    if (!el) return;
    const sec = Math.max(0, Math.floor((Date.now() - mpQmStartedAt) / 1000));
    const mm = String(Math.floor(sec / 60)).padStart(2, "0");
    const ss = String(sec % 60).padStart(2, "0");
    el.textContent = `${mm}:${ss}`;
  };
  tick();
  mpQmTimer = setInterval(tick, 1000);
}

function renderMpHostConfig() {
  const isTh = lang === "th";
  const course = MP_COURSES[mpHostCfg.courseIdx];
  const holes = MP_HOLE_OPTS[mpHostCfg.holeIdx];
  const maxp = MP_MAXP_OPTS[mpHostCfg.maxpIdx];

  const previewEl = document.getElementById("mp-course-preview");
  previewEl.className = `sp-mp-course-card course-${course.code}`;
  document.getElementById("mp-course-dot").className = `gc-tab-dot ${course.dot}`;
  document.getElementById("mp-course-name").textContent = isTh ? course.th : course.en;
  document.getElementById("mp-course-sub").textContent = course.sub;
  document.getElementById("mp-opt-holes-val").textContent = isTh ? `${holes} หลุม` : `${holes}H`;
  document.getElementById("mp-opt-maxp-val").textContent = isTh ? `${maxp} คน` : `${maxp}P`;
  document.getElementById("mp-opt-vis-val").textContent = mpHostCfg.isPublic
    ? (isTh ? "สาธารณะ" : "Public")
    : (isTh ? "ส่วนตัว" : "Private");
}

function renderMpServerList() {
  const isTh = lang === "th";
  const listEl = document.getElementById("mp-server-list");
  document.getElementById("mp-srv-count").textContent = String(mpPublicRooms.length);

  if (!mpPublicRooms.length) {
    listEl.innerHTML = `
      <div class="sp-mp-srv-empty">
        <svg viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
        <strong>${isTh ? "ยังไม่มีห้องสาธารณะที่เปิดอยู่" : "No live public rooms yet"}</strong>
      </div>
    `;
    return;
  }

  listEl.innerHTML = mpPublicRooms.map((r) => {
    const isFull = r.playerCount >= r.maxPlayers;
    const isStarted = r.phase === "playing";
    const isQuick = r.mode === "quick";
    const cMeta = MP_COURSES.find((c) => c.code === r.courseCode) || MP_COURSES[0];
    const stTxt = isStarted ? (isTh ? "กำลังแข่ง" : "Started") : (isQuick ? (isTh ? "รอจับคู่" : "Queue") : (isTh ? "รอเพื่อน" : "Waiting"));
    const joinTxt = isFull ? (isTh ? "เต็ม" : "Full") : (isQuick && !isStarted ? (isTh ? "จับคู่" : "Match") : (isTh ? "เข้าร่วม" : "Join"));
    const subTag = isQuick ? `Quick · ${escapeHtml(r.holeId)} · ${r.holeCount}H` : `${escapeHtml(r.holeId)} · ${r.holeCount}H · ${escapeHtml(r.code)}`;
    return `
      <div class="sp-mp-srv-row">
        <div class="sp-mp-srv-info">
          <span class="sp-mp-srv-name">${escapeHtml(r.roomName)}</span>
          <span class="sp-mp-srv-sub"><span class="gc-tab-dot ${cMeta.dot}"></span>${subTag}</span>
        </div>
        <span class="sp-mp-srv-cnt ${isFull ? "is-full" : ""}">${r.playerCount}/${r.maxPlayers}</span>
        <span class="sp-mp-srv-st ${isStarted ? "is-started" : ""}">${stTxt}</span>
        <button class="sp-mp-srv-join ${isStarted ? "is-started" : ""}" data-join-code="${escapeHtml(r.code)}" type="button" ${isFull ? "disabled" : ""}>${joinTxt}</button>
      </div>
    `;
  }).join("");

  listEl.querySelectorAll("[data-join-code]").forEach((btn) => {
    btn.addEventListener("click", () => joinRoomByCode(btn.dataset.joinCode, btn));
  });
}

async function refreshPublicRooms(animateBtn = false) {
  const btn = document.getElementById("btn-mp-refresh-rooms");
  if (animateBtn) btn.classList.add("is-spin");
  try {
    mpPublicRooms = await mp.listRooms();
    renderMpServerList();
  } catch (err) {
    if (err?.code === "SERVER_UNAVAILABLE") {
      mpPublicRooms = [];
      renderMpServerList();
    }
  } finally {
    if (animateBtn) setTimeout(() => btn.classList.remove("is-spin"), 360);
  }
}

function stopMpLobbyPolling() {
  if (mpLobbyPollTimer) {
    clearInterval(mpLobbyPollTimer);
    mpLobbyPollTimer = null;
  }
}

function startMpLobbyPolling() {
  stopMpLobbyPolling();
  refreshPublicRooms(false);
  mpLobbyPollTimer = setInterval(() => {
    const modalOpen = !document.getElementById("mp-modal").classList.contains("is-hidden");
    if (!modalOpen || mp.inRoom) {
      stopMpLobbyPolling();
      return;
    }
    refreshPublicRooms(false);
  }, 3000);
}

function renderMultiplayerUI() {
  const inRoom = mp.inRoom;
  const room = mp.room;
  const isTh = lang === "th";

  // Modal localized static labels
  document.getElementById("mp-modal-kicker").textContent = inRoom
    ? (isTh ? `หลุม ${room.holeId} · ${room.holeCount || 9} หลุม` : `HOLE ${room.holeId} · ${room.holeCount || 9}H`)
    : (isTh ? "KAENG KRACHAN · MULTIPLAYER" : "KAENG KRACHAN · MULTIPLAYER");
  document.getElementById("mp-modal-title").textContent = inRoom
    ? (room.roomName || (isTh ? "ห้องเล่นออนไลน์" : "Online Room"))
    : (isTh ? "ห้องเล่นออนไลน์" : "Online Lobby");
  document.getElementById("lbl-mp-quick-match").textContent = isTh ? "Quick Match · 1v1" : "Quick Match · 1v1";
  document.getElementById("btn-mp-quick-match").classList.toggle("is-hidden", inRoom);
  document.getElementById("lbl-mp-srv-title").textContent = isTh ? "ห้องที่เปิดอยู่" : "Live Rooms";
  document.getElementById("lbl-mp-col-room").textContent = isTh ? "ห้อง / คอร์ส" : "Room / Course";
  document.getElementById("lbl-mp-col-players").textContent = isTh ? "ผู้เล่น" : "#/#";
  document.getElementById("lbl-mp-col-status").textContent = isTh ? "สถานะ" : "Status";
  document.getElementById("btn-mp-join").textContent = isTh ? "เข้าด้วยรหัส" : "Join Code";
  document.getElementById("lbl-mp-host-title").textContent = isTh ? "สร้างห้องใหม่" : "Host A Room";
  document.getElementById("lbl-mp-name").textContent = isTh ? "เล่นในชื่อ" : "Playing as";
  document.getElementById("lbl-mp-room-name").textContent = isTh ? "ชื่อห้อง" : "Room Name";
  document.getElementById("lbl-mp-course").textContent = isTh ? "เลือกคอร์สสนาม" : "Course";
  document.getElementById("lbl-mp-create").textContent = isTh ? "สร้างห้อง" : "Create Room";
  document.getElementById("lbl-mp-room-code").textContent = isTh ? "รหัสห้อง" : "ROOM CODE";
  document.getElementById("lbl-mp-your-name").textContent = isTh ? "ชื่อในห้อง" : "Your Name";
  document.getElementById("lbl-mp-copy-link").textContent = isTh ? "คัดลอกลิงก์" : "Copy Link";
  document.getElementById("lbl-mp-copy-code").textContent = isTh ? "คัดลอกรหัส" : "Copy Code";
  document.getElementById("btn-mp-pick-hole").textContent = isTh ? "ผัง 27 หลุม ↗" : "27H Map ↗";
  document.getElementById("btn-mp-leave").textContent = isTh ? "ออกจากห้อง" : "Leave";
  document.getElementById("lbl-mp-room-course").textContent = mp.isHost
    ? (isTh ? "เลือกสนาม" : "Select Course")
    : (isTh ? "สนามที่เล่น" : "Active Course");
  renderMpHostConfig();
  renderMpServerList();

  // Nav badge & floating Live Room HUD pill
  const navBadge = document.getElementById("mp-nav-badge");
  const livePill = document.getElementById("mp-live-pill");
  const holedBox = document.getElementById("mp-holed-summary");

  const isQuickQueue = inRoom && room.mode === "quick" && room.phase === "lobby";
  document.getElementById("mp-lobby-view").classList.toggle("is-hidden", inRoom);
  document.getElementById("mp-quick-view").classList.toggle("is-hidden", !isQuickQueue);
  document.getElementById("mp-room-view").classList.toggle("is-hidden", !inRoom || isQuickQueue);

  if (isQuickQueue) {
    if (!mpQmTimer) startQuickMatchTimer();
    const holeObj = HOLES_27.find((h) => h.id === room.holeId) || getHole();
    const cMeta = MP_COURSES.find((c) => c.code === (holeObj.course || room.courseCode)) || MP_COURSES[0];
    document.getElementById("mp-qm-title").textContent = isTh ? "กำลังจับคู่ Quick Match" : "Finding Quick Match Opponent";
    document.getElementById("mp-qm-course-meta").textContent = isTh
      ? `1v1 · ${room.holeCount || 3} หลุม · ${cMeta.th.split(" · ")[0]} (${holeObj.id})`
      : `1v1 · ${room.holeCount || 3}H · ${cMeta.en.split(" · ")[0]} (${holeObj.id})`;
    const meP = mp.me;
    document.getElementById("mp-qm-p1-name").textContent = meP?.name || playerName || (isTh ? "คุณ" : "You");
    document.getElementById("mp-qm-p1-dot").style.background = meP?.colorHex || "#D2FA28";
    document.getElementById("mp-qm-p1-state").textContent = isTh ? "พร้อมแข่ง" : "Ready";
    document.getElementById("mp-qm-p2-name").textContent = isTh ? "กำลังรอคู่แข่ง..." : "Searching opponent...";
    document.getElementById("mp-qm-p2-state").textContent = isTh ? "เริ่มอัตโนมัติเมื่อเจอคู่" : "Auto-starts on match";
    document.getElementById("lbl-mp-qm-copy").textContent = isTh ? "ชวนเพื่อนเข้าคิวนี้" : "Invite Friend";
    document.getElementById("btn-mp-qm-cancel").textContent = isTh ? "ยกเลิก" : "Cancel";
  } else {
    stopQuickMatchTimer();
  }

  if (!inRoom) {
    navBadge.classList.add("is-hidden");
    livePill.classList.add("is-hidden");
    document.getElementById("btn-next-hole").disabled = false;
    return;
  }

  const players = room.players || [];
  const readyCount = players.filter((p) => p.ready || p.isHost).length;
  const allReady = players.length >= 2 && readyCount === players.length;

  navBadge.textContent = `${players.length}/${room.maxPlayers}`;
  navBadge.classList.remove("is-hidden");

  // Quiet inline roster header status (replaces full-width AI alert banner!)
  const waitDot = document.getElementById("mp-wait-dot");
  const rosterTitle = document.getElementById("lbl-mp-roster");
  if (room.phase === "playing") {
    waitDot.classList.add("is-ready");
    rosterTitle.textContent = isTh ? `กำลังแข่ง · หลุม ${room.holeId}` : `Live · Hole ${room.holeId}`;
  } else if (players.length < 2) {
    waitDot.classList.remove("is-ready");
    rosterTitle.textContent = isTh ? "รอเพื่อนเข้าห้อง" : "Waiting for players";
  } else if (!allReady) {
    waitDot.classList.remove("is-ready");
    rosterTitle.textContent = isTh ? `พร้อมแล้ว ${readyCount}/${players.length}` : `Ready ${readyCount}/${players.length}`;
  } else {
    waitDot.classList.add("is-ready");
    rosterTitle.textContent = isTh ? `พร้อมครบ ${players.length}/${players.length}` : `All ready ${players.length}/${players.length}`;
  }

  // Update Broadcast Scorebug (single flat row — zero nested pills, Volt reserved strictly for active shooter!)
  livePill.classList.remove("is-hidden");
  document.getElementById("mp-lp-dot").classList.toggle("is-off", !mp.connected);
  document.getElementById("mp-lp-code").textContent = room.code;
  document.getElementById("mp-lp-count").textContent = `${players.length}/${room.maxPlayers}`;
  document.getElementById("mp-lp-players").innerHTML = players.map((p) => {
    const isTurn = room.phase === "playing" && !room.holeSummaryOpen && room.turnPlayerId === p.id && !p.holed;
    let stTxt = "";
    if (p.holed) {
      stTxt = p.strokes > 0 ? `✓${p.strokes}` : "";
    } else if (isTurn) {
      stTxt = `#${p.state === "flight" ? Math.max(1, p.strokes) : p.strokes + 1}`;
    } else if (p.strokes > 0) {
      stTxt = `#${p.strokes}`;
    } else if (room.phase === "lobby") {
      stTxt = p.ready || p.isHost ? "✓" : "";
    }
    const diffTxt = p.holesDone > 0 ? formatToPar(p.totalDiff) : "";
    return `<span class="sp-mp-lp-item ${isTurn ? "is-turn" : ""} ${p.holed ? "is-holed" : ""}"><i style="background:${p.colorHex}"></i><span class="sp-mp-lp-name">${escapeHtml(p.name)}</span>${stTxt ? `<span class="sp-mp-lp-st">${stTxt}</span>` : ""}${diffTxt ? `<span class="sp-mp-lp-diff">${diffTxt}</span>` : ""}</span>`;
  }).join("");

  // Update Active Room Modal
  document.getElementById("mp-room-code-big").textContent = room.code;
  document.getElementById("mp-room-conn-txt").textContent = mp.connected ? "LIVE" : (isTh ? "ซิงค์..." : "SYNC...");
  document.getElementById("mp-room-meta").textContent = isTh
    ? `หลุม ${room.holeId} · ลม ${(room.windMph ?? 0).toFixed(1)} Mph`
    : `Hole ${room.holeId} · Wind ${(room.windMph ?? 0).toFixed(1)} Mph`;
  document.getElementById("mp-roster-count").textContent = `${players.length}/${room.maxPlayers}`;

  const activeNameEl = document.getElementById("mp-active-name-input");
  const myObj = mp.me;
  if (myObj && document.activeElement !== activeNameEl) {
    activeNameEl.value = myObj.name;
  }

  // Clean 4-slot roster: typography hierarchy, zero badge soup!
  const filledRows = players.map((p) => {
    const isMe = p.id === mp.playerId;
    const isPReady = Boolean(p.ready || p.isHost);
    const roleParts = [p.isHost ? "Host" : "", isMe ? (isTh ? "คุณ" : "You") : ""].filter(Boolean);
    const roleTxt = roleParts.length ? `<span class="sp-mp-rr-role">${roleParts.join(" · ")}</span>` : "";
    let rightCol = "";
    if (room.phase === "lobby") {
      rightCol = `<span class="sp-mp-rr-ready ${isPReady ? "is-yes" : ""}">${isPReady ? (isTh ? "พร้อม ✓" : "Ready ✓") : (isTh ? "รอพร้อม" : "Waiting")}</span>`;
    } else {
      const stPart = p.strokes > 0 ? `<span class="sp-mp-rr-strokes">${p.strokes} ${isTh ? "ช็อต" : "st"}</span>` : "";
      const diffCls = p.totalDiff <= 0 ? "is-under" : "";
      const diffPart = p.holesDone > 0 ? `<span class="sp-mp-rr-diff ${diffCls}">${formatToPar(p.totalDiff)}</span>` : "";
      rightCol = `${stPart}${diffPart}`;
    }
    const subLine = room.phase === "playing" ? `<span class="sp-mp-rr-state">${mpPlayerStateLabel(p)}</span>` : "";
    return `
      <div class="sp-mp-roster-row ${isMe ? "is-me" : ""}">
        <div class="sp-mp-rr-left">
          <span class="sp-mp-ball-dot" style="background:${p.colorHex}"></span>
          <div class="sp-mp-rr-info">
            <div class="sp-mp-rr-name-line">
              <span class="sp-mp-rr-name">${escapeHtml(p.name)}</span>
              ${roleTxt}
            </div>
            ${subLine}
          </div>
        </div>
        <div class="sp-mp-rr-right">${rightCol}</div>
      </div>
    `;
  });

  const emptyCount = Math.max(0, (room.maxPlayers || 4) - players.length);
  const emptyRows = [];
  for (let i = 0; i < emptyCount; i++) {
    const slotNum = players.length + i + 1;
    emptyRows.push(`
      <div class="sp-mp-roster-row is-empty">
        <div class="sp-mp-rr-left">
          <span class="sp-mp-ball-dot is-ghost"></span>
          <div class="sp-mp-rr-info">
            <span class="sp-mp-rr-name">${i === 0 ? (isTh ? `รอผู้เล่นคนที่ ${slotNum}...` : `Waiting for player ${slotNum}...`) : (isTh ? "ว่าง" : "Open slot")}</span>
          </div>
        </div>
      </div>
    `);
  }
  document.getElementById("mp-roster-list").innerHTML = filledRows.concat(emptyRows).join("");

  // Role-specific Waiting Room action buttons (Host Start vs Guest Ready Toggle)
  const readyBtn = document.getElementById("btn-mp-ready");
  const startBtn = document.getElementById("btn-mp-start-play");
  const myReady = Boolean(myObj?.ready);

  if (mp.isHost) {
    readyBtn.classList.add("is-hidden");
    startBtn.classList.remove("is-hidden");
    startBtn.textContent = isTh
      ? `เริ่มรอบ (${room.holeId})`
      : `Start (${room.holeId})`;
  } else if (room.phase === "lobby") {
    readyBtn.classList.remove("is-hidden");
    readyBtn.classList.toggle("sp-btn-ready-on", myReady);
    readyBtn.textContent = myReady
      ? (isTh ? "พร้อมแล้ว ✓" : "Ready ✓")
      : (isTh ? "กดพร้อม" : "Ready");
    startBtn.classList.add("is-hidden");
  } else {
    readyBtn.classList.add("is-hidden");
    startBtn.classList.remove("is-hidden");
    startBtn.textContent = isTh ? `เข้าสนาม (${room.holeId})` : `Join Hole (${room.holeId})`;
  }

  const pickHoleBtn = document.getElementById("btn-mp-pick-hole");
  pickHoleBtn.classList.toggle("is-hidden", !mp.isHost);

  // Sync Active Room Satellite Course / Hole Card (replaces dead void in right panel!)
  const activeHoleObj = HOLES_27.find((h) => h.id === room.holeId) || getHole();
  const activeCourseCode = activeHoleObj.course || room.courseCode || "C";
  const activeCourseMeta = MP_COURSES.find((c) => c.code === activeCourseCode) || MP_COURSES[0];
  const roomCourseCard = document.getElementById("mp-room-course-card");
  roomCourseCard.className = `sp-mp-course-card sp-mp-room-course-card course-${activeCourseCode}${mp.isHost ? "" : " is-readonly"}`;
  document.getElementById("mp-room-course-dot").className = `gc-tab-dot ${activeCourseMeta.dot}`;
  document.getElementById("mp-room-course-name").textContent = isTh
    ? `${activeCourseMeta.th.split(" · ")[0]} · หลุม ${activeHoleObj.id}`
    : `${activeCourseMeta.en.split(" · ")[0]} · Hole ${activeHoleObj.id}`;
  document.getElementById("mp-room-course-sub").textContent =
    `Par ${activeHoleObj.par} · ${activeHoleObj.blue}y · HCP ${activeHoleObj.hcp}`;
  document.getElementById("btn-mp-room-prev").classList.toggle("is-hidden", !mp.isHost);
  document.getElementById("btn-mp-room-next").classList.toggle("is-hidden", !mp.isHost);

  // Synchronized Hole Summary: ONLY opens inside Play modes when ALL players have finished the hole!
  const holedBar = document.getElementById("holed-bar");
  const nextHoleBtn = document.getElementById("btn-next-hole");
  const isInPlayScreen = camMode !== "drone" && camMode !== "green";
  if (room.phase === "playing" && room.holeSummaryOpen && isInPlayScreen) {
    const hole = getHole();
    document.getElementById("sling-stage").classList.add("is-hidden");
    holedBar.classList.remove("is-hidden");
    renderMpPostHoleOlympic(room, hole, players);
  } else {
    holedBar.classList.add("is-hidden");
  }
}

// ============================================================================
// OLYMPIC BROADCAST LEADERBOARD & 27-HOLE SCORECARD ENGINE
// ============================================================================
let olympicModalCourse = "C";
let olympicExpandedPlayerId = null;
let postHoleExpandedPlayerId = undefined;

function olympicScoreClass(strokes, par) {
  if (!Number.isFinite(strokes) || strokes <= 0) return "sc-empty";
  const d = strokes - par;
  if (d <= -2) return "sc-eagle";
  if (d === -1) return "sc-birdie";
  if (d === 0) return "sc-par";
  if (d === 1) return "sc-bogey";
  return "sc-double";
}

function olympicMedalClass(rankNum) {
  if (rankNum === 1) return "is-gold";
  if (rankNum === 2) return "is-silver";
  if (rankNum === 3) return "is-bronze";
  return "";
}

function computeScoresSummary(scoresObj, courseCode = null) {
  const holes = courseCode ? getCourseHoles(courseCode) : HOLES_27;
  let gross = 0;
  let parSum = 0;
  let thru = 0;
  for (const h of holes) {
    const rec = scoresObj && scoresObj[h.id];
    const st = typeof rec === "number" ? rec : rec?.strokes;
    if (Number.isFinite(st) && st > 0) {
      gross += st;
      parSum += h.par;
      thru += 1;
    }
  }
  return { gross, parSum, diff: thru > 0 ? gross - parSum : null, thru };
}

function assignOlympicRanks(rows) {
  const sorted = [...rows].sort((a, b) => {
    const aHas = a.diff !== null && a.diff !== undefined;
    const bHas = b.diff !== null && b.diff !== undefined;
    if (!aHas && !bHas) return (a.slot ?? 0) - (b.slot ?? 0);
    if (!aHas) return 1;
    if (!bHas) return -1;
    if (a.diff !== b.diff) return a.diff - b.diff;
    if ((b.thru || 0) !== (a.thru || 0)) return (b.thru || 0) - (a.thru || 0);
    return (a.gross || 999) - (b.gross || 999);
  });
  return sorted.map((r, i) => {
    if (r.diff === null || r.diff === undefined) {
      return { ...r, rankNum: 99, posLabel: "—" };
    }
    const firstIdx = sorted.findIndex((x) => x.diff === r.diff);
    const rankNum = firstIdx + 1;
    const tieCount = sorted.filter((x) => x.diff === r.diff).length;
    return { ...r, rankNum, posLabel: tieCount > 1 ? `T${rankNum}` : `${rankNum}` };
  });
}

function getCourseDisplayName(code, isTh) {
  if (code === "A") return isTh ? "ทะเลสาบ A" : "Lake A";
  if (code === "B") return isTh ? "หุบเขา B" : "Valley B";
  return isTh ? "ภูเขา C" : "Mountain C";
}

function renderGamebookCourseBlockHtml(scoresObj, courseCode, highlightHoleId, isTh) {
  const holes = getCourseHoles(courseCode);
  const st = computeScoresSummary(scoresObj, courseCode);
  const parTot = holes.reduce((acc, h) => acc + h.par, 0);
  return `
    <div class="oly-g-row is-hole-bar">
      <span class="oly-g-lbl">${courseCode}</span>
      ${holes.map((h, i) => `<span class="oly-g-cell ${h.id === highlightHoleId ? "is-cur" : ""}">${i + 1}</span>`).join("")}
      <span class="oly-g-out">Out</span>
    </div>
    <div class="oly-g-row is-hcp-bar">
      <span class="oly-g-lbl">HCP</span>
      ${holes.map((h) => `<span class="oly-g-cell ${h.id === highlightHoleId ? "is-cur" : ""}">${h.hcp}</span>`).join("")}
      <span class="oly-g-out"></span>
    </div>
    <div class="oly-g-row is-par-bar">
      <span class="oly-g-lbl">Par</span>
      ${holes.map((h) => `<span class="oly-g-cell ${h.id === highlightHoleId ? "is-cur" : ""}">${h.par}</span>`).join("")}
      <span class="oly-g-out">${parTot}</span>
    </div>
    <div class="oly-g-row is-score-bar">
      <span class="oly-g-lbl">${isTh ? "สกอร์" : "Score"}</span>
      ${holes.map((h) => {
        const rec = scoresObj && scoresObj[h.id];
        const s = typeof rec === "number" ? rec : rec?.strokes;
        return `<span class="oly-g-cell ${h.id === highlightHoleId ? "is-cur" : ""}"><i class="oly-sc-cell ${olympicScoreClass(s, h.par)}">${s || "·"}</i></span>`;
      }).join("")}
      <span class="oly-g-out">${st.gross || "—"}</span>
    </div>
  `;
}

function renderAccordionLeaderboardHtml(rankedRows, { expandedId, courseCodes, highlightHoleId, isTh, attrName }) {
  const totalParForView = courseCodes.reduce(
    (sum, cc) => sum + getCourseHoles(cc).reduce((a, h) => a + h.par, 0),
    0
  );
  return `
    <div class="oly-lb-cols">
      <span>#</span>
      <span>${isTh ? "ผู้เล่น" : "NAME"}</span>
      <span class="r">${isTh ? "รวม" : "SCORE"}</span>
      <span class="r">TO PAR</span>
      <span class="r">THRU</span>
    </div>
    <div>
      ${rankedRows.map((r) => {
        const isOpen = Boolean(expandedId && r.id === expandedId && !r.isBench);
        const toParCls = r.diff !== null && r.diff < 0 ? "is-under" : (r.diff !== null && r.diff > 0 ? "is-over" : "");
        const posDisp = r.posLabel === "—" ? "—" : `${r.posLabel}.`;
        const canExpand = !r.isBench;
        const expandedCard = isOpen ? `
          <div class="oly-card-panel">
            ${courseCodes.map((cc) => renderGamebookCourseBlockHtml(r.scores || {}, cc, highlightHoleId, isTh)).join("")}
            <div class="oly-card-sum">
              <span>Par<strong>${totalParForView}</strong></span>
              <span>${isTh ? "สกอร์" : "Score"}<strong class="${toParCls}">${r.gross ? `${r.gross} (${formatToPar(r.diff ?? 0)})` : "—"}</strong></span>
              <span>${isTh ? "อันดับ" : "Pos"}<strong>${posDisp}</strong></span>
            </div>
          </div>
        ` : "";
        return `
          <div class="oly-acc-item ${isOpen ? "is-open" : ""}">
            <button type="button" class="oly-acc-btn" ${canExpand ? `${attrName}="${escapeHtml(r.id)}"` : "disabled"} aria-expanded="${isOpen}">
              <span class="oly-pos-cell">
                <span class="oly-medal-rail ${olympicMedalClass(r.rankNum)}"></span>
                <span class="oly-pos-num ${r.rankNum === 1 ? "is-gold" : ""}">${posDisp}</span>
              </span>
              <span class="oly-pl-wrap">
                <span class="oly-pl-top">
                  <span class="oly-pl-dot" style="background:${r.colorHex || "#D2FA28"}"></span>
                  <span class="oly-pl-name ${r.isBench ? "is-bench" : ""}">${escapeHtml(r.name)}</span>
                  ${r.isYou ? `<span class="oly-pl-you">${isTh ? "คุณ" : "YOU"}</span>` : ""}
                </span>
                ${r.subNote ? `<span class="oly-pl-sub">${escapeHtml(r.subNote)}</span>` : ""}
              </span>
              <span class="oly-col-gross">${r.gross || "—"}</span>
              <span class="oly-col-topar ${toParCls}">${r.diff === null ? "—" : formatToPar(r.diff)}</span>
              <span class="oly-col-thru">${r.thru || "—"}</span>
            </button>
            ${expandedCard}
          </div>
        `;
      }).join("")}
    </div>
  `;
}

function renderSoloPostHoleOlympic(hole, strokes, badge) {
  const isTh = lang === "th";
  const courseCode = hole.course || "C";
  const stCourse = computeScoresSummary(scoreMap, courseCode);
  const stAll = computeScoresSummary(scoreMap, null);
  const diffHole = strokes - hole.par;
  const nextHole = HOLES_27[(currentHoleIdx + 1) % HOLES_27.length];
  const coursePar = getCourseHoles(courseCode).reduce((a, h) => a + h.par, 0);

  document.getElementById("hb-kicker").innerHTML =
    `${escapeHtml(getCourseDisplayName(courseCode, isTh))} · Hole ${hole.id} · Par ${hole.par}`;
  const badgeEl = document.getElementById("hb-badge");
  badgeEl.textContent = badge;
  badgeEl.classList.toggle("is-neutral", diffHole > 0);
  document.getElementById("hb-meta").textContent = isTh
    ? `${strokes} สโตรก (${formatToPar(diffHole)})`
    : `${strokes} strokes (${formatToPar(diffHole)})`;

  document.getElementById("hb-hero-right").innerHTML = `
    <div class="oly-hr-metric">
      <span>TO PAR</span>
      <strong class="${stAll.diff !== null && stAll.diff < 0 ? "is-under" : ""}">${stAll.diff === null ? "E" : formatToPar(stAll.diff)}</strong>
    </div>
    <span class="oly-hr-div"></span>
    <div class="oly-hr-metric">
      <span>THRU</span>
      <strong>${stCourse.thru}<small>/9</small></strong>
    </div>
  `;

  const bodyEl = document.getElementById("mp-holed-summary");
  bodyEl.classList.remove("is-hidden");
  const toParCls = stCourse.diff !== null && stCourse.diff < 0 ? "is-under" : "";
  bodyEl.innerHTML = `
    <div class="oly-card-panel">
      ${renderGamebookCourseBlockHtml(scoreMap, courseCode, hole.id, isTh)}
      <div class="oly-card-sum">
        <span>Par<strong>${coursePar}</strong></span>
        <span>${isTh ? "สกอร์" : "Score"}<strong class="${toParCls}">${stCourse.gross ? `${stCourse.gross} (${formatToPar(stCourse.diff ?? 0)})` : "—"}</strong></span>
        <span>${isTh ? "จบแล้ว" : "Thru"}<strong>${stCourse.thru}/9</strong></span>
      </div>
    </div>
  `;

  document.getElementById("btn-holed-share").textContent = isTh ? "ใบสกอร์เต็ม 27 หลุม" : "Full 27H Card";
  const nextBtn = document.getElementById("btn-next-hole");
  nextBtn.disabled = false;
  nextBtn.textContent = isTh ? `หลุมถัดไป (${nextHole.id}) →` : `Next Hole (${nextHole.id}) →`;
}

function renderMpPostHoleOlympic(room, hole, players) {
  const isTh = lang === "th";
  const courseCode = hole.course || "C";
  const nextHole = HOLES_27[(currentHoleIdx + 1) % HOLES_27.length];
  const targetHoles = room.holeCount || 9;
  const matchComplete = players.length > 0 && players.every((p) => (p.holesDone || 0) >= targetHoles);

  const ranked = assignOlympicRanks(players.map((p) => {
    const tot = computeScoresSummary(p.scores || {}, null);
    const holeRec = p.scores && p.scores[hole.id];
    const holeStrokes = Number.isFinite(holeRec?.strokes) ? holeRec.strokes : (p.strokes > 0 ? p.strokes : null);
    return {
      ...p,
      isYou: p.id === mp.playerId,
      holeStrokes,
      gross: tot.gross,
      diff: tot.thru > 0 ? tot.diff : (p.holesDone > 0 ? p.totalDiff : null),
      thru: tot.thru || p.holesDone || 0,
      subNote: holeStrokes ? `${hole.id}: ${holeStrokes} (${formatToPar(holeStrokes - hole.par)})` : "",
    };
  }));

  if (postHoleExpandedPlayerId === undefined || (postHoleExpandedPlayerId && !ranked.some((p) => p.id === postHoleExpandedPlayerId))) {
    postHoleExpandedPlayerId = mp.playerId || ranked[0]?.id || null;
  }
  const myRow = ranked.find((p) => p.id === mp.playerId);

  document.getElementById("hb-kicker").innerHTML = matchComplete
    ? `${escapeHtml(getCourseDisplayName(courseCode, isTh))} · <strong>${isTh ? `จบแมตช์ ${targetHoles} หลุม` : `${targetHoles}H MATCH COMPLETE`}</strong>`
    : `${escapeHtml(getCourseDisplayName(courseCode, isTh))} · <strong>${isTh ? `ครบ ${players.length}/${players.length} คน` : `${players.length}/${players.length} FINISHED`}</strong>`;

  const badgeEl = document.getElementById("hb-badge");
  if (matchComplete && ranked.length > 0) {
    const top = ranked[0];
    const tied = ranked.length > 1 && ranked[1].diff === top.diff;
    badgeEl.textContent = tied
      ? (isTh ? `เสมอกัน (${formatToPar(top.diff ?? 0)})` : `DRAW (${formatToPar(top.diff ?? 0)})`)
      : (isTh ? `แชมป์: ${top.name}` : `WINNER: ${top.name}`);
    badgeEl.classList.remove("is-neutral");
    document.getElementById("hb-meta").textContent = `${targetHoles}H · ${formatToPar(top.diff ?? 0)}`;
  } else {
    badgeEl.textContent = isTh ? `จบหลุม ${hole.id}` : `HOLE ${hole.id}`;
    badgeEl.classList.add("is-neutral");
    document.getElementById("hb-meta").textContent = `Par ${hole.par} · ${hole.blue}y`;
  }

  if (myRow && myRow.holeStrokes) {
    const myBadge = getScoreBadge(myRow.holeStrokes, hole.par);
    const isUnder = myRow.holeStrokes <= hole.par;
    document.getElementById("hb-hero-right").innerHTML = `
      <div class="oly-hr-metric">
        <span>${isTh ? "ช็อตของคุณ" : "YOUR HOLE"}</span>
        <strong class="${isUnder ? "is-under" : ""}">${myBadge} · ${myRow.holeStrokes}</strong>
      </div>
    `;
  } else {
    document.getElementById("hb-hero-right").innerHTML = "";
  }

  const bodyEl = document.getElementById("mp-holed-summary");
  bodyEl.classList.remove("is-hidden");
  bodyEl.innerHTML = renderAccordionLeaderboardHtml(ranked, {
    expandedId: postHoleExpandedPlayerId,
    courseCodes: [courseCode],
    highlightHoleId: hole.id,
    isTh,
    attrName: "data-post-exp",
  });

  bodyEl.querySelectorAll("[data-post-exp]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.postExp;
      postHoleExpandedPlayerId = postHoleExpandedPlayerId === id ? null : id;
      renderMpPostHoleOlympic(room, hole, players);
    });
  });

  document.getElementById("btn-holed-share").textContent = isTh ? "ตารางเต็ม 27 หลุม" : "Full Scorecard";
  const nextHoleBtn = document.getElementById("btn-next-hole");
  if (mp.isHost) {
    nextHoleBtn.disabled = false;
    nextHoleBtn.textContent = isTh
      ? `ไปหลุมถัดไปพร้อมกัน (${nextHole.id}) →`
      : `Next Hole Together (${nextHole.id}) →`;
  } else {
    nextHoleBtn.disabled = true;
    nextHoleBtn.textContent = isTh ? "รอ Host ไปหลุมถัดไป..." : "Waiting for Host...";
  }
}

function openOlympicModal(preferredCourse = null) {
  const hole = getHole();
  olympicModalCourse = preferredCourse || hole.course || "C";
  olympicExpandedPlayerId = (mp?.inRoom && mp.playerId) ? mp.playerId : "__solo__";
  document.getElementById("olympic-modal").classList.remove("is-hidden");
  renderOlympicModal();
}

function closeOlympicModal() {
  document.getElementById("olympic-modal").classList.add("is-hidden");
}

function renderOlympicModal() {
  const isTh = lang === "th";
  const hole = getHole();
  const inMp = Boolean(mp?.inRoom && mp.room?.players?.length);
  const courseCodes = olympicModalCourse === "ALL" ? ["C", "A", "B"] : [olympicModalCourse];

  document.getElementById("olympic-modal-title").textContent = inMp
    ? (mp.room.roomName || (isTh ? `ห้อง ${mp.room.code}` : `Room ${mp.room.code}`))
    : (isTh ? "Kaeng Krachan 27H" : "Kaeng Krachan 27H");
  document.getElementById("olympic-modal-sub").textContent = inMp
    ? (isTh ? `Stroke Play · ห้อง ${mp.room.code} · หลุม ${mp.room.holeId}` : `Stroke Play · Room ${mp.room.code} · Hole ${mp.room.holeId}`)
    : (isTh ? `Stroke Play · ${olympicModalCourse === "ALL" ? "ครบ 27 หลุม" : getCourseDisplayName(olympicModalCourse, true)}` : `Stroke Play · ${olympicModalCourse === "ALL" ? "All 27 Holes" : getCourseDisplayName(olympicModalCourse, false)}`);

  document.getElementById("lbl-oly-c").textContent = isTh ? "ภูเขา C" : "Mtn C";
  document.getElementById("lbl-oly-a").textContent = isTh ? "ทะเลสาบ A" : "Lake A";
  document.getElementById("lbl-oly-b").textContent = isTh ? "หุบเขา B" : "Valley B";
  document.getElementById("lbl-oly-all").textContent = isTh ? "27 หลุม" : "27H";
  document.getElementById("btn-oly-to-rank").textContent = isTh ? "แชร์ / คลับเฮาส์" : "Share / Rank";

  document.querySelectorAll("[data-ocourse]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.ocourse === olympicModalCourse);
  });

  const filterCode = olympicModalCourse === "ALL" ? null : olympicModalCourse;
  let rows;
  if (inMp) {
    rows = assignOlympicRanks(mp.room.players.map((p) => {
      const st = computeScoresSummary(p.scores || {}, filterCode);
      return {
        id: p.id,
        name: p.name,
        slot: p.slot,
        colorHex: p.colorHex || "#D2FA28",
        isYou: p.id === mp.playerId,
        isBench: false,
        scores: p.scores || {},
        gross: st.gross,
        diff: st.diff,
        thru: st.thru,
        subNote: mpPlayerStateLabel(p),
      };
    }));
  } else {
    const mySt = computeScoresSummary(scoreMap, filterCode);
    const benchThru = Math.max(1, mySt.thru);
    const targetTot = filterCode ? 9 : 27;
    const proDiff = -Math.max(1, Math.round((benchThru / targetTot) * (filterCode ? 3 : 9)));
    const benchPar = mySt.parSum || (filterCode ? 36 : 108);
    rows = assignOlympicRanks([
      {
        id: "__solo__",
        name: playerName || (isTh ? "โปรแก่งกระจาน" : "KKCC Golfer"),
        slot: 0,
        colorHex: "#D2FA28",
        isYou: true,
        isBench: false,
        scores: scoreMap,
        gross: mySt.gross,
        diff: mySt.diff,
        thru: mySt.thru,
        subNote: isTh ? `หลุมปัจจุบัน ${hole.id}` : `Current Hole ${hole.id}`,
      },
      {
        id: "bench-pro",
        name: isTh ? "เกณฑ์โปรสนาม" : "Course Pro",
        slot: 1,
        colorHex: "#e5c158",
        isYou: false,
        isBench: true,
        scores: {},
        gross: benchPar + proDiff,
        diff: proDiff,
        thru: benchThru,
        subNote: isTh ? "เกณฑ์เปรียบเทียบ" : "Benchmark",
      },
      {
        id: "bench-par",
        name: isTh ? "พาร์สนาม" : "Even Par",
        slot: 2,
        colorHex: "#8da394",
        isYou: false,
        isBench: true,
        scores: {},
        gross: benchPar,
        diff: 0,
        thru: benchThru,
        subNote: `Par ${filterCode ? 36 : 108}`,
      },
    ]);
  }

  if (olympicExpandedPlayerId && !rows.some((r) => r.id === olympicExpandedPlayerId && !r.isBench)) {
    olympicExpandedPlayerId = rows.find((r) => r.isYou)?.id || rows.find((r) => !r.isBench)?.id || null;
  }

  const bodyEl = document.getElementById("olympic-modal-body");
  bodyEl.innerHTML = renderAccordionLeaderboardHtml(rows, {
    expandedId: olympicExpandedPlayerId,
    courseCodes,
    highlightHoleId: hole.id,
    isTh,
    attrName: "data-oly-acc",
  });

  bodyEl.querySelectorAll("[data-oly-acc]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.olyAcc;
      olympicExpandedPlayerId = olympicExpandedPlayerId === id ? null : id;
      renderOlympicModal();
    });
  });
}

// ============================================================================
// KAENG KRACHAN REAL-WORLD EVENTS, PROMOTIONS & CLUB NEWS HUB (#event-modal)
// ============================================================================
let eventFilterTab = "all"; // 'all' | 'tournament' | 'promo' | 'news'

function openEventModal(tab = "all") {
  eventFilterTab = tab;
  document.getElementById("event-modal").classList.remove("is-hidden");
  renderEventModal();
}

function closeEventModal() {
  document.getElementById("event-modal").classList.add("is-hidden");
}

function renderEventModal() {
  const isTh = lang === "th";
  document.getElementById("event-modal-title").textContent = isTh
    ? "แก่งกระจาน คันทรี่ คลับ"
    : "Kaeng Krachan Country Club";
  document.getElementById("event-modal-sub").textContent = isTh
    ? "ข่าวสาร ทัวร์นาเมนต์ และโปรโมชั่นออกรอบจริง"
    : "Real-World Club Events, Promotions & News";
  document.getElementById("ev-tab-all").textContent = isTh ? "ทั้งหมด" : "All";
  document.getElementById("ev-tab-tourn").textContent = isTh ? "ทัวร์นาเมนต์" : "Tournaments";
  document.getElementById("ev-tab-promo").textContent = isTh ? "โปรโมชั่น" : "Promotions";
  document.getElementById("ev-tab-news").textContent = isTh ? "ข่าวสาร" : "News";
  document.getElementById("ev-foot-note").textContent = isTh
    ? CLUB_INFO.rateDisclaimerTh
    : CLUB_INFO.rateDisclaimerEn;
  document.getElementById("btn-ev-call").textContent = isTh
    ? `โทร ${CLUB_INFO.phone}`
    : `Call ${CLUB_INFO.phone}`;

  document.querySelectorAll("[data-evtab]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.evtab === eventFilterTab);
  });

  const mapsUrl = "https://www.google.com/maps/place/Kaeng+Krachan+Country+Club/@12.8822666,99.7564023,17z";
  const showTourn = eventFilterTab === "all" || eventFilterTab === "tournament";
  const showPromo = eventFilterTab === "all" || eventFilterTab === "promo";
  const showNews = eventFilterTab === "all" || eventFilterTab === "news";

  const tournHtml = showTourn ? `
    <section class="ev-section">
      ${eventFilterTab === "all" ? `<div class="ev-sec-label">${isTh ? "ทัวร์นาเมนต์ประจำปี" : "Featured Tournament"}</div>` : ""}
      <article class="ev-poster">
        <div class="ev-poster-media">
          <img src="/assets/events/event_festival.webp?v=20261229mp35" alt="Kaeng Krachan Golf Festival" loading="eager" decoding="async" />
          <div class="ev-date-tile">
            <span class="ev-dt-mon">${isTh ? "ก.ย." : "SEP"}</span>
            <span class="ev-dt-day">3–4</span>
          </div>
          <span class="ev-photo-chip">${isTh ? "หัวหิน–ชะอำ กอล์ฟ เฟสติวัล" : "Hua Hin Golf Festival"}</span>
        </div>
        <div class="ev-poster-body">
          <h3 class="ev-title">${isTh ? "Hua Hin & Cha-Am Golf Festival · สนามแก่งกระจาน" : "Hua Hin & Cha-Am Golf Festival · Kaeng Krachan"}</h3>
          <div class="ev-fact-strip">
            <span>${isTh ? "คอร์ส Mountain & Lake (18 หลุม)" : "Mountain & Lake Courses (18H)"}</span>
            <span class="ev-fact-price">${isTh ? "~฿2,026 / ท่าน" : "~฿2,026 / player"}</span>
          </div>
          <p class="ev-desc">${isTh
            ? "รอบแข่งขันประจำเทศกาลกอล์ฟโซนหัวหิน–ชะอำ บนคอร์สภูเขา Jack Nicklaus และทะเลสาบ รวมกรีนฟี แคดดี้ งานเลี้ยงอาหารค่ำ และของรางวัล"
            : "Official regional tournament stop across the Jack Nicklaus Mountain and Lake loops — includes green fee, caddie, dinner banquet, and prizes."}</p>
          <div class="ev-actions">
            <a class="ev-btn-pri" href="tel:${CLUB_INFO.phone.replace(/[^0-9+]/g, "")}">${isTh ? "โทรสมัคร / สอบถาม" : "Call to Register"}</a>
            <button type="button" class="ev-btn-sec" data-evact="book">${isTh ? "ข้อมูลสนามและจองรอบ" : "Club Info & Booking"}</button>
          </div>
        </div>
      </article>
    </section>
  ` : "";

  const promoHtml = showPromo ? `
    <section class="ev-section">
      ${eventFilterTab === "all" ? `<div class="ev-sec-label">${isTh ? "โปรโมชั่นออกรอบและแพ็กเกจ" : "Green Fee & Resort Packages"}</div>` : ""}
      <div class="ev-promo-grid">
        <article class="ev-promo-card">
          <div class="ev-promo-media">
            <img src="/assets/events/promo_greenfee.webp?v=20261229mp35" alt="All-In Green Fee Package" loading="lazy" decoding="async" />
            <span class="ev-photo-chip">${isTh ? "All-In 18 หลุม" : "All-In 18H"}</span>
          </div>
          <div class="ev-promo-body">
            <h3 class="ev-promo-title">${isTh ? "โปรกรีนฟีครบจบ วันธรรมดา / วันหยุด" : "All-Inclusive Green Fee"}</h3>
            <div class="ev-rate-rows">
              <div class="ev-rate-row">
                <span>${isTh ? "วันธรรมดา" : "Weekday"}</span>
                <strong>~฿1,199</strong>
              </div>
              <div class="ev-rate-row">
                <span>${isTh ? "เสาร์–อาทิตย์ / นักขัตฤกษ์" : "Weekend / Holiday"}</span>
                <strong>~฿1,399+</strong>
              </div>
            </div>
            <p class="ev-promo-note">${isTh
              ? "รวมกรีนฟี 18 หลุม + แคดดี้ + รถกอล์ฟนั่งร่วม"
              : "Includes 18H green fee, caddie, and shared cart."}</p>
            <button type="button" class="ev-promo-btn" data-evact="book">${isTh ? "จองออกรอบ" : "Book Tee Time"}</button>
          </div>
        </article>

        <article class="ev-promo-card">
          <div class="ev-promo-media">
            <img src="/assets/events/promo_stayplay.webp?v=20261229mp35" alt="Kaeng Krachan Stay & Play Resort" loading="lazy" decoding="async" />
            <span class="ev-photo-chip">Stay &amp; Play</span>
          </div>
          <div class="ev-promo-body">
            <h3 class="ev-promo-title">${isTh ? "พักรีสอร์ท + ออกรอบ 27 หลุม" : "Resort Stay & Play · 27 Holes"}</h3>
            <div class="ev-rate-rows">
              <div class="ev-rate-row">
                <span>${isTh ? "คอร์สสนาม" : "Courses"}</span>
                <strong class="is-neutral">Mountain · Lake · Valley</strong>
              </div>
              <div class="ev-rate-row">
                <span>${isTh ? "ทำเล" : "Location"}</span>
                <strong class="is-neutral">${isTh ? "ห่างหัวหิน 45 นาที" : "45 min from Hua Hin"}</strong>
              </div>
            </div>
            <p class="ev-promo-note">${isTh
              ? "เหมาะสำหรับทริปสุดสัปดาห์ ก๊วนเพื่อน และกอล์ฟเอ้าท์ติ้งองค์กร"
              : "Ideal for weekend getaways, friend groups, and corporate outings."}</p>
            <button type="button" class="ev-promo-btn" data-evact="book">${isTh ? "สอบถามแพ็กเกจ" : "Inquire Package"}</button>
          </div>
        </article>
      </div>
    </section>
  ` : "";

  const newsHtml = showNews ? `
    <section class="ev-section">
      ${eventFilterTab === "all" ? `<div class="ev-sec-label">${isTh ? "ข่าวสารและประกาศสนาม" : "Club News & Announcements"}</div>` : ""}
      <div class="ev-news-box">
        <article class="ev-news-item">
          <div class="ev-news-top">
            <span class="ev-news-tag">${isTh ? "ประกาศสนาม" : "Course Update"}</span>
            <span class="ev-date">${isTh ? "27 หลุมมาตรฐาน" : "27 Championship Holes"}</span>
          </div>
          <h4 class="ev-news-title">${isTh ? "เปิดจองออกรอบครบ 3 คอร์ส — แนะนำสำรองเวลาล่วงหน้า" : "All 3 Loops Open — Advance Tee-Time Booking Recommended"}</h4>
          <p class="ev-news-desc">${isTh
            ? "สัมผัสคอร์สภูเขา Jack Nicklaus (9 หลุม) และคอร์สทะเลสาบ–หุบเขา (18 หลุม) สามารถตรวจสอบเวลาทีไทม์และสภาพสนามล่าสุดกับฝ่ายรับจองโดยตรงก่อนเดินทาง"
            : "Experience the 9-hole Jack Nicklaus Mountain loop alongside the 18-hole Lake and Valley courses. Confirm daily tee times and seasonal availability with the Pro Shop."}</p>
        </article>

        <article class="ev-news-item">
          <div class="ev-news-top">
            <span class="ev-news-tag">${isTh ? "ก๊วนและองค์กร" : "Group Outings"}</span>
            <span class="ev-date">${isTh ? "Shotgun / Group" : "Shotgun / Group"}</span>
          </div>
          <h4 class="ev-news-title">${isTh ? "รับจัดแข่งขันกอล์ฟองค์กร ก๊วนสังสรรค์ และงานเลี้ยงคลับเฮาส์" : "Corporate Tournaments, Club Groups & Clubhouse Dining"}</h4>
          <p class="ev-news-desc">${isTh
            ? "รองรับการปิดรอบแบบ Shotgun Start หรือจัดกลุ่ม Tee-Time ต่อเนื่อง พร้อมบริการอาหารและห้องจัดเลี้ยงหลังจบการแข่งขัน"
            : "Full tournament support for Shotgun Starts or consecutive tee-time blocks with clubhouse banquet catering."}</p>
        </article>

        <article class="ev-news-item">
          <div class="ev-news-top">
            <span class="ev-news-tag">${isTh ? "การเดินทาง" : "Directions"}</span>
            <span class="ev-date">${isTh ? "อ.แก่งกระจาน จ.เพชรบุรี" : "Kaeng Krachan, Phetchaburi"}</span>
          </div>
          <h4 class="ev-news-title">${isTh ? "พิกัดสนามริมขอบอุทยานแห่งชาติแก่งกระจาน" : "Scenic Hillside Location Beside Kaeng Krachan National Park"}</h4>
          <p class="ev-news-desc">${isTh
            ? "เดินทางสะดวกจากชะอำ–หัวหินประมาณ 45 นาที หรือจากกรุงเทพฯ ประมาณ 2.5 ชั่วโมง"
            : "45 minutes from Hua Hin / Cha-Am and approximately 2.5 hours southwest of Bangkok."}</p>
          <a class="ev-news-link" href="${mapsUrl}" target="_blank" rel="noopener">${isTh ? "เปิดพิกัดบน Google Maps ↗" : "Open in Google Maps ↗"}</a>
        </article>
      </div>
    </section>
  ` : "";

  const listEl = document.getElementById("event-list");
  listEl.innerHTML = `${tournHtml}${promoHtml}${newsHtml}`;

  listEl.querySelectorAll("[data-evact]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const act = btn.dataset.evact;
      closeEventModal();
      if (act === "book") {
        document.getElementById("book-modal").classList.remove("is-hidden");
      }
    });
  });
}

const mp = new MultiplayerClient({
  onConnectionChange: () => renderMultiplayerUI(),
  onRoomState: (room) => {
    if (!room) {
      remoteGolfers.disposeAll();
      syncSlingConfig();
      updateBallGuide();
      renderMultiplayerUI();
      renderHUD();
      return;
    }
    const hole = getHole();
    if (Number.isFinite(room.windMph)) {
      windMph = room.windMph;
      windAngleDeg = room.windAngleDeg ?? 0;
    }
    // Sync guest to room's active hole if different
    if (room.holeId && room.holeId !== hole.id) {
      const idx = HOLES_27.findIndex((h) => h.id === room.holeId);
      if (idx >= 0) {
        const targetMode = room.phase === "playing" && (camMode === "sling" || camMode === "flight" || camMode === "aim" || camMode === "scout")
          ? "sling"
          : "drone";
        loadHole(idx, targetMode, { fromSync: true });
      }
    }
    remoteGolfers.syncRoomPlayers(room, mp.playerId, getHole());
    syncSlingConfig();
    updateBallGuide();
    renderMultiplayerUI();
    renderHUD();
  },
  onShotStart: (ev) => {
    if (ev.launch && Number.isFinite(ev.launch.yaw)) {
      specFlightDir.set(Math.sin(ev.launch.yaw), 0, -Math.cos(ev.launch.yaw)).normalize();
    }
    remoteGolfers.onPeerShotStart(ev, getHole());
    if (ev.holeId === getHole().id) {
      const clubTxt = ev.clubName ? ` · ${ev.clubName}` : "";
      showCallout(ev.name, `${lang === "th" ? "ช็อต" : "SHOT"} #${ev.strokes}${clubTxt}`, 1400);
    }
    syncSlingConfig();
  },
  onBallPos: (ev) => {
    remoteGolfers.onPeerBallPos(ev);
  },
  onTurnChange: (ev) => {
    const isPlayFlow = camMode === "sling" || camMode === "aim" || camMode === "scout" || camMode === "flight";
    if (isPlayFlow && camMode !== "sling" && physics.state !== "flying" && physics.state !== "rolling") {
      setMode("sling");
    }
    syncSlingConfig();
    updateBallGuide();
    renderMultiplayerUI();
    if (ev.turnPlayerId === mp.playerId) {
      slingLookBiasY = 0;
      audio.playLobbyChime("ready");
      showCallout(
        lang === "th" ? (strokesOnHole === 0 ? "ทีออฟ · ช็อตแรก" : "ถึงช็อตคุณ") : (strokesOnHole === 0 ? "ON THE TEE" : "YOUR SHOT"),
        `${lang === "th" ? "ช็อตที่" : "SHOT"} ${strokesOnHole + 1}`,
        1900
      );
    } else if (!isPlayFlow) {
      // Only show top toast if user is outside Play mode (Play mode already updates Scorebug & Turn Capsule cleanly!)
      showMpToast(
        `${ev.name} · ${lang === "th" ? "ช็อต" : "Shot"} ${(ev.strokes || 0) + 1}`,
        ev.colorHex || "#38D9FF",
        2200
      );
    }
  },
  onHoleComplete: (ev) => {
    audio.playLobbyChime("start");
    hideCallout();
    showMpToast(
      lang === "th" ? `ลงหลุมครบทุกคนแล้ว · สรุปหลุม ${ev.holeId}` : `All finished · Hole ${ev.holeId} summary`,
      "#D2FA28",
      2600
    );
    syncSlingConfig();
    updateBallGuide();
    renderMultiplayerUI();
    renderHUD();
  },
  onHoleSync: (ev) => {
    const idx = HOLES_27.findIndex((h) => h.id === ev.holeId);
    if (idx >= 0) {
      if (Number.isFinite(ev.windMph)) {
        windMph = ev.windMph;
        windAngleDeg = ev.windAngleDeg ?? 0;
      }
      if (mp.room) {
        mp.room.holeId = ev.holeId;
        mp.room.holeSummaryOpen = false;
        if (ev.turnPlayerId) mp.room.turnPlayerId = ev.turnPlayerId;
      }
      if (ev.targetMode === "sling") {
        document.getElementById("mp-modal").classList.add("is-hidden");
      }
      document.getElementById("map-modal").classList.add("is-hidden");
      const wantMode = ev.targetMode === "sling" ? "sling" : "drone";
      if (getHole().id !== ev.holeId || camMode !== wantMode || strokesOnHole > 0 || isHoledOut) {
        loadHole(idx, wantMode, { fromSync: true });
      }
      const turnP = mp.turnPlayer;
      const turnNote = turnP
        ? (turnP.id === mp.playerId
            ? (lang === "th" ? "ทีออฟ · ช็อต 1" : "On the tee · Shot 1")
            : (lang === "th" ? `${turnP.name} · ช็อต 1` : `${turnP.name} · Shot 1`))
        : `${ev.by || "HOST"}`;
      showCallout(
        lang === "th" ? `หลุม ${ev.holeId}` : `HOLE ${ev.holeId}`,
        turnNote,
        2100
      );
      syncSlingConfig();
      updateBallGuide();
      renderMultiplayerUI();
    }
  },
  onStartPlay: (ev) => {
    const idx = HOLES_27.findIndex((h) => h.id === ev.holeId);
    if (mp.room) {
      mp.room.phase = "playing";
      mp.room.holeSummaryOpen = false;
      if (ev.turnPlayerId) mp.room.turnPlayerId = ev.turnPlayerId;
    }
    document.getElementById("mp-modal").classList.add("is-hidden");
    document.getElementById("map-modal").classList.add("is-hidden");
    if (idx >= 0 && getHole().id !== ev.holeId) {
      loadHole(idx, "sling", { fromSync: true });
    } else {
      setMode("sling");
    }
    const hole = getHole();
    mp.sendBallPosThrottled(hole.id, physics.pos, physics.getDistanceToPinM(hole), "aiming", true);
    audio.playLobbyChime("start");
    syncSlingConfig();
    updateBallGuide();
    renderMultiplayerUI();
    const firstP = mp.turnPlayer;
    if (ev.turnPlayerId === mp.playerId || !firstP) {
      showCallout(
        `TEE OFF · ${hole.id}`,
        lang === "th" ? "ถึงช็อตคุณ · ช็อต 1" : "On the tee · Shot 1",
        2000
      );
    } else {
      showCallout(
        `TEE OFF · ${hole.id}`,
        lang === "th" ? `${firstP.name} · ช็อต 1` : `${firstP.name} · Shot 1`,
        2000
      );
    }
  },
  onPlayerEvent: (ev) => {
    if (ev.kind === "join") {
      audio.playLobbyChime("join");
      showMpToast(lang === "th" ? `${ev.name} เข้าห้องแล้ว` : `${ev.name} joined`, ev.colorHex);
    } else if (ev.kind === "ready") {
      if (ev.ready) audio.playLobbyChime("ready");
      showMpToast(
        ev.ready ? (lang === "th" ? `${ev.name} พร้อมแล้ว` : `${ev.name} is ready`) : (lang === "th" ? `${ev.name} ยกเลิกพร้อม` : `${ev.name} unready`),
        ev.colorHex,
        2200
      );
    } else if (ev.kind === "leave") {
      audio.playLobbyChime("leave");
      showMpToast(lang === "th" ? `${ev.name} ออกจากห้องแล้ว` : `${ev.name} left`, "#FFB838", 2200);
    } else if (ev.kind === "holed") {
      audio.playCupSink(true);
      showCallout(`${ev.name} · ${ev.badge || "HOLED"}`, `${ev.holeId} · ${ev.strokes} STROKES`, 2200);
    } else if (ev.kind === "water") {
      showCallout(ev.name, lang === "th" ? "ลูกตกน้ำ (+1)" : "WATER HAZARD (+1)", 1600);
    }
  },
});

const openMpModal = () => {
  setMpStatus("");
  const nameIn = document.getElementById("mp-name-input");
  if (!nameIn.value.trim()) nameIn.value = playerName || "";
  renderMultiplayerUI();
  document.getElementById("mp-modal").classList.remove("is-hidden");
  if (!mp.inRoom) startMpLobbyPolling();
};

const closeMpModal = () => {
  stopMpLobbyPolling();
  document.getElementById("mp-modal").classList.add("is-hidden");
};

document.getElementById("nav-mp").addEventListener("click", openMpModal);
document.getElementById("mp-live-pill").addEventListener("click", openMpModal);
document.getElementById("btn-close-mp").addEventListener("click", closeMpModal);
document.getElementById("btn-mp-refresh-rooms").addEventListener("click", () => refreshPublicRooms(true));

document.getElementById("btn-mp-course-prev").addEventListener("click", () => {
  mpHostCfg.courseIdx = (mpHostCfg.courseIdx - 1 + MP_COURSES.length) % MP_COURSES.length;
  renderMpHostConfig();
});
document.getElementById("btn-mp-course-next").addEventListener("click", () => {
  mpHostCfg.courseIdx = (mpHostCfg.courseIdx + 1) % MP_COURSES.length;
  renderMpHostConfig();
});
document.getElementById("btn-mp-holes-opt").addEventListener("click", () => {
  mpHostCfg.holeIdx = (mpHostCfg.holeIdx + 1) % MP_HOLE_OPTS.length;
  renderMpHostConfig();
});
document.getElementById("btn-mp-maxp-opt").addEventListener("click", () => {
  mpHostCfg.maxpIdx = (mpHostCfg.maxpIdx + 1) % MP_MAXP_OPTS.length;
  renderMpHostConfig();
});
document.getElementById("btn-mp-vis-opt").addEventListener("click", () => {
  mpHostCfg.isPublic = !mpHostCfg.isPublic;
  renderMpHostConfig();
});

async function triggerQuickMatch(triggerBtn = null) {
  const rawName = document.getElementById("mp-name-input").value.trim() || playerName || "Golfer";
  playerName = rawName;
  saveJson(PLAYER_NAME_KEY, playerName);
  setMpStatus("");
  if (triggerBtn) triggerBtn.disabled = true;
  try {
    const res = await mp.quickMatch({
      name: playerName,
      windMph,
      windAngleDeg,
      ball: { x: physics.pos.x, y: physics.pos.y, z: physics.pos.z },
    });
    stopMpLobbyPolling();
    if (!res?.matched) {
      startQuickMatchTimer();
      renderMultiplayerUI();
    }
  } catch (err) {
    setMpStatus(getMpErrorMessage(err), false);
  } finally {
    if (triggerBtn) triggerBtn.disabled = false;
  }
}

document.getElementById("btn-mp-quick-match").addEventListener("click", (e) => triggerQuickMatch(e.currentTarget));
document.getElementById("btn-mp-qm-cancel").addEventListener("click", async () => {
  stopQuickMatchTimer();
  await mp.leaveRoom();
  renderMultiplayerUI();
  startMpLobbyPolling();
  renderHUD();
});
document.getElementById("btn-mp-qm-copy").addEventListener("click", async () => {
  if (!mp.roomCode) return;
  const inviteUrl = buildRoomInviteUrl(mp.roomCode);
  try { await navigator.clipboard.writeText(inviteUrl); } catch { window.prompt("Copy Invite URL:", inviteUrl); }
  const btn = document.getElementById("btn-mp-qm-copy");
  const lbl = document.getElementById("lbl-mp-qm-copy");
  btn.classList.add("is-copied");
  lbl.textContent = lang === "th" ? "คัดลอกแล้ว ✓" : "Copied ✓";
  setTimeout(() => {
    btn.classList.remove("is-copied");
    lbl.textContent = lang === "th" ? "ชวนเพื่อนเข้าคิวนี้" : "Invite Friend";
  }, 1600);
});

async function joinRoomByCode(code, triggerBtn = null) {
  const clean = String(code || "").trim().toUpperCase();
  const rawName = document.getElementById("mp-name-input").value.trim() || playerName || "Golfer";
  playerName = rawName;
  saveJson(PLAYER_NAME_KEY, playerName);
  setMpStatus("");
  if (triggerBtn) triggerBtn.disabled = true;
  try {
    await mp.joinRoom({ code: clean, name: playerName });
    stopMpLobbyPolling();
    setMpStatus("");
  } catch (err) {
    setMpStatus(getMpErrorMessage(err), false);
    refreshPublicRooms(false);
  } finally {
    if (triggerBtn) triggerBtn.disabled = false;
  }
}

document.getElementById("btn-mp-create").addEventListener("click", async () => {
  const btn = document.getElementById("btn-mp-create");
  const rawName = document.getElementById("mp-name-input").value.trim() || playerName || "Host";
  const rawRoomName = document.getElementById("mp-room-name-input").value.trim();
  playerName = rawName;
  saveJson(PLAYER_NAME_KEY, playerName);
  setMpStatus("");
  btn.disabled = true;
  try {
    const course = MP_COURSES[mpHostCfg.courseIdx];
    const startIdx = HOLES_27.findIndex((h) => h.id === course.startHole);
    if (startIdx >= 0 && getHole().id !== course.startHole) {
      loadHole(startIdx, "drone", { fromSync: true });
    }
    const hole = getHole();
    await mp.createRoom({
      name: playerName,
      roomName: rawRoomName || (lang === "th" ? `ก๊วน ${playerName}` : `${playerName}'s Room`),
      courseCode: course.code,
      holeId: hole.id,
      holeCount: MP_HOLE_OPTS[mpHostCfg.holeIdx],
      maxPlayers: MP_MAXP_OPTS[mpHostCfg.maxpIdx],
      isPublic: mpHostCfg.isPublic,
      windMph,
      windAngleDeg,
      ball: { x: physics.pos.x, y: physics.pos.y, z: physics.pos.z },
    });
    stopMpLobbyPolling();
    setMpStatus("");
  } catch (err) {
    setMpStatus(getMpErrorMessage(err), false);
  } finally {
    btn.disabled = false;
  }
});

const joinFromInput = () => joinRoomByCode(document.getElementById("mp-code-input").value, document.getElementById("btn-mp-join"));

document.getElementById("btn-mp-join").addEventListener("click", joinFromInput);
document.getElementById("mp-code-input").addEventListener("input", () => setMpStatus(""));
document.getElementById("mp-code-input").addEventListener("keydown", (e) => {
  if (e.key === "Enter") joinFromInput();
});

document.getElementById("mp-active-name-input").addEventListener("change", (e) => {
  const next = e.target.value.trim();
  if (!next) return;
  playerName = next;
  saveJson(PLAYER_NAME_KEY, playerName);
  mp.sendAction("rename", { name: next });
});

document.getElementById("btn-mp-copy-link").addEventListener("click", async () => {
  if (!mp.roomCode) return;
  const inviteUrl = buildRoomInviteUrl(mp.roomCode);
  try { await navigator.clipboard.writeText(inviteUrl); } catch { window.prompt("Copy Invite URL:", inviteUrl); }
  const btn = document.getElementById("btn-mp-copy-link");
  const lbl = document.getElementById("lbl-mp-copy-link");
  btn.classList.add("is-copied");
  lbl.textContent = lang === "th" ? "คัดลอกแล้ว ✓" : "Copied ✓";
  setTimeout(() => {
    btn.classList.remove("is-copied");
    lbl.textContent = lang === "th" ? "คัดลอกลิงก์" : "Copy Link";
  }, 1600);
});

document.getElementById("btn-mp-copy-code").addEventListener("click", async () => {
  if (!mp.roomCode) return;
  try { await navigator.clipboard.writeText(mp.roomCode); } catch { window.prompt("Room Code:", mp.roomCode); }
  const btn = document.getElementById("btn-mp-copy-code");
  const lbl = document.getElementById("lbl-mp-copy-code");
  btn.classList.add("is-copied");
  lbl.textContent = lang === "th" ? "คัดลอกแล้ว ✓" : "Copied ✓";
  setTimeout(() => {
    btn.classList.remove("is-copied");
    lbl.textContent = lang === "th" ? "คัดลอกรหัส" : "Copy Code";
  }, 1600);
});

document.getElementById("btn-mp-ready").addEventListener("click", async () => {
  if (!mp.inRoom || mp.isHost) return;
  const nextReady = !Boolean(mp.me?.ready);
  audio.playLobbyChime("ready");
  await mp.sendAction("toggle_ready", { ready: nextReady });
});

document.getElementById("btn-mp-start-play").addEventListener("click", async () => {
  if (!mp.inRoom) return;
  const hole = getHole();
  document.getElementById("mp-modal").classList.add("is-hidden");
  if (mp.isHost) {
    await mp.sendAction("start_play", { holeId: hole.id });
  } else {
    const idx = HOLES_27.findIndex((h) => h.id === mp.room.holeId);
    if (idx >= 0 && getHole().id !== mp.room.holeId) loadHole(idx, "sling", { fromSync: true });
    else setMode("sling");
    mp.sendBallPosThrottled(getHole().id, physics.pos, physics.getDistanceToPinM(getHole()), "aiming", true);
  }
});

document.getElementById("btn-mp-pick-hole").addEventListener("click", () => {
  document.getElementById("mp-modal").classList.add("is-hidden");
  openMapModal();
});

const cycleActiveRoomCourse = (dir) => {
  if (!mp.inRoom || !mp.isHost) return;
  const courseList = MP_COURSES.slice(0, 3); // C (Mountain), A (Lake), B (Valley)
  const curHole = HOLES_27.find((h) => h.id === mp.room?.holeId) || getHole();
  const curIdx = Math.max(0, courseList.findIndex((c) => c.code === curHole.course));
  const nextCourse = courseList[(curIdx + dir + courseList.length) % courseList.length];
  const nextHoleIdx = HOLES_27.findIndex((h) => h.id === nextCourse.startHole);
  if (nextHoleIdx >= 0) {
    loadHole(nextHoleIdx, "drone");
    renderMultiplayerUI();
  }
};
document.getElementById("btn-mp-room-prev").addEventListener("click", () => cycleActiveRoomCourse(-1));
document.getElementById("btn-mp-room-next").addEventListener("click", () => cycleActiveRoomCourse(1));

document.getElementById("btn-mp-leave").addEventListener("click", async () => {
  await mp.leaveRoom();
  setMpStatus("");
  renderMultiplayerUI();
  startMpLobbyPolling();
  renderHUD();
});

loadHole(currentHoleIdx, "drone");
animate();
fetchKaengKrachanWeather();
setInterval(() => fetchKaengKrachanWeather(false), WEATHER_REFRESH_MS);
requestAnimationFrame(() => {
  setTimeout(async () => {
    document.getElementById("loading-screen").classList.add("hidden");
    preloadOverworldMap();
    // Auto-join live multiplayer room when opened via ?room=XXXXXX invite link!
    const inviteCode = parseRoomFromUrl();
    if (inviteCode) {
      document.getElementById("mp-code-input").value = inviteCode;
      openMpModal();
      const autoName = playerName || `Guest ${Math.floor(10 + Math.random() * 89)}`;
      try {
        await mp.joinRoom({ code: inviteCode, name: autoName });
        setMpStatus("");
      } catch (err) {
        setMpStatus(getMpErrorMessage(err), false);
      }
    }
  }, 420);
});
