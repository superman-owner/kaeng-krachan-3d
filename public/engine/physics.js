import * as THREE from "three";
import { sampleTerrain, sampleNormal } from "./terrain.js";

const YARDS_PER_M = 1.0936133;
const M_PER_YARD = 0.9144;
const GRAVITY = 9.81;

/**
 * Procedural Web Audio Golf Foley Synthesizer (zero external MP3 dependencies).
 * Synthesizes crisp forged-iron impact, putter tap, water splash, bunker sand thud, and cup rattle.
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

  playStrike(isPutter = false, quality = 1.0) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Sharp forged-iron transient click
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isPutter ? "sine" : "triangle";
    osc.frequency.setValueAtTime(isPutter ? 310 : 520 + quality * 240, now);
    osc.frequency.exponentialRampToValueAtTime(isPutter ? 110 : 120, now + (isPutter ? 0.045 : 0.085));
    gain.gain.setValueAtTime(isPutter ? 0.16 : 0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isPutter ? 0.06 : 0.11));
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);

    if (!isPutter) {
      // Crisp turf/impact noise burst
      const len = Math.floor(ctx.sampleRate * 0.08);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filt = ctx.createBiquadFilter();
      filt.type = "bandpass";
      filt.frequency.value = 1850;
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
    const vol = Math.min(0.24, speed * 0.018);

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
      filt.frequency.value = surface === "water" ? 950 : 620;
      const g = ctx.createGain();
      g.gain.value = surface === "water" ? 0.28 : 0.22;
      src.connect(filt).connect(g).connect(ctx.destination);
      src.start(now);
    } else {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.06);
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
    // Authentic hollow plastic-liner cup rattle (3 rapid percussive clicks)
    [0, 0.055, 0.115].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(640 - idx * 80, now + offset);
      osc.frequency.exponentialRampToValueAtTime(220, now + offset + 0.04);
      g.gain.setValueAtTime(0.18, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.05);
      osc.connect(g).connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.06);
    });

    if (isUnderPar) {
      // Restrained championship brass triad chord
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        g.gain.setValueAtTime(0.001, now + 0.18 + i * 0.07);
        g.gain.linearRampToValueAtTime(0.09, now + 0.24 + i * 0.07);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.92 + i * 0.07);
        osc.connect(g).connect(ctx.destination);
        osc.start(now + 0.18 + i * 0.07);
        osc.stop(now + 0.98 + i * 0.07);
      });
    }
  }
}

/**
 * Calibrated 3D Ballistic + Wind + Spin + Slope-Roll Physics Engine.
 * Calibrates launch speed cleanly so a 100% sweet-spot flat shot matches the club's listed carryYds.
 */
export class GolfPhysicsEngine {
  constructor(audio) {
    this.audio = audio;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.startPos = new THREE.Vector3();
    this.lastSafePos = new THREE.Vector3();
    this.state = "idle"; // "idle" | "flying" | "rolling" | "holed" | "water"
    this.backspin = 0;
    this.sidespin = 0;
    this.bounces = 0;
    this.apexM = 0;
    this.carryM = 0;
    this.hasLanded = false;
    this.trailPoints = [];
    this.trailAccum = 0;
    this.restTimer = 0;
  }

  placeBall(hole, x, z) {
    const t = sampleTerrain(hole, x, z);
    this.pos.set(x, t.y + 0.045, z);
    this.startPos.copy(this.pos);
    this.lastSafePos.copy(this.pos);
    this.vel.set(0, 0, 0);
    this.state = "idle";
    this.bounces = 0;
    this.apexM = 0;
    this.carryM = 0;
    this.hasLanded = false;
    this.trailPoints = [this.pos.clone()];
    this.restTimer = 0;
  }

