import * as THREE from "three";
import { sampleTerrain, sampleNormal } from "./terrain.js?v=20261229mp26";

const YARDS_PER_M = 1.0936133;
const M_PER_YARD = 0.9144;
const GRAVITY = 9.81;
export const BALL_RADIUS = 0.068;

// ============================================================================
// PROCEDURAL 332-DIMPLE TOUR URETHANE GOLF BALL & SOFT CONTACT SHADOW TEXTURES
// ============================================================================
let _dimpleFieldCache = null;
let _sharedBumpMap = null;
let _sharedRoughMap = null;
const _ballMapsCache = new Map();
let _softShadowTex = null;

function _buildDimpleField(W = 512, H = 256, numDimples = 240) {
  if (_dimpleFieldCache) return _dimpleFieldCache;
  // Golden-angle Fibonacci sphere distribution -> zero polar distortion, uniform circular dimples everywhere
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const numBands = 16;
  const bands = Array.from({ length: numBands }, () => []);
  for (let i = 0; i < numDimples; i++) {
    const cy = 1 - ((i + 0.5) / numDimples) * 2;
    const r = Math.sqrt(Math.max(0, 1 - cy * cy));
    const phi = i * goldenAngle;
    const cx = Math.cos(phi) * r;
    const cz = Math.sin(phi) * r;
    const b = Math.min(numBands - 1, Math.max(0, Math.floor(((1 - cy) * 0.5) * numBands)));
    bands[b].push(cx, cy, cz);
  }

  const dimpleRadiusRad = 0.112;
  const cosR = Math.cos(dimpleRadiusRad);
  const invSpan = 1 / (1 - cosR);
  const bowlArr = new Float32Array(W * H);

  for (let py = 0; py < H; py++) {
    const v = (py + 0.5) / H; // 0 = north pole, 1 = south pole
    const theta = v * Math.PI;
    const sinT = Math.sin(theta);
    const sy = Math.cos(theta);
    const bMid = Math.min(numBands - 1, Math.max(0, Math.floor(v * numBands)));
    const bMin = Math.max(0, bMid - 1);
    const bMax = Math.min(numBands - 1, bMid + 1);

    for (let px = 0; px < W; px++) {
      const u = (px + 0.5) / W;
      const phi = u * Math.PI * 2;
      const sx = Math.cos(phi) * sinT;
      const sz = Math.sin(phi) * sinT;

      let bestDot = -1;
      for (let b = bMin; b <= bMax; b++) {
        const arr = bands[b];
        for (let k = 0; k < arr.length; k += 3) {
          const d = sx * arr[k] + sy * arr[k + 1] + sz * arr[k + 2];
          if (d > bestDot) bestDot = d;
        }
      }

      if (bestDot > cosR) {
        const u2 = (1 - bestDot) * invSpan; // 0 at center, 1 at rim
        const oneMinus = 1 - u2;
        bowlArr[py * W + px] = oneMinus * (1 - u2 * 0.18);
      }
    }
  }

  _dimpleFieldCache = { W, H, bowlArr };
  return _dimpleFieldCache;
}

/**
 * Generates cached PBR textures (satin urethane albedo + equatorial Tour alignment stripe,
 * sculpted 240-dimple bumpMap, and urethane roughnessMap) for realistic golf balls (never smooth snooker spheres!).
 */
