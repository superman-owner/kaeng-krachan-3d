// ============================================================================
// GOLF CLASH PULL-BACK THUMB SLING & PENDULUM NEEDLE WIDGET (60FPS CANVAS2D)
// One-Thumb Portrait Control:
//   1. Press & Pull the 3D-shaded Golf Ball DOWN toward the glowing center ring = POWER
//   2. Drag LEFT / RIGHT while pulling = REAL DRAW / FADE CURL (live bending arrow!)
//   3. Pull past center ring = OVERPOWER (+10% distance with faster shaking needle)
//   4. Release right when the swinging white needle hits GOLD CENTER = PERFECT SHOT!
//   5. Slide back UP above start zone = Cancel shot safely without penalty!
// ============================================================================

export class GolfClashSling {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.cb = callbacks; // { onPullChange({active, power, curl, overpower}), onRelease({power, curl, needleErr, tag, isPerfect}), onCancel() }

    this.enabled = false;
    this.isPutter = false;
    this.needleSpeed = 1.1;

    // Geometry in logical CSS pixels (300 x 250 canvas floating bottom-center!)
    this.W = 300;
    this.H = 250;
    this.cx = this.W * 0.5;
    this.restY = 104;     // Initial ball resting Y (top of pull zone)
    this.fullPowerY = 186; // Center of glowing cyan-gold 100% power ring (82px pull)
    this.maxPullY = 216;   // Overpower bottom limit (+30px past 100%)
    this.maxCurlX = 88;    // Max horizontal curl drag left/right

    // Live interaction state
    this.dragging = false;
    this.pointerId = null;
    this.ballX = this.cx;
    this.ballY = this.restY;
    this.powerRatio = 0;   // 0..1.12
    this.curlRatio = 0;    // -1..+1 (negative = dragged left -> fade right; positive = dragged right -> draw left)
    this.needlePos = 0;    // -1..+1
    this.needleDir = 1;
    this.pulseClock = 0;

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
      // Generous ergonomic thumb grab area around the golf ball & target ring
      if (dist <= 62 || (pt.y >= this.restY - 26 && Math.abs(pt.x - this.cx) <= 72)) {
        e.preventDefault();
        e.stopPropagation();
        this.dragging = true;
        this.pointerId = e.pointerId;
        this.needlePos = -0.35;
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

      // If user slid ball back UP into cancel zone (< 16% pull), cancel cleanly!
      if (this.powerRatio < 0.16) {
        this.reset();
        this.cb.onCancel?.();
        return;
      }

      const absErr = Math.abs(this.needlePos);
      let isPerfect = false;
      let tag = "good";
      let effectiveErr = this.needlePos;

      if (absErr <= 0.115) {
        isPerfect = true;
        tag = "perfect";
        effectiveErr = 0; // Pure gold center bullseye!
      } else if (absErr <= 0.36) {
        tag = this.needlePos < 0 ? "greatLeft" : "greatRight";
      }

      const payload = {
        power: this.powerRatio,
        curl: this.isPutter ? 0 : this.curlRatio,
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

    // 0 -> 1.0 at center target circle; 1.0 -> 1.12 in Overpower zone below!
    if (pullPx <= fullSpan) {
      this.powerRatio = pullPx / fullSpan;
    } else {
      const extra = (pullPx - fullSpan) / (this.maxPullY - this.fullPowerY);
      this.powerRatio = 1.0 + extra * 0.12;
    }

    // Horizontal curl disabled when putting for surgical straight putts
    if (this.isPutter) {
      this.ballX = this.cx;
      this.curlRatio = 0;
    } else {
      const clampedDx = Math.max(-this.maxCurlX, Math.min(this.maxCurlX, pt.x - this.cx));
      this.ballX = this.cx + clampedDx;
      this.curlRatio = clampedDx / this.maxCurlX;
    }
    this.ballY = clampedY;

    this.cb.onPullChange?.({
      active: rawDy > 10,
      power: this.powerRatio,
      curl: this.curlRatio,
      overpower: this.powerRatio > 1.02,
    });
  }

  /**
   * Advances pendulum needle & draws the Golf Clash Pull-Back Sling canvas every frame.
   */
  render(dt) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.W, this.H);
    if (!this.enabled) return;

    this.pulseClock += dt;