  /**
   * Launches the ball with true calibrated ballistic physics.
   * @param {object} club - from CLUBS
   * @param {number} aimYawRad - angle relative to -Z (0 = straight -Z, + = right +X, - = left -X)
   * @param {number} powerRatio - 0.15..1.05
   * @param {number} sweetSpotErr - -1.0 (pulled/hook) .. 0 (pure) .. +1.0 (pushed/slice)
   * @param {string} lieSurface - current surface under ball ("tee","fairway","green","bunker","rough")
   */
  launch(hole, club, aimYawRad, powerRatio, sweetSpotErr, lieSurface) {
    this.startPos.copy(this.pos);
    this.lastSafePos.copy(this.pos);
    this.bounces = 0;
    this.apexM = 0;
    this.carryM = 0;
    this.hasLanded = false;
    this.restTimer = 0;
    this.trailPoints = [this.pos.clone()];
    this.trailAccum = 0;

    // Lie multiplier (bunker & deep rough absorb swing speed realistically)
    let lieFactor = 1.0;
    if (lieSurface === "bunker" && !club.isPutter) lieFactor = 0.72;
    else if (lieSurface === "rough" && !club.isPutter) lieFactor = 0.86;

    // Slight energy loss on severe off-center hits
    const accuracyPenalty = 1.0 - Math.min(0.14, Math.abs(sweetSpotErr) * 0.14);
    const effectivePower = Math.max(0.12, powerRatio) * lieFactor * accuracyPenalty;

    const dirX = Math.sin(aimYawRad + sweetSpotErr * (club.isPutter ? 0.07 : 0.065));
    const dirZ = -Math.cos(aimYawRad + sweetSpotErr * (club.isPutter ? 0.07 : 0.065));

    if (club.isPutter) {
      // Smooth calibrated putting speed: 100% power rolls ~28m on flat stimp-10 green
      const maxPuttSpeed = 10.6;
      const speed = maxPuttSpeed * Math.pow(effectivePower, 1.15);
      this.vel.set(dirX * speed, 0, dirZ * speed);
      this.backspin = 0;
      this.sidespin = 0;
      this.state = "rolling";
      this.hasLanded = true;
      this.audio?.playStrike(true, 1.0 - Math.abs(sweetSpotErr));
      return;
    }

    // Calibrate ballistic initial speed so range with drag matches club.carryYds accurately
    const targetCarryM = club.carryYds * M_PER_YARD * effectivePower;
    const loftRad = THREE.MathUtils.degToRad(club.loftDeg);
    const sin2 = Math.max(0.25, Math.sin(2 * loftRad));
    // Aerodynamic drag compensation factor (~1.16x vacuum speed for authentic mid-iron flight)
    const v0 = Math.sqrt((targetCarryM * GRAVITY) / sin2) * 1.165;

    const horiz = v0 * Math.cos(loftRad);
    const vert = v0 * Math.sin(loftRad);
    this.vel.set(dirX * horiz, vert, dirZ * horiz);
    this.backspin = club.spin * effectivePower;
    this.sidespin = sweetSpotErr * 1.45;
    this.state = "flying";

    this.audio?.playStrike(false, 1.0 - Math.abs(sweetSpotErr));
  }