export function createGolfBallMaps(accentHex = "#1e2e23", opts = {}) {
  if (typeof document === "undefined") return null;
  const isPeer = Boolean(opts.isPeer);
  const key = `${accentHex || "self"}|${isPeer ? "p" : "s"}`;
  if (_ballMapsCache.has(key)) return _ballMapsCache.get(key);

  const { W, H, bowlArr } = _buildDimpleField(512, 256, 240);

  // Shared dimple bump + urethane roughness maps (computed once for all balls)
  if (!_sharedBumpMap || !_sharedRoughMap) {
    const bumpCvs = document.createElement("canvas");
    bumpCvs.width = W;
    bumpCvs.height = H;
    const bCtx = bumpCvs.getContext("2d");
    const bImg = bCtx.createImageData(W, H);

    const roughCvs = document.createElement("canvas");
    roughCvs.width = W;
    roughCvs.height = H;
    const rCtx = roughCvs.getContext("2d");
    const rImg = rCtx.createImageData(W, H);

    for (let i = 0; i < W * H; i++) {
      const bowl = bowlArr[i];
      const hVal = Math.round((1 - 0.96 * bowl) * 255);
      const rVal = Math.round((0.38 + 0.18 * bowl) * 255); // Satin Tour urethane land (0.38) -> matte dimple cavity (0.56)
      const o = i * 4;
      bImg.data[o] = bImg.data[o + 1] = bImg.data[o + 2] = hVal;
      bImg.data[o + 3] = 255;
      rImg.data[o] = rImg.data[o + 1] = rImg.data[o + 2] = rVal;
      rImg.data[o + 3] = 255;
    }
    bCtx.putImageData(bImg, 0, 0);
    rCtx.putImageData(rImg, 0, 0);

    _sharedBumpMap = new THREE.CanvasTexture(bumpCvs);
    _sharedBumpMap.wrapS = THREE.RepeatWrapping;
    _sharedBumpMap.wrapT = THREE.ClampToEdgeWrapping;
    _sharedBumpMap.anisotropy = 4;

    _sharedRoughMap = new THREE.CanvasTexture(roughCvs);
    _sharedRoughMap.wrapS = THREE.RepeatWrapping;
    _sharedRoughMap.wrapT = THREE.ClampToEdgeWrapping;
    _sharedRoughMap.anisotropy = 4;
  }

  // Albedo map: matte-pearl Tour urethane with distinct dimple micro-AO + crisp Tour alignment stripe
  const colCvs = document.createElement("canvas");
  colCvs.width = W;
  colCvs.height = H;
  const cCtx = colCvs.getContext("2d");
  const cImg = cCtx.createImageData(W, H);
  for (let i = 0; i < W * H; i++) {
    const bowl = bowlArr[i];
    // Warm pearl-white urethane (#f4f5f0) with crisp cavity AO (#c9cfc5) so dimples read clearly at tee & green distance!
    const r = Math.round(244 - 42 * bowl);
    const g = Math.round(245 - 40 * bowl);
    const b = Math.round(240 - 41 * bowl);
    const o = i * 4;
    cImg.data[o] = r;
    cImg.data[o + 1] = g;
    cImg.data[o + 2] = b;
    cImg.data[o + 3] = 255;
  }
  cCtx.putImageData(cImg, 0, 0);

  // Subtle Tour alignment sightline & side stamp (at u=0.5 top crown when teed up, plus opposite side u=0.0)
  const midY = H * 0.5;
  const col = accentHex || "#1e2e23";
  cCtx.save();
  if (isPeer) {
    // Clean twin-track Tour stripe around equator in peer's color
    cCtx.globalAlpha = 0.88;
    cCtx.fillStyle = col;
    cCtx.fillRect(0, midY - 6.5, W, 4.5);
    cCtx.fillRect(0, midY + 2.0, W, 4.5);
    cCtx.globalAlpha = 0.92;
    cCtx.fillStyle = "#f4f5f0";
    cCtx.fillRect(0, midY - 2.0, W, 4.0);
  } else {
    // Self Tour Pro ball: alignment sightline pointing forward along aim meridian (u=0.5 crown & u=0.25/0.75 flank)
    for (const cx of [W * 0.5, W * 0.0, W]) {
      cCtx.globalAlpha = 0.84;
      cCtx.fillStyle = col;
      cCtx.fillRect(cx - 48, midY - 2.2, 96, 4.4);
      cCtx.fillStyle = "#9ec410";
      cCtx.fillRect(cx - 14, midY - 2.2, 28, 4.4);
      cCtx.fillStyle = "#18241b";
      cCtx.globalAlpha = 0.72;
      cCtx.font = "700 12px -apple-system, BlinkMacSystemFont, sans-serif";
      cCtx.textAlign = "center";
      cCtx.textBaseline = "middle";
      cCtx.fillText("KKCC", cx, midY - 14);
      cCtx.fillStyle = "#a22626";
      cCtx.font = "700 11px -apple-system, BlinkMacSystemFont, sans-serif";
      cCtx.fillText("1", cx, midY + 14);
    }
  }
  cCtx.restore();

  const map = new THREE.CanvasTexture(colCvs);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = 4;

  const pack = { map, bumpMap: _sharedBumpMap, roughnessMap: _sharedRoughMap };
  _ballMapsCache.set(key, pack);
  return pack;
}