    // Advance oscillating Golf Clash pendulum needle while thumb is pulled back
    if (this.dragging && this.powerRatio >= 0.16) {
      const overMult = this.powerRatio > 1.02 ? 1.55 : 1.0;
      const spd = 2.05 * this.needleSpeed * overMult;
      this.needlePos += this.needleDir * spd * dt;
      if (this.needlePos >= 1.0) { this.needlePos = 1.0; this.needleDir = -1; }
      if (this.needlePos <= -1.0) { this.needlePos = -1.0; this.needleDir = 1; }
    }

    const isOverpower = this.dragging && this.powerRatio > 1.02;
    const shakeX = isOverpower ? (Math.random() - 0.5) * 4.5 : 0;
    const shakeY = isOverpower ? (Math.random() - 0.5) * 3.0 : 0;

    // ------------------------------------------------------------------------
    // 1. CURVED PENDULUM TIMING ARC (Golf Clash signature arc above the ball!)
    // ------------------------------------------------------------------------
    if (this.dragging && this.powerRatio >= 0.16) {
      const arcCx = this.cx;
      const arcCy = 152;
      const arcR = 96;
      const span = 0.72; // radians half-sweep (~41 deg each side)
      const startA = -Math.PI * 0.5 - span;
      const endA = -Math.PI * 0.5 + span;

      // Dark subtle backing arc for razor contrast against bright grass
      ctx.save();
      ctx.beginPath();
      ctx.arc(arcCx, arcCy, arcR, startA - 0.03, endA + 0.03);
      ctx.lineWidth = 22;
      ctx.lineCap = "round";
      ctx.strokeStyle = "rgba(13, 25, 20, 0.78)";
      ctx.stroke();

      // Color zones matching Golf Clash precision accuracy bands: Red -> Amber -> Gold Center
      const drawBand = (a0, a1, color, lw = 15) => {
        ctx.beginPath();
        ctx.arc(arcCx, arcCy, arcR, a0, a1);
        ctx.lineWidth = lw;
        ctx.lineCap = "butt";
        ctx.strokeStyle = color;
        ctx.stroke();
      };
      const mid = -Math.PI * 0.5;
      drawBand(startA, endA, "#d94e3b", 15);
      drawBand(mid - span * 0.62, mid + span * 0.62, "#e59a38", 15);
      drawBand(mid - span * 0.36, mid + span * 0.36, "#eed15d", 15);
      // Center Gold Bullseye Sweet-Spot
      drawBand(mid - span * 0.115, mid + span * 0.115, "#f8e48c", 17);

      // Center Bullseye Dot on top of arc
      const bx = arcCx;
      const by = arcCy - arcR;
      ctx.beginPath();
      ctx.arc(bx, by, 7.5, 0, Math.PI * 2);
      ctx.fillStyle = "#c6a463";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#f3efe6";
      ctx.stroke();

      // Oscillating White Pointer Needle
      const nAng = mid + this.needlePos * span;
      const nx0 = arcCx + Math.cos(nAng) * (arcR - 22);
      const ny0 = arcCy + Math.sin(nAng) * (arcR - 22);
      const nx1 = arcCx + Math.cos(nAng) * (arcR + 15);
      const ny1 = arcCy + Math.sin(nAng) * (arcR + 15);
      ctx.beginPath();
      ctx.moveTo(nx0, ny0);
      ctx.lineTo(nx1, ny1);
      ctx.lineWidth = 4.5;
      ctx.lineCap = "round";
      ctx.strokeStyle = Math.abs(this.needlePos) <= 0.115 ? "#f8e48c" : "#ffffff";
      ctx.stroke();

      // Live Power % & Overpower readout right under the arc
      ctx.font = "600 12px 'IBM Plex Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = isOverpower ? "#f26d5b" : "#f3efe6";
      const pct = Math.round(this.powerRatio * 100);
      ctx.fillText(isOverpower ? `OVERPOWER ${pct}%` : `${pct}% POWER`, this.cx, 88);
      ctx.restore();
    }

    // ------------------------------------------------------------------------
    // 2. TARGET POWER RING (Glows Gold when locked at 100% power!)
    // ------------------------------------------------------------------------
    const ringR = 30;
    const isNearFull = this.dragging && this.powerRatio >= 0.92 && this.powerRatio <= 1.03;
    ctx.save();
    // Subtle translucent ring fill
    ctx.beginPath();
    ctx.arc(this.cx, this.fullPowerY, ringR, 0, Math.PI * 2);
    ctx.fillStyle = isOverpower
      ? "rgba(217, 78, 59, 0.24)"
      : isNearFull
        ? "rgba(198, 164, 99, 0.28)"
        : "rgba(13, 25, 20, 0.42)";
    ctx.fill();

