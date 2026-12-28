// ============================================================================
// GOLF CLASH PULL-BACK THUMB SLING & BEVELED FAN METER (60FPS CANVAS2D)
// Authentic Mobile Golf Game Feel:
//   - Floating transparently directly over 3D grass (zero dark box behind it)
//   - Large pulsing cyan-gold target ring + 3D dimpled golf ball handle
//   - Wide beveled Golf Clash accuracy fan (Red -> Orange -> Yellow -> Bullseye)
//   - Live bending curl arrows when dragging left/right (Fade / Draw)
//   - Overpower red energy pulse + spark shake past 100%
// ============================================================================

export class GolfClashSling {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.cb = callbacks;

    this.enabled = false;
    this.isPutter = false;
    this.needleSpeed = 1.1;

    this.W = 340;
    this.H = 268;
    this.cx = this.W * 0.5;
    this.restY = 112;
    this.fullPowerY = 196;
    this.maxPullY = 230;
    this.maxCurlX = 96;

    this.dragging = false;
    this.pointerId = null;
    this.ballX = this.cx;
    this.ballY = this.restY;
    this.powerRatio = 0;
    this.curlRatio = 0;
    this.needlePos = 0;
    this.needleDir = 1;
    this.clock = 0;
    this.burstFlash = 0; // 0..1 celebratory flash ring on release

    // Preload our hand-painted 2.5D Anime dimpled golf ball sprite for the thumb handle!
    this.ballImg = new Image();
    this.ballImgReady = false;
    this.ballImg.onload = () => { this.ballImgReady = true; };
    this.ballImg.src = "/assets/icons/spin_ball.webp";