export function createSoftShadowTexture() {
  if (typeof document === "undefined") return null;
  if (_softShadowTex) return _softShadowTex;
  const S = 64;
  const cvs = document.createElement("canvas");
  cvs.width = S;
  cvs.height = S;
  const ctx = cvs.getContext("2d");
  const g = ctx.createRadialGradient(S * 0.5, S * 0.5, S * 0.06, S * 0.5, S * 0.5, S * 0.5);
  g.addColorStop(0, "rgba(4, 12, 6, 0.92)");
  g.addColorStop(0.52, "rgba(4, 12, 6, 0.52)");
  g.addColorStop(0.84, "rgba(4, 12, 6, 0.14)");
  g.addColorStop(1, "rgba(4, 12, 6, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  _softShadowTex = new THREE.CanvasTexture(cvs);
  return _softShadowTex;
}

/**
 * Procedural Web Audio Golf Foley Synthesizer (titanium Driver crack, iron strike, putter tap,
 * splash, bunker thud, and cup rattle).
 */
export class GolfAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  playStrike(club, isPerfect = false) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const isPutter = !!club.isPutter;
    const isDriver = club.id === "dr" || club.id === "3w";

    // Crisp forged-titanium / iron transient
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isPutter ? "sine" : isDriver ? "sawtooth" : "triangle";
    osc.frequency.setValueAtTime(isPutter ? 300 : isDriver ? 840 : 580, now);
    osc.frequency.exponentialRampToValueAtTime(isPutter ? 110 : 145, now + (isPutter ? 0.045 : 0.095));
    gain.gain.setValueAtTime(isPutter ? 0.16 : isDriver ? 0.24 : 0.26, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isPutter ? 0.06 : 0.12));
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);

    // Subtle crisp chime on Golf Clash PERFECT SHOT!
    if (isPerfect && !isPutter) {
      const bell = ctx.createOscillator();
      const bg = ctx.createGain();
      bell.type = "sine";
      bell.frequency.setValueAtTime(1174.66, now); // D6 sparkle
      bg.gain.setValueAtTime(0.09, now);
      bg.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      bell.connect(bg).connect(ctx.destination);
      bell.start(now);
      bell.stop(now + 0.30);
    }

    if (!isPutter) {
      const len = Math.floor(ctx.sampleRate * 0.085);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.26));
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filt = ctx.createBiquadFilter();
      filt.type = "bandpass";
      filt.frequency.value = isDriver ? 2400 : 1800;
      const g2 = ctx.createGain();
      g2.gain.value = 0.22;
      src.connect(filt).connect(g2).connect(ctx.destination);
      src.start(now);
    }
  }

  playBounce(surface, speed) {
    const ctx = this.ensure();
    if (!ctx || speed < 0.7) return;
    const now = ctx.currentTime;
    const vol = Math.min(0.24, speed * 0.017);

    if (surface === "wood") {
      // Crisp resonant hardwood trunk clack
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(460, now);
      osc.frequency.exponentialRampToValueAtTime(155, now + 0.065);
      g.gain.setValueAtTime(Math.min(0.32, Math.max(0.14, speed * 0.022)), now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      osc.connect(g).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.09);
      return;
    }

    if (surface === "leaves") {
      // Leafy foliage rustle + branch deflection snap
      const len = Math.floor(ctx.sampleRate * 0.22);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.34));
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filt = ctx.createBiquadFilter();
      filt.type = "bandpass";
      filt.frequency.value = 1650;
      filt.Q.value = 1.1;
      const g = ctx.createGain();
      g.gain.value = Math.min(0.28, Math.max(0.12, speed * 0.018));
      src.connect(filt).connect(g).connect(ctx.destination);
      src.start(now);
      return;
    }

    if (surface === "water" || surface === "bunker") {
      const dur = surface === "water" ? 0.34 : 0.16;
      const len = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.36));
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filt = ctx.createBiquadFilter();
      filt.type = "lowpass";
      filt.frequency.value = surface === "water" ? 960 : 620;
      const g = ctx.createGain();
      g.gain.value = surface === "water" ? 0.28 : 0.22;
      src.connect(filt).connect(g).connect(ctx.destination);
      src.start(now);
    } else {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(135, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.06);
      g.gain.setValueAtTime(vol, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      osc.connect(g).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.08);
    }
  }

  playCupSink(isUnderPar = false) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.055, 0.115].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(640 - idx * 75, now + offset);
      osc.frequency.exponentialRampToValueAtTime(220, now + offset + 0.04);
      g.gain.setValueAtTime(0.18, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.05);
      osc.connect(g).connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.06);
    });

    if (isUnderPar) {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        g.gain.setValueAtTime(0.001, now + 0.18 + i * 0.065);
        g.gain.linearRampToValueAtTime(0.08, now + 0.23 + i * 0.065);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.92 + i * 0.065);
        osc.connect(g).connect(ctx.destination);
        osc.start(now + 0.18 + i * 0.065);
        osc.stop(now + 0.98 + i * 0.065);
      });
    }
  }

  playLobbyChime(kind = "join") {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes =
      kind === "leave" ? [587.33, 440.0] :
      kind === "ready" ? [659.25, 987.77] :
      kind === "start" ? [523.25, 659.25, 1046.5] :
      [659.25, 880.0]; // join
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const t0 = now + i * 0.075;
      g.gain.setValueAtTime(0.001, t0);
      g.gain.linearRampToValueAtTime(0.09, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.34);
      osc.connect(g).connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.36);
    });
  }
}

/**
 * Work-energy kinematic launch speed for putts: guarantees a 100% pull reaches the target cup
 * cleanly with firm ~1.05 m/s entry pace at ANY distance (1m tap-ins to 35m lag putts),
 * accurately compensating for fringe/rough friction AND uphill/downhill green elevation!
 */