    ctx.lineWidth = isNearFull || isOverpower ? 3 : 2;
    ctx.strokeStyle = isOverpower
      ? "#e05543"
      : isNearFull
        ? "#f4d786"
        : "rgba(243, 239, 230, 0.55)";
    ctx.stroke();

    // Inner reticle crosshairs inside target ring
    ctx.strokeStyle = "rgba(243, 239, 230, 0.35)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(this.cx - 8, this.fullPowerY);
    ctx.lineTo(this.cx + 8, this.fullPowerY);
    ctx.moveTo(this.cx, this.fullPowerY - 8);
    ctx.lineTo(this.cx, this.fullPowerY + 8);
    ctx.stroke();

    // Gentle downward guide chevrons when resting so user IMMEDIATELY knows to pull DOWN!
    if (!this.dragging) {
      const bob = Math.sin(this.pulseClock * 3.8) * 3.5;
      ctx.strokeStyle = "rgba(243, 239, 230, 0.72)";
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (let k = 0; k < 2; k++) {
        const cy = this.restY + 34 + k * 11 + bob;
        ctx.beginPath();
        ctx.moveTo(this.cx - 8, cy - 4);
        ctx.lineTo(this.cx, cy + 3);
        ctx.lineTo(this.cx + 8, cy - 4);
        ctx.stroke();
      }
      ctx.font = "600 11px 'Anuphan', 'Inter', sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#f3efe6";
      ctx.fillText(this.isPutter ? "ลากลงเพื่อพัตต์" : "ลากลูกถอยหลัง", this.cx, this.fullPowerY + 46);
    }

    // ------------------------------------------------------------------------
    // 3. ELASTIC TENSION LINE & LIVE CURL INDICATOR ARROW
    // ------------------------------------------------------------------------
    if (this.dragging && this.powerRatio > 0.08) {
      ctx.beginPath();
      ctx.moveTo(this.cx, this.restY);
      ctx.lineTo(this.ballX + shakeX, this.ballY + shakeY);
      ctx.lineWidth = 2.5;
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = isOverpower ? "#e05543" : "#c6a463";
      ctx.stroke();
      ctx.setLineDash([]);

      // Show Draw / Fade Curl Label when user drags horizontally!
      if (!this.isPutter && Math.abs(this.curlRatio) > 0.14) {
        const curlPct = Math.round(Math.abs(this.curlRatio) * 100);
        const dirTxt = this.curlRatio < 0 ? `FADE ↷ ${curlPct}%` : `↶ DRAW ${curlPct}%`;
        ctx.font = "600 11px 'IBM Plex Mono', monospace";
        ctx.textAlign = "center";
        ctx.fillStyle = "#f4d786";
        ctx.fillText(dirTxt, this.ballX, this.ballY + 38);
      }
    }

    // ------------------------------------------------------------------------
    // 4. DRAGGABLE 3D-SHADED GOLF BALL HANDLE
    // ------------------------------------------------------------------------
    const bx = this.ballX + shakeX;
    const by = this.ballY + shakeY;
    const bRad = this.dragging ? 25 : 23;

    // Subtle elevation shadow under handle
    ctx.beginPath();
    ctx.arc(bx, by + 3, bRad, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.fill();

    // Matte-lit spherical golf ball shading
    const grad = ctx.createRadialGradient(bx - 7, by - 8, 3, bx, by, bRad);
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(0.65, "#ece9e1");
    grad.addColorStop(1, "#b8b4aa");
    ctx.beginPath();
    ctx.arc(bx, by, bRad, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = this.dragging ? "#c6a463" : "rgba(13, 25, 20, 0.45)";
    ctx.stroke();

    // Crisp subtle dimple dots + KK stamp on the golf ball
    ctx.fillStyle = "rgba(13, 25, 20, 0.14)";
    const dimples = [[-9, -6], [0, -10], [9, -6], [-11, 3], [11, 3], [-6, 10], [6, 10]];
    for (const [dx, dy] of dimples) {
      ctx.beginPath();
      ctx.arc(bx + dx, by + dy, 2.0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.font = "600 9px 'IBM Plex Mono', monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#0d1914";
    ctx.fillText("KKCC", bx, by + 1);
    ctx.restore();
  }
}