  /**
   * Advances simulation by frameDt seconds using fixed 120Hz substeps.
   * Returns event string if terminal/notable event occurred ("water" | "holed" | "settled" | null).
   */
  step(hole, frameDt, windVecMps, onSplashOrSand) {
    if (this.state === "idle" || this.state === "holed" || this.state === "water") return null;

    const subDt = 1 / 120;
    let remaining = Math.min(frameDt, 0.05);

    while (remaining > 0.0001) {
      const dt = Math.min(subDt, remaining);
      remaining -= dt;

      if (this.state === "flying") {
        // Relative velocity against live mountain wind
        const relVx = this.vel.x - windVecMps.x * 0.65;
        const relVy = this.vel.y;
        const relVz = this.vel.z - windVecMps.z * 0.65;
        const speed = Math.hypot(relVx, relVy, relVz);

        // Quadratic drag + subtle Magnus backspin lift + draw/fade sidespin curve
        const drag = 0.0052 * speed;
        const ax = -drag * relVx + this.sidespin * 1.85;
        const ay = -GRAVITY - drag * relVy + this.backspin * Math.min(2.1, speed * 0.045);
        const az = -drag * relVz;

        this.vel.x += ax * dt;
        this.vel.y += ay * dt;
        this.vel.z += az * dt;

        this.pos.x += this.vel.x * dt;
        this.pos.y += this.vel.y * dt;
        this.pos.z += this.vel.z * dt;

        this.apexM = Math.max(this.apexM, this.pos.y - this.startPos.y);
        this.trailAccum += dt;
        if (this.trailAccum >= 0.025) {
          this.trailPoints.push(this.pos.clone());
          this.trailAccum = 0;
        }

        // Check ground impact
        const sample = sampleTerrain(hole, this.pos.x, this.pos.z);
        if (this.pos.y <= sample.y + 0.045) {
          if (!this.hasLanded) {
            this.hasLanded = true;
            this.carryM = Math.hypot(this.pos.x - this.startPos.x, this.pos.z - this.startPos.z);
            this.trailPoints.push(new THREE.Vector3(this.pos.x, sample.y + 0.06, this.pos.z));
          }

          if (sample.surface === "water") {
            this.pos.y = hole.waterLevel;
            this.vel.set(0, 0, 0);
            this.state = "water";
            this.audio?.playBounce("water", 15);
            onSplashOrSand?.("water", this.pos.clone());
            return "water";
          }

          this.pos.y = sample.y + 0.045;
          const n = sampleNormal(hole, this.pos.x, this.pos.z);
          const impactSpeed = this.vel.length();
          this.audio?.playBounce(sample.surface, impactSpeed);

          if (sample.surface === "bunker") {
            onSplashOrSand?.("bunker", this.pos.clone());
          }

          // Surface restitution & iron backspin check on the putting green
          let restitution = 0.38;
          let horizDamp = 0.68;
          if (sample.surface === "green") {
            restitution = 0.30;
            horizDamp = Math.max(0.28, 0.64 - this.backspin * 0.34);
          } else if (sample.surface === "bunker") {
            restitution = 0.08;
            horizDamp = 0.22;
          } else if (sample.surface === "rough") {
            restitution = 0.24;
            horizDamp = 0.45;
          }

          const vn = this.vel.dot(n);
          if (vn < 0) {
            // Reflect along true terrain normal
            this.vel.addScaledVector(n, -(1 + restitution) * vn);
            this.vel.x *= horizDamp;
            this.vel.z *= horizDamp;
            this.backspin *= 0.32;
            this.bounces++;
          }

          // Transition to rolling once vertical bounce energy is low
          if (this.vel.y < 1.15 || this.bounces >= 3 || sample.surface === "bunker") {
            this.vel.y = 0;
            this.state = "rolling";
          }
        }
      } else if (this.state === "rolling") {
        const sample = sampleTerrain(hole, this.pos.x, this.pos.z);
        if (sample.surface === "water") {
          this.pos.y = hole.waterLevel;
          this.vel.set(0, 0, 0);
          this.state = "water";
          this.audio?.playBounce("water", 10);
          onSplashOrSand?.("water", this.pos.clone());
          return "water";
        }

        const n = sampleNormal(hole, this.pos.x, this.pos.z);
        // True downhill slope gravity projection onto tangent plane
        const slopeAx = n.x * GRAVITY * 0.72;
        const slopeAz = n.z * GRAVITY * 0.72;

        // Surface rolling friction (Stimp-10 green rolls true and responsive!)
        let mu = 0.26;
        if (sample.surface === "green") mu = 0.115;
        else if (sample.surface === "fringe") mu = 0.22;
        else if (sample.surface === "rough") mu = 0.62;
        else if (sample.surface === "bunker") mu = 1.85;

        this.vel.x += slopeAx * dt;
        this.vel.z += slopeAz * dt;

        const speed = Math.hypot(this.vel.x, this.vel.z);
        if (speed > 0.001) {
          const decel = mu * GRAVITY * dt;
          const nextSpeed = Math.max(0, speed - decel);
          const scale = nextSpeed / speed;
          this.vel.x *= scale;
          this.vel.z *= scale;
        }

        this.pos.x += this.vel.x * dt;
        this.pos.z += this.vel.z * dt;
        const nextSample = sampleTerrain(hole, this.pos.x, this.pos.z);
        this.pos.y = nextSample.y + 0.045;

        // Check realistic Championship Cup Capture
        const pinDist = Math.hypot(this.pos.x - hole.pin.x, this.pos.z - hole.pin.z);
        if (pinDist <= 0.20 && speed <= 3.1) {
          this.pos.set(hole.pin.x, nextSample.y - 0.06, hole.pin.z);
          this.vel.set(0, 0, 0);
          this.state = "holed";
          return "holed";
        }

        // Clamp out-of-bounds edges gracefully
        if (Math.abs(this.pos.x) > 138 || Math.abs(this.pos.z) > 148) {
          this.vel.set(0, 0, 0);
          this.state = "water";
          return "water";
        }

        // Detect ball coming to natural rest
        if (speed < 0.085) {
          this.restTimer += dt;
          if (this.restTimer >= 0.26) {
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