export function computePuttBaseSpeed(hole, startPos, targetPos, lieSurface) {
  const distM = Math.max(0.4, Math.hypot(targetPos.x - startPos.x, targetPos.z - startPos.z));
  const y0 = sampleTerrain(hole, startPos.x, startPos.z).y;
  const y1 = sampleTerrain(hole, targetPos.x, targetPos.z).y;
  const dY = y1 - y0;

  let muEff = 0.115;
  if (lieSurface === "fringe") {
    const fringeSpan = Math.min(distM, 2.6);
    muEff = (fringeSpan * 0.20 + Math.max(0, distM - fringeSpan) * 0.115) / distM;
  } else if (lieSurface === "fairway" || lieSurface === "tee") {
    muEff = 0.22;
  } else if (lieSurface === "semilow") {
    muEff = 0.34;
  } else if (lieSurface === "rough") {
    muEff = 0.56;
  } else if (lieSurface === "bunker") {
    muEff = 1.4;
  }

  // Rolling slope acceleration uses 0.72 * g in physics loop
  const slopeWork = Math.max(-0.55 * muEff * distM, 0.72 * dY);
  const vCup = 1.08; // Healthy confident cup-entry speed so putts never die short at the lip
  const speed = Math.sqrt(Math.max(1.2, 2 * GRAVITY * (muEff * distM + slopeWork) + vCup * vCup));
  return Math.max(1.8, Math.min(12.8, speed));
}

/**
 * Calibrated launch vector helper shared by real shot physics AND Ball Guide preview!
 */
function computeLaunchParams(club, aimYawRad, powerRatio, curlRatio, needleErr, lieSurface, spinAdjust = 0, puttBaseSpeed = null) {
  let lieFactor = 1.0;
  if (lieSurface === "bunker" && !club.isPutter) lieFactor = 0.72;
  else if (lieSurface === "rough" && !club.isPutter) lieFactor = 0.84;
  else if (lieSurface === "semilow" && !club.isPutter) lieFactor = 0.93;

  const accuracyPenalty = 1.0 - Math.min(0.10, Math.abs(needleErr) * 0.10);
  const effPower = Math.max(0.12, powerRatio) * lieFactor * accuracyPenalty;

  // Needle release timing error pushes/pulls initial direction cleanly
  const launchYaw = aimYawRad + needleErr * (club.isPutter ? 0.055 : 0.085);
  const dirX = Math.sin(launchYaw);
  const dirZ = -Math.cos(launchYaw);

  if (club.isPutter) {
    // True linear-to-target kinematic scaling: 100% pull = exact target speed, 112% = firm extra pace, 50% = gentle lag!
    const speed = puttBaseSpeed
      ? Math.max(0.55, puttBaseSpeed * Math.max(0.16, powerRatio) * accuracyPenalty)
      : 10.8 * Math.sqrt(Math.max(0.05, effPower));
    return {
      vel: new THREE.Vector3(dirX * speed, 0, dirZ * speed),
      backspin: 0,
      sidespin: 0,
      rollingStart: true,
    };
  }

  const targetCarryM = club.carryYds * M_PER_YARD * effPower;
  const loftRad = THREE.MathUtils.degToRad(club.loftDeg);
  const sin2 = Math.max(0.24, Math.sin(2 * loftRad));
  const dragComp = club.carryYds > 210 ? 1.245 : 1.175;
  const v0 = Math.sqrt((targetCarryM * GRAVITY) / sin2) * dragComp;

  const horiz = v0 * Math.cos(loftRad);
  const vert = v0 * Math.sin(loftRad);
  const curlForce = (-curlRatio * 2.85 * (club.curlMult || 1.0)) + needleErr * 0.95;

  // spinAdjust ∈ [-1 (max backspin bite), +1 (max topspin roll)]
  const adjustedBackspin = Math.max(-0.55, Math.min(1.45, club.spin * effPower - spinAdjust * 0.58));

  return {
    vel: new THREE.Vector3(dirX * horiz, vert, dirZ * horiz),
    backspin: adjustedBackspin,
    sidespin: curlForce,
    rollingStart: false,
  };
}

/**
 * Exact 3D Tree Trunk (continuous swept-cylinder) + Leaf Canopy (ellipsoid) Collision Solver.
 * Guarantees golf balls NEVER pass through or tunnel through trees at any speed:
 * - Trunk hit ("wood"): swept segment check + solid radial push-out + crisp hardwood elastic rebound.
 * - Canopy hit ("leaves"): strong foliage drag + lateral branch deflection + downward knock-down.
 */