    this.resize();
    this.bindEvents();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.W * dpr);
    this.canvas.height = Math.round(this.H * dpr);
    this.canvas.style.width = `${this.W}px`;
    this.canvas.style.height = `${this.H}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  setConfig({ enabled, isPutter, needleSpeed }) {
    this.enabled = !!enabled;
    this.isPutter = !!isPutter;
    this.needleSpeed = needleSpeed || 1.1;
    if (!this.enabled) this.reset();
    this.canvas.classList.toggle("is-hidden", !this.enabled);
  }

  reset() {
    this.dragging = false;
    this.pointerId = null;
    this.ballX = this.cx;
    this.ballY = this.restY;
    this.powerRatio = 0;
    this.curlRatio = 0;
    this.needlePos = 0;
    this.needleDir = 1;
  }

  getLocalPt(e) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * this.W,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * this.H,
    };
  }

  bindEvents() {
    this.canvas.addEventListener("pointerdown", (e) => {
      if (!this.enabled) return;
      const pt = this.getLocalPt(e);
      const dist = Math.hypot(pt.x - this.cx, pt.y - this.restY);
      if (dist <= 68 || (pt.y >= this.restY - 26 && Math.abs(pt.x - this.cx) <= 78)) {
        e.preventDefault();
        e.stopPropagation();
        this.dragging = true;
        this.pointerId = e.pointerId;
        this.needlePos = -0.32;
        this.needleDir = 1;
        this.canvas.setPointerCapture?.(e.pointerId);
        this.updateDragPoint(pt);
      }
    });

    this.canvas.addEventListener("pointermove", (e) => {
      if (!this.dragging || e.pointerId !== this.pointerId) return;
      e.preventDefault();
      e.stopPropagation();
      this.updateDragPoint(this.getLocalPt(e));
    });

    const onRelease = (e) => {
      if (!this.dragging || e.pointerId !== this.pointerId) return;
      e.preventDefault();
      e.stopPropagation();
      this.dragging = false;
      this.pointerId = null;

      if (this.powerRatio < 0.16) {
        this.reset();
        this.cb.onCancel?.();
        return;
      }

      const absErr = Math.abs(this.needlePos);
      let isPerfect = false;
      let tag = "good";
      let effectiveErr = this.needlePos;

      if (absErr <= 0.125) {
        isPerfect = true;
        tag = "perfect";
        effectiveErr = 0;
        this.burstFlash = 1.0;
      } else if (absErr <= 0.38) {
        tag = this.needlePos < 0 ? "greatLeft" : "greatRight";
      }

      const aimOffsetRad = this.isPutter
        ? -this.curlRatio * 0.62
        : -this.curlRatio * 0.16;

      const payload = {
        power: this.powerRatio,
        curl: this.isPutter ? 0 : this.curlRatio,
        aimOffsetRad,
        needleErr: effectiveErr,
        tag,
        isPerfect,
      };
      this.reset();
      this.cb.onRelease?.(payload);
    };

    this.canvas.addEventListener("pointerup", onRelease);
    this.canvas.addEventListener("pointercancel", () => {
      if (!this.dragging) return;
      this.reset();
      this.cb.onCancel?.();
    });
  }

  updateDragPoint(pt) {
    const rawDy = pt.y - this.restY;
    const clampedY = Math.max(this.restY - 8, Math.min(this.maxPullY, pt.y));
    const pullPx = Math.max(0, clampedY - this.restY);
    const fullSpan = this.fullPowerY - this.restY;

    if (pullPx <= fullSpan) {
      this.powerRatio = pullPx / fullSpan;
    } else {
      const extra = (pullPx - fullSpan) / (this.maxPullY - this.fullPowerY);
      this.powerRatio = 1.0 + extra * 0.12;
    }

    // Allow smooth horizontal left/right slingshot steering on BOTH putts (aim direction!) and full shots (aim + Draw/Fade curl!)
    const clampedDx = Math.max(-this.maxCurlX, Math.min(this.maxCurlX, pt.x - this.cx));
    this.ballX = this.cx + clampedDx;
    this.curlRatio = clampedDx / this.maxCurlX;
    this.ballY = clampedY;

    // Slingshot intuition: pulling ball RIGHT aims LEFT (-), pulling ball LEFT aims RIGHT (+)
    const aimOffsetRad = this.isPutter
      ? -this.curlRatio * 0.62   // +/- ~35.5 deg directional aiming while pulling back on putts!
      : -this.curlRatio * 0.16;  // +/- ~9 deg subtle launch steer + full Draw/Fade curl on iron/wood shots!

    this.cb.onPullChange?.({
      active: rawDy > 10,
      power: this.powerRatio,
      curl: this.isPutter ? 0 : this.curlRatio,
      aimOffsetRad,
      overpower: this.powerRatio > 1.02,
    });
  }

  render(dt) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.W, this.H);
    if (!this.enabled) return;

    this.clock += dt;
    if (this.burstFlash > 0) this.burstFlash = Math.max(0, this.burstFlash - dt * 3.5);

    if (this.dragging && this.powerRatio >= 0.16) {
      const overMult = this.powerRatio > 1.02 ? 1.52 : 1.0;
      const spd = 2.0 * this.needleSpeed * overMult;
      this.needlePos += this.needleDir * spd * dt;
      if (this.needlePos >= 1.0) { this.needlePos = 1.0; this.needleDir = -1; }
      if (this.needlePos <= -1.0) { this.needlePos = -1.0; this.needleDir = 1; }
    }

    const isOver = this.dragging && this.powerRatio > 1.02;
    const isNearFull = this.dragging && this.powerRatio >= 0.90 && this.powerRatio <= 1.04;
    const shakeX = isOver ? (Math.random() - 0.5) * 5.0 : 0;
    const shakeY = isOver ? (Math.random() - 0.5) * 3.5 : 0;

    // ------------------------------------------------------------------------
    // 1. PURE VISUAL 2.5D ACCURACY FAN (ZERO % / OVERPOWER TEXT — PURE GAME FEEL!)
    // ------------------------------------------------------------------------
    if (this.dragging && this.powerRatio >= 0.16) {
      const fx = this.cx;
      const fy = 178;
      const rOuter = 132;
      const rInner = 86;
      const span = 0.78;
      const mid = -Math.PI * 0.5;
      const a0 = mid - span;
      const a1 = mid + span;

      const buildFanPath = () => {
        ctx.beginPath();
        ctx.arc(fx, fy, rOuter, a0, a1);
        ctx.arc(fx, fy, rInner, a1, a0, true);
        ctx.closePath();
      };

      ctx.save();
      // Fiery glow halo behind fan during overpower (pure visual tension, zero text!)
      if (isOver) {
        ctx.shadowColor = "rgba(255, 76, 54, 0.85)";
        ctx.shadowBlur = 16;
      }
      buildFanPath();

      // Sleek Spatial Telemetry Accuracy Arc (Dark Glass Track + Volt Sweet Spot + Coral Outer Edge!)
      const g = ctx.createLinearGradient(fx - 106, fy - rOuter, fx + 106, fy - rOuter);
      g.addColorStop(0.00, "rgba(232, 69, 82, 0.90)");
      g.addColorStop(0.24, "rgba(242, 182, 61, 0.85)");
      g.addColorStop(0.43, "rgba(210, 250, 40, 0.92)");
      g.addColorStop(0.50, "#d2fa28");
      g.addColorStop(0.57, "rgba(210, 250, 40, 0.92)");
      g.addColorStop(0.76, "rgba(242, 182, 61, 0.85)");
      g.addColorStop(1.00, "rgba(232, 69, 82, 0.90)");
      ctx.fillStyle = "rgba(10, 20, 13, 0.72)";
      ctx.fill();
      ctx.shadowBlur = 0;

      // Inner luminous telemetry band inside frosted track
      ctx.save();
      buildFanPath();
      ctx.clip();
      ctx.beginPath();
      ctx.arc(fx, fy, rOuter - 5, a0, a1);
      ctx.arc(fx, fy, rInner + 5, a1, a0, true);
      ctx.closePath();
      ctx.fillStyle = g;
      ctx.fill();
      ctx.restore();

      // Subtle frosted hairline border (zero cartoon thick navy outline!)
      buildFanPath();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = "rgba(226, 244, 228, 0.34)";
      ctx.stroke();

      // Precision Volt Target Reticle right inside the fan crown
      const bullY = fy - (rOuter + rInner) * 0.5;
      ctx.beginPath();
      ctx.arc(fx, bullY, 13.5, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(11, 21, 14, 0.86)";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#d2fa28";
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(fx, bullY, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = "#d2fa28";
      ctx.fill();

      // Crisp Tapered White/Volt Telemetry Pointer Needle
      const nAng = mid + this.needlePos * span;
      const tipX = fx + Math.cos(nAng) * (rOuter + 8);
      const tipY = fy + Math.sin(nAng) * (rOuter + 8);
      const baseX = fx + Math.cos(nAng) * (rInner - 12);
      const baseY = fy + Math.sin(nAng) * (rInner - 12);
      const perpX = -Math.sin(nAng);
      const perpY = Math.cos(nAng);

      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(baseX + perpX * 5.2, baseY + perpY * 5.2);
      ctx.lineTo(baseX - perpX * 5.2, baseY - perpY * 5.2);
      ctx.closePath();
      ctx.fillStyle = Math.abs(this.needlePos) <= 0.125 ? "#d2fa28" : "#f4f8f4";
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "rgba(11, 21, 14, 0.85)";
      ctx.stroke();
      ctx.restore();
    }

    // ------------------------------------------------------------------------
    // 2. SPATIAL DARK-GLASS + VOLT TARGET SOCKET (ZERO % TEXT!)
    // ------------------------------------------------------------------------
    const pulse = 1.0 + Math.sin(this.clock * 4.2) * 0.045;
    const ringR = 33 * (this.dragging ? 1.0 : pulse);
    ctx.save();

    // Animated Overpower coral pulse wave rings when pulled past 100%
    if (isOver) {
      const waveT = (this.clock * 2.8) % 1.0;
      ctx.beginPath();
      ctx.arc(this.cx, this.fullPowerY, ringR + 8 + waveT * 22, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(232, 69, 82, ${(1 - waveT) * 0.78})`;
      ctx.lineWidth = 4 * (1 - waveT * 0.6);
      ctx.stroke();
    }

    // Outer translucent Volt / coral halo ring
    ctx.beginPath();
    ctx.arc(this.cx, this.fullPowerY, ringR + 7, 0, Math.PI * 2);
    ctx.strokeStyle = isOver
      ? "rgba(232, 69, 82, 0.76)"
      : isNearFull
        ? "rgba(210, 250, 40, 0.72)"
        : "rgba(210, 250, 40, 0.24)";
    ctx.lineWidth = isNearFull || isOver ? 6 : 3.5;
    ctx.stroke();

    // Main circular dark-glass power socket
    ctx.beginPath();
    ctx.arc(this.cx, this.fullPowerY, ringR, 0, Math.PI * 2);
    ctx.fillStyle = isOver
      ? "rgba(232, 69, 82, 0.28)"
      : isNearFull
        ? "rgba(210, 250, 40, 0.22)"
        : "rgba(11, 21, 14, 0.56)";
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = isOver ? "#e84552" : isNearFull ? "#d2fa28" : "rgba(210, 250, 40, 0.75)";
    ctx.stroke();

    // Crisp target cross inside socket
    ctx.strokeStyle = isNearFull ? "#d2fa28" : "rgba(244, 248, 244, 0.72)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(this.cx - 8, this.fullPowerY);
    ctx.lineTo(this.cx + 8, this.fullPowerY);
    ctx.moveTo(this.cx, this.fullPowerY - 8);
    ctx.lineTo(this.cx, this.fullPowerY + 8);
    ctx.stroke();

    // Clean Wordless Bouncing Downward Pull-Prompt Chevrons (when idle)
    if (!this.dragging) {
      const bob = Math.sin(this.clock * 4.0) * 4.0;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (let k = 0; k < 2; k++) {
        const cy = this.restY + 34 + k * 10 + bob;
        ctx.globalAlpha = k === 0 ? 0.92 : 0.50;
        ctx.strokeStyle = "rgba(11, 21, 14, 0.72)";
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.moveTo(this.cx - 8, cy - 3.5);
        ctx.lineTo(this.cx, cy + 3.5);
        ctx.lineTo(this.cx + 8, cy - 3.5);
        ctx.stroke();
        ctx.strokeStyle = "#d2fa28";
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // ------------------------------------------------------------------------
    // 3. TELEMETRY BENDING CURVED CURL ARROWS (VOLT / CORAL)
    // ------------------------------------------------------------------------
    if (this.dragging && this.powerRatio > 0.1) {
      // Elastic tension tether
      ctx.beginPath();
      ctx.moveTo(this.cx, this.restY);
      ctx.lineTo(this.ballX + shakeX, this.ballY + shakeY);
      ctx.lineWidth = 2.2;
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = isOver ? "#e84552" : "#d2fa28";
      ctx.stroke();
      ctx.setLineDash([]);

      // Draw curved directional arrow sweeping cleanly beside the pulled ball
      if (Math.abs(this.curlRatio) > 0.10) {
        const mag = Math.min(1.0, Math.abs(this.curlRatio));
        const dir = this.curlRatio > 0 ? 1 : -1;
        const bx0 = this.ballX + shakeX;
        const by0 = this.ballY + shakeY;
        const rArc = 38 + mag * 8;
        const startA = dir > 0 ? Math.PI * 0.20 : Math.PI * 0.80;
        const sweep = (0.45 + mag * 0.55) * Math.PI * (dir > 0 ? -1 : 1);
        const endA = startA + sweep;

        ctx.save();
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(bx0, by0, rArc, startA, endA, dir > 0);
        ctx.strokeStyle = "rgba(11, 21, 14, 0.76)";
        ctx.lineWidth = 6.5;
        ctx.stroke();
        ctx.strokeStyle = "#d2fa28";
        ctx.lineWidth = 3.2;
        ctx.stroke();

        const ax = bx0 + Math.cos(endA) * rArc;
        const ay = by0 + Math.sin(endA) * rArc;
        const tanA = endA + (dir > 0 ? -Math.PI * 0.5 : Math.PI * 0.5);
        ctx.beginPath();
        ctx.moveTo(ax + Math.cos(tanA) * 7, ay + Math.sin(tanA) * 7);
        ctx.lineTo(ax + Math.cos(tanA + 2.4) * 8, ay + Math.sin(tanA + 2.4) * 8);
        ctx.lineTo(ax + Math.cos(tanA - 2.4) * 8, ay + Math.sin(tanA - 2.4) * 8);
        ctx.closePath();
        ctx.fillStyle = "#d2fa28";
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "rgba(11, 21, 14, 0.85)";
        ctx.stroke();
        ctx.restore();
      }
    }

    // ------------------------------------------------------------------------
    // 4. DIMPLED GOLF BALL HANDLE WITH VOLT FOCUS RING
    // ------------------------------------------------------------------------
    const bx = this.ballX + shakeX;
    const by = this.ballY + shakeY;
    const bRad = this.dragging ? 28 : 26;

    if (this.dragging) {
      ctx.beginPath();
      ctx.arc(bx, by, bRad + 4.5, 0, Math.PI * 2);
      ctx.strokeStyle = isOver ? "rgba(232, 69, 82, 0.9)" : "rgba(210, 250, 40, 0.9)";
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }

    if (this.ballImgReady) {
      const sz = bRad * 2.42;
      ctx.drawImage(this.ballImg, bx - sz * 0.5, by - sz * 0.5, sz, sz);
    } else {
      ctx.beginPath();
      ctx.arc(bx, by + 4, bRad, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(0, 0, 0, 0.34)";
      ctx.fill();
      const bg = ctx.createRadialGradient(bx - 8, by - 9, 3, bx, by, bRad);
      bg.addColorStop(0.0, "#ffffff");
      bg.addColorStop(0.62, "#f4f8ff");
      bg.addColorStop(1.0, "#a8bede");
      ctx.beginPath();
      ctx.arc(bx, by, bRad, 0, Math.PI * 2);
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = "#16243e";
      ctx.stroke();
    }
    ctx.restore();
  }
}