export function checkTreeCollision(hole, pos, vel, isFlying, allowCanopy, prevPos = null) {
  const colliders = hole && hole.treeColliders;
  if (!colliders || colliders.length === 0) return null;

  for (let i = 0; i < colliders.length; i++) {
    const tr = colliders[i];
    const dx = pos.x - tr.x;
    const dz = pos.z - tr.z;
    // Fast broad-phase horizontal reject (padded for swept segment)
    const maxR = tr.canopyRx + BALL_RADIUS + 1.2;
    const distSq = dx * dx + dz * dz;
    if (distSq > maxR * maxR) continue;

    // 1. Solid Hardwood Trunk Continuous Swept-Cylinder Collision (zero high-speed tunneling!)
    const minY = prevPos ? Math.min(prevPos.y, pos.y) : pos.y;
    const maxY = prevPos ? Math.max(prevPos.y, pos.y) : pos.y;
    if (maxY >= tr.baseY - 0.25 && minY <= tr.trunkTopY) {
      const minR = tr.trunkR + BALL_RADIUS;
      let cx = pos.x;
      let cz = pos.z;
      let cdx = dx;
      let cdz = dz;
      let cDistSq = distSq;
      if (prevPos) {
        const sx = pos.x - prevPos.x;
        const sz = pos.z - prevPos.z;
        const segLenSq = sx * sx + sz * sz;
        if (segLenSq > 1e-8) {
          const u = Math.max(0, Math.min(1, ((tr.x - prevPos.x) * sx + (tr.z - prevPos.z) * sz) / segLenSq));
          cx = prevPos.x + sx * u;
          cz = prevPos.z + sz * u;
          cdx = cx - tr.x;
          cdz = cz - tr.z;
          cDistSq = cdx * cdx + cdz * cdz;
        }
      }
      if (cDistSq < minR * minR) {
        const d = Math.sqrt(cDistSq);
        let nx = d > 0.0001 ? cdx / d : 0;
        let nz = d > 0.0001 ? cdz / d : 0;
        if (d <= 0.0001) {
          const vH = Math.hypot(vel.x, vel.z) || 1;
          nx = -vel.x / vH;
          nz = -vel.z / vH;
        }
        pos.x = tr.x + nx * (minR + 0.03);
        pos.z = tr.z + nz * (minR + 0.03);
        const vn = vel.x * nx + vel.z * nz;
        if (vn < 0) {
          const rest = 0.58;
          vel.x -= (1 + rest) * vn * nx;
          vel.z -= (1 + rest) * vn * nz;
          vel.x *= 0.86;
          vel.z *= 0.86;
          if (isFlying) vel.y *= 0.72;
        }
        return "wood";
      }
    }

    // 2. Dense Leafy Canopy Ellipsoid Collision (flying balls deflect, lose speed & drop!)
    if (isFlying && allowCanopy) {
      const rx = tr.canopyRx + BALL_RADIUS;
      const ry = tr.canopyRy + BALL_RADIUS;
      const dy = pos.y - tr.canopyY;
      const ex = dx / rx;
      const ey = dy / ry;
      const ez = dz / rx;
      if (ex * ex + ey * ey + ez * ez < 1.0) {
        const d = Math.sqrt(distSq);
        const nx = d > 0.0001 ? dx / d : (vel.x >= 0 ? -1 : 1);
        const nz = d > 0.0001 ? dz / d : (vel.z >= 0 ? -1 : 1);
        vel.x = vel.x * 0.32 + nx * 1.45;
        vel.z = vel.z * 0.32 + nz * 1.45;
        vel.y = Math.min(vel.y * 0.22, -2.1);
        return "leaves";
      }
    }
  }
  return null;
}

/**
 * Deterministic Golf Clash Ball-Guide Trajectory Predictor (Calm air — player compensates for Wind!).
 */
export function simulateBallGuide(hole, startPos, club, aimYawRad, powerRatio, curlRatio, lieSurface, spinAdjust = 0, puttBaseSpeed = null) {
  const params = computeLaunchParams(club, aimYawRad, powerRatio, curlRatio, 0, lieSurface, spinAdjust, puttBaseSpeed);
  const p = startPos.clone();
  const v = params.vel.clone();
  let backspin = params.backspin;
  let sidespin = params.sidespin;
  let state = params.rollingStart ? "rolling" : "flying";
  let bounces = 0;
  let landingPos = startPos.clone();
  let hasLanded = params.rollingStart;
  let canopyCd = 0;

  const points = [p.clone()];
  const dt = 1 / 40;
  const maxSteps = club.isPutter ? 120 : 400; // 10.0s airtime budget so full/overpower downhill drives ALWAYS reach touchdown!
  const maxPuttDistM = Math.min(20, Math.max(4.5, Math.hypot(hole.pin.x - startPos.x, hole.pin.z - startPos.z) + 3.0));

  // Lateral perpendicular axis for authentic Magnus curl
  const perpX = Math.cos(aimYawRad);
  const perpZ = Math.sin(aimYawRad);

  let willHole = false;
  for (let s = 0; s < maxSteps; s++) {
    if (canopyCd > 0) canopyCd -= dt;
    if (state === "flying") {
      const spd = v.length();
      const drag = 0.0046 * spd;
      const ax = -drag * v.x + perpX * sidespin * 2.1;
      const ay = -GRAVITY - drag * v.y + backspin * Math.min(2.2, spd * 0.042);
      const az = -drag * v.z + perpZ * sidespin * 2.1;

      const prevGuide = p.clone();
      v.x += ax * dt;
      v.y += ay * dt;
      v.z += az * dt;
      p.addScaledVector(v, dt);

      const treeHit = checkTreeCollision(hole, p, v, true, canopyCd <= 0, prevGuide);
      if (treeHit) {
        points.push(p.clone());
        if (!hasLanded) {
          hasLanded = true;
          landingPos.copy(p);
        }
        // Stop guide cleanly at tree impact (never draw wild backwards ricochet loops across the screen!)
        break;
      }

      points.push(p.clone());

      const samp = sampleTerrain(hole, p.x, p.z);
      const clearedLaunch = s >= 2 || v.y < 0;
      if (clearedLaunch && p.y <= samp.y + BALL_RADIUS) {
        p.y = samp.y + BALL_RADIUS;
        if (!hasLanded) {
          hasLanded = true;
          landingPos.copy(p);
        }
        points.push(p.clone());
        if (samp.surface === "water" || samp.surface === "bunker") break;

        const n = sampleNormal(hole, p.x, p.z);
        const vn = v.dot(n);
        if (vn < 0) {
          const rest = samp.surface === "green" ? 0.30 : 0.40;
          const hDamp = samp.surface === "green" ? Math.max(0.32, 0.66 - backspin * 0.32) : 0.72;
          v.addScaledVector(n, -(1 + rest) * vn);
          v.x *= hDamp;
          v.z *= hDamp;
          backspin *= 0.3;
          bounces++;
        }
        // Golf Clash Ball Guide: landing + 2 crisp bounce arcs (capped cleanly at 22m post-landing)
        const postLandDist = Math.hypot(p.x - landingPos.x, p.z - landingPos.z);
        if (bounces >= 2 || v.y < 1.1 || postLandDist >= 22) {
          state = "rolling";
          if (!club.isPutter) break;
        }
      } else if (hasLanded && Math.hypot(p.x - landingPos.x, p.z - landingPos.z) >= 22) {
        break;
      }
    } else {
      const samp = sampleTerrain(hole, p.x, p.z);
      if (samp.surface === "water" || (club.isPutter && Math.hypot(p.x - startPos.x, p.z - startPos.z) > maxPuttDistM)) {
        break;
      }
      const n = sampleNormal(hole, p.x, p.z);
      const mu = samp.surface === "green" ? 0.115 : samp.surface === "bunker" ? 1.8 : 0.34;
      v.x += n.x * GRAVITY * 0.72 * dt;
      v.z += n.z * GRAVITY * 0.72 * dt;
      const spd = Math.hypot(v.x, v.z);
      if (spd < 0.18) break;
      const nextSpd = Math.max(0, spd - mu * GRAVITY * dt);
      v.x *= nextSpd / spd;
      v.z *= nextSpd / spd;
      const prevRollG = p.clone();
      p.x += v.x * dt;
      p.z += v.z * dt;
      if (checkTreeCollision(hole, p, v, false, false, prevRollG)) {
        points.push(p.clone());
        break;
      }
      const nextS = sampleTerrain(hole, p.x, p.z);
      if (nextS.surface === "water") break;
      p.y = nextS.y + 0.06;
      if (s % 2 === 0) points.push(p.clone());
      landingPos.copy(p);

      // Stop putting guide cleanly right inside the cup and signal gold "lined-up!" highlight!
      if (club.isPutter) {
        const pinDist = Math.hypot(p.x - hole.pin.x, p.z - hole.pin.z);
        if (pinDist <= 0.21 && nextSpd <= 3.2) {
          points.push(new THREE.Vector3(hole.pin.x, sampleTerrain(hole, hole.pin.x, hole.pin.z).y + 0.05, hole.pin.z));
          willHole = true;
          break;
        }
      }
    }
  }
  if (!hasLanded && points.length > 1) {
    const endP = points[points.length - 1];
    landingPos.set(endP.x, sampleTerrain(hole, endP.x, endP.z).y, endP.z);
  }
  return { points, landingPos, willHole };
}

/**
 * Full 120Hz Sub-Stepped Golf Clash Shot Physics Engine.
 */
export class GolfPhysicsEngine {
  constructor(audio) {
    this.audio = audio;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.startPos = new THREE.Vector3();
    this.lastSafePos = new THREE.Vector3();
    this.state = "idle";
    this.backspin = 0;
    this.sidespin = 0;
    this.aimYawRad = 0;
    this.bounces = 0;
    this.carryM = 0;
    this.hasLanded = false;
    this.trailPoints = [];
    this.trailAccum = 0;
    this.restTimer = 0;
    this.treeCanopyCooldown = 0;
    this.treeWoodCooldown = 0;
  }

  placeBall(hole, x, z) {
    const t = sampleTerrain(hole, x, z);
    this.pos.set(x, t.y + BALL_RADIUS, z);
    this.startPos.copy(this.pos);
    this.lastSafePos.copy(this.pos);
    this.vel.set(0, 0, 0);
    this.state = "idle";
    this.bounces = 0;
    this.carryM = 0;
    this.hasLanded = false;
    this.trailPoints = [this.pos.clone()];
    this.restTimer = 0;
    this.treeCanopyCooldown = 0;
    this.treeWoodCooldown = 0;
  }

  launch(hole, club, aimYawRad, powerRatio, curlRatio, needleErr, lieSurface, isPerfect, spinAdjust = 0, puttBaseSpeed = null) {
    this.startPos.copy(this.pos);
    this.lastSafePos.copy(this.pos);
    this.aimYawRad = aimYawRad;
    this.bounces = 0;
    this.carryM = 0;
    this.hasLanded = false;
    this.restTimer = 0;
    this.treeCanopyCooldown = 0;
    this.treeWoodCooldown = 0;
    this.trailPoints = [this.pos.clone()];
    this.trailAccum = 0;

    const params = computeLaunchParams(club, aimYawRad, powerRatio, curlRatio, needleErr, lieSurface, spinAdjust, puttBaseSpeed);
    this.vel.copy(params.vel);
    this.backspin = params.backspin;
    this.sidespin = params.sidespin;
    this.state = params.rollingStart ? "rolling" : "flying";
    this.hasLanded = params.rollingStart;

    this.audio?.playStrike(club, isPerfect);
  }

  step(hole, frameDt, windVecMps, onBurst) {
    if (this.state === "idle" || this.state === "holed" || this.state === "water") return null;

    const subDt = 1 / 120;
    let remaining = Math.min(frameDt, 0.05);
    const perpX = Math.cos(this.aimYawRad);
    const perpZ = Math.sin(this.aimYawRad);

    while (remaining > 0.0001) {
      const dt = Math.min(subDt, remaining);
      remaining -= dt;
      if (this.treeCanopyCooldown > 0) this.treeCanopyCooldown -= dt;
      if (this.treeWoodCooldown > 0) this.treeWoodCooldown -= dt;

      if (this.state === "flying") {
        const relVx = this.vel.x - windVecMps.x * 0.72;
        const relVy = this.vel.y;
        const relVz = this.vel.z - windVecMps.z * 0.72;
        const spd = Math.hypot(relVx, relVy, relVz);

        const drag = 0.0046 * spd;
        const ax = -drag * relVx + perpX * this.sidespin * 2.1;
        const ay = -GRAVITY - drag * relVy + this.backspin * Math.min(2.2, spd * 0.042);
        const az = -drag * relVz + perpZ * this.sidespin * 2.1;

        this.vel.x += ax * dt;
        this.vel.y += ay * dt;
        this.vel.z += az * dt;

        const prevStepPos = { x: this.pos.x, y: this.pos.y, z: this.pos.z };
        this.pos.x += this.vel.x * dt;
        this.pos.y += this.vel.y * dt;
        this.pos.z += this.vel.z * dt;

        // Real 3D Tree Trunk + Leaf Canopy Collision (NEVER pass through trees!)
        const treeHit = checkTreeCollision(hole, this.pos, this.vel, true, this.treeCanopyCooldown <= 0, prevStepPos);
        if (treeHit) {
          this.trailPoints.push(this.pos.clone());
          this.backspin *= 0.15;
          this.sidespin *= 0.15;
          if (treeHit === "leaves") {
            this.treeCanopyCooldown = 0.22;
            this.audio?.playBounce("leaves", spd);
            onBurst?.("leaves", this.pos.clone());
          } else if (treeHit === "wood" && this.treeWoodCooldown <= 0) {
            this.treeWoodCooldown = 0.08;
            this.audio?.playBounce("wood", spd);
            onBurst?.("wood", this.pos.clone());
          }
        }

        this.trailAccum += dt;
        if (this.trailAccum >= 0.022) {
          this.trailPoints.push(this.pos.clone());
          this.trailAccum = 0;
        }

        const samp = sampleTerrain(hole, this.pos.x, this.pos.z);
        if (this.pos.y <= samp.y + BALL_RADIUS) {
          if (!this.hasLanded) {
            this.hasLanded = true;
            this.carryM = Math.hypot(this.pos.x - this.startPos.x, this.pos.z - this.startPos.z);
            this.trailPoints.push(new THREE.Vector3(this.pos.x, samp.y + BALL_RADIUS, this.pos.z));
          }

          if (samp.surface === "water") {
            this.pos.y = samp.waterY ?? hole.waterLevel;
            this.vel.set(0, 0, 0);
            this.state = "water";
            this.audio?.playBounce("water", 15);
            onBurst?.("water", this.pos.clone());
            return "water";
          }

          this.pos.y = samp.y + BALL_RADIUS;
          const n = sampleNormal(hole, this.pos.x, this.pos.z);
          this.audio?.playBounce(samp.surface, this.vel.length());
          if (samp.surface === "bunker") onBurst?.("bunker", this.pos.clone());

          let rest = 0.40;
          let hDamp = 0.72;
          if (samp.surface === "green") {
            rest = 0.30;
            hDamp = Math.max(0.30, 0.65 - this.backspin * 0.32);
          } else if (samp.surface === "bunker") {
            rest = 0.08;
            hDamp = 0.22;
          } else if (samp.surface === "rough") {
            rest = 0.24;
            hDamp = 0.44;
          } else if (samp.surface === "semilow") {
            rest = 0.32;
            hDamp = 0.58;
          }

          const vn = this.vel.dot(n);
          if (vn < 0) {
            this.vel.addScaledVector(n, -(1 + rest) * vn);
            this.vel.x *= hDamp;
            this.vel.z *= hDamp;
            this.backspin *= 0.30;
            this.sidespin *= 0.20;
            this.bounces++;
          }

          if (this.vel.y < 1.1 || this.bounces >= 3 || samp.surface === "bunker") {
            this.vel.y = 0;
            this.state = "rolling";
          }
        }
      } else if (this.state === "rolling") {
        const samp = sampleTerrain(hole, this.pos.x, this.pos.z);
        if (samp.surface === "water") {
          this.pos.y = samp.waterY ?? hole.waterLevel;
          this.vel.set(0, 0, 0);
          this.state = "water";
          this.audio?.playBounce("water", 10);
          onBurst?.("water", this.pos.clone());
          return "water";
        }

        const n = sampleNormal(hole, this.pos.x, this.pos.z);
        this.vel.x += n.x * GRAVITY * 0.72 * dt;
        this.vel.z += n.z * GRAVITY * 0.72 * dt;

        let mu = 0.24;
        if (samp.surface === "green") mu = 0.115;
        else if (samp.surface === "fringe") mu = 0.20;
        else if (samp.surface === "semilow") mu = 0.38;
        else if (samp.surface === "rough") mu = 0.64;
        else if (samp.surface === "bunker") mu = 1.9;

        const spd = Math.hypot(this.vel.x, this.vel.z);
        if (spd > 0.001) {
          const nextSpd = Math.max(0, spd - mu * GRAVITY * dt);
          this.vel.x *= nextSpd / spd;
          this.vel.z *= nextSpd / spd;
        }

        const prevRollPos = { x: this.pos.x, y: this.pos.y, z: this.pos.z };
        this.pos.x += this.vel.x * dt;
        this.pos.z += this.vel.z * dt;
        // Rolling shots also rebound solidly off tree trunks!
        const rollTreeHit = checkTreeCollision(hole, this.pos, this.vel, false, false, prevRollPos);
        if (rollTreeHit === "wood" && this.treeWoodCooldown <= 0) {
          this.treeWoodCooldown = 0.10;
          this.audio?.playBounce("wood", Math.hypot(this.vel.x, this.vel.z));
          onBurst?.("wood", this.pos.clone());
        }
        const nextS = sampleTerrain(hole, this.pos.x, this.pos.z);
        this.pos.y = nextS.y + BALL_RADIUS;

        // Championship cup capture (matches 0.165m recessed cup + 0.068m ball lip-in!)
        const pinDist = Math.hypot(this.pos.x - hole.pin.x, this.pos.z - hole.pin.z);
        if (pinDist <= 0.205 && spd <= 3.3) {
          this.pos.set(hole.pin.x, nextS.y - BALL_RADIUS * 0.75, hole.pin.z);
          this.vel.set(0, 0, 0);
          this.state = "holed";
          return "holed";
        }

        // OOB bounds check
        if (Math.abs(this.pos.x - hole.greenCenter.x * 0.45) > 220 || Math.abs(this.pos.z) > hole.lenM * 0.65 + 90) {
          this.vel.set(0, 0, 0);
          this.state = "water";
          return "water";
        }

        if (spd < 0.09) {
          this.restTimer += dt;
          if (this.restTimer >= 0.24) {
            this.vel.set(0, 0, 0);
            this.state = "idle";
            return "settled";
          }
        } else {
          this.restTimer = 0;
        }
      }
    }

    return null;
  }

  getDistanceToPinM(hole) {
    return Math.hypot(this.pos.x - hole.pin.x, this.pos.z - hole.pin.z);
  }

  getCarryYds() {
    return Math.round(this.carryM * YARDS_PER_M);
  }
}
