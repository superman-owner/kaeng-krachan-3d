// ============================================================================
// GOLF CLASH PULL-BACK THUMB SLING & BEVELED FAN METER (60FPS CANVAS2D)
// Authentic Mobile Golf Game Feel:
//   - Floating transparently directly over 3D grass (zero dark box behind it)
//   - Large pulsing cyan-gold target ring + 3D dimpled golf ball handle
//   - Wide beveled Golf Clash accuracy fan (Red -> Orange -> Yellow -> Bullseye)
//   - Live bending curl arrows when dragging left/right (Fade / Draw)
//   - Overpower red energy pulse + spark shake past 100%
// ============================================================================

const APPLE_SANS = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "SF Pro TH", "Sukhumvit Set", "Thonburi", "Inter", "Anuphan", sans-serif';
const APPLE_NUM  = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Rounded", "SF Pro Text", "Inter", "Anuphan", sans-serif';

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
    // 1. GOLF CLASH WIDE BEVELED FAN ACCURACY METER (Matches App Store Frame 1!)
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

      ctx.save();
      // Fan silhouette path (thick curved wing shape!)
      ctx.beginPath();
      ctx.arc(fx, fy, rOuter, a0, a1);
      ctx.arc(fx, fy, rInner, a1, a0, true);
      ctx.closePath();

      // Vibrant 2.5D Anime Accuracy Fan Gradient
      const g = ctx.createLinearGradient(fx - 106, fy - rOuter, fx + 106, fy - rOuter);
      g.addColorStop(0.00, "#ef414e");
      g.addColorStop(0.22, "#ff8e2b");
      g.addColorStop(0.42, "#ffe14d");
      g.addColorStop(0.50, "#62eb72");
      g.addColorStop(0.58, "#ffe14d");
      g.addColorStop(0.78, "#ff8e2b");
      g.addColorStop(1.00, "#ef414e");
      ctx.fillStyle = g;
      ctx.fill();

      // Glossy Anime Upper Specular Sweep inside Fan Crown
      ctx.save();
      ctx.clip();
      ctx.beginPath();
      ctx.arc(fx, fy, rOuter - 2, a0, a1);
      ctx.arc(fx, fy, (rOuter + rInner) * 0.5 + 4, a1, a0, true);
      ctx.closePath();
      ctx.fillStyle = "rgba(255, 255, 255, 0.34)";
      ctx.fill();
      ctx.restore();

      // Crisp Deep Anime Indigo Ink Outline
      ctx.lineWidth = 3.8;
      ctx.strokeStyle = "#16243e";
      ctx.stroke();

      // Gleaming Bullseye Medallion right inside the fan crown!
      const bullY = fy - (rOuter + rInner) * 0.5;
      ctx.beginPath();
      ctx.arc(fx, bullY, 15.5, 0, Math.PI * 2);
      ctx.fillStyle = "#fffcf0";
      ctx.fill();
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = "#16243e";
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(fx, bullY, 11, 0, Math.PI * 2);
      ctx.fillStyle = "#2296f3";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(fx, bullY, 6, 0, Math.PI * 2);
      ctx.fillStyle = "#ffe04d";
      ctx.fill();

      // Bold Tapered White Anime Pointer Needle
      const nAng = mid + this.needlePos * span;
      const tipX = fx + Math.cos(nAng) * (rOuter + 9);
      const tipY = fy + Math.sin(nAng) * (rOuter + 9);
      const baseX = fx + Math.cos(nAng) * (rInner - 14);
      const baseY = fy + Math.sin(nAng) * (rInner - 14);
      const perpX = -Math.sin(nAng);
      const perpY = Math.cos(nAng);

      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(baseX + perpX * 6.8, baseY + perpY * 6.8);
      ctx.lineTo(baseX - perpX * 6.8, baseY - perpY * 6.8);
      ctx.closePath();
      ctx.fillStyle = Math.abs(this.needlePos) <= 0.125 ? "#fff6a8" : "#ffffff";
      ctx.fill();
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = "#16243e";
      ctx.stroke();

      // Bold Outlined Sports Power Label (iPhone SF Pro Display!)
      ctx.font = `800 13.5px ${APPLE_NUM}`;
      ctx.textAlign = "center";
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = "#16243e";
      const pct = Math.round(this.powerRatio * 100);
      const txt = isOver ? `OVERPOWER ${pct}%` : `${pct}%`;
      ctx.strokeText(txt, fx, fy - rInner + 20);
      ctx.fillStyle = isOver ? "#ff7666" : "#fffcf0";
      ctx.fillText(txt, fx, fy - rInner + 20);
      ctx.restore();
    }

    // ------------------------------------------------------------------------
    // 2. PULSING TURQUOISE-CYAN GOLF CLASH POWER TARGET RING
    // ------------------------------------------------------------------------
    const pulse = 1.0 + Math.sin(this.clock * 4.5) * 0.05;
    const ringR = 34 * (this.dragging ? 1.0 : pulse);
    ctx.save();

    // Outer translucent electric cyan / red energy halo ring
    ctx.beginPath();
    ctx.arc(this.cx, this.fullPowerY, ringR + 8, 0, Math.PI * 2);
    ctx.strokeStyle = isOver
      ? "rgba(255, 84, 62, 0.55)"
      : isNearFull
        ? "rgba(86, 245, 224, 0.72)"
        : "rgba(92, 232, 214, 0.34)";
    ctx.lineWidth = isNearFull || isOver ? 7 : 5;
    ctx.stroke();

    // Main circular power socket
    ctx.beginPath();
    ctx.arc(this.cx, this.fullPowerY, ringR, 0, Math.PI * 2);
    ctx.fillStyle = isOver
      ? "rgba(226, 58, 44, 0.28)"
      : isNearFull
        ? "rgba(62, 230, 210, 0.30)"
        : "rgba(9, 26, 22, 0.32)";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = isOver ? "#ff6b57" : isNearFull ? "#8afef0" : "#56e5d5";
    ctx.stroke();

    // Crisp target cross inside socket
    ctx.strokeStyle = "rgba(255, 255, 255, 0.65)";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(this.cx - 9, this.fullPowerY);
    ctx.lineTo(this.cx + 9, this.fullPowerY);
    ctx.moveTo(this.cx, this.fullPowerY - 9);
    ctx.lineTo(this.cx, this.fullPowerY + 9);
    ctx.stroke();

    // Animated Downward Pull-Prompt Chevrons (when idle — zero text box needed!)
    if (!this.dragging) {
      const bob = Math.sin(this.clock * 4.2) * 4.0;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (let k = 0; k < 2; k++) {
        const cy = this.restY + 34 + k * 11 + bob;
        ctx.globalAlpha = k === 0 ? 0.92 : 0.55;
        ctx.beginPath();
        ctx.moveTo(this.cx - 9, cy - 4);
        ctx.lineTo(this.cx, cy + 4);
        ctx.lineTo(this.cx + 9, cy - 4);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.font = `700 12.5px ${APPLE_SANS}`;
      ctx.textAlign = "center";
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = "rgba(22, 36, 62, 0.9)";
      const prompt = this.isPutter ? "ลากลงเพื่อพัตต์" : "ลากลูกถอยหลังเพื่อตี";
      ctx.strokeText(prompt, this.cx, this.fullPowerY + 52);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(prompt, this.cx, this.fullPowerY + 52);
    }

    // ------------------------------------------------------------------------
    // 3. LIVE CURL BENDING ARROWS (LEFT = FADE, RIGHT = DRAW)
    // ------------------------------------------------------------------------
    if (this.dragging && this.powerRatio > 0.1) {
      // Elastic cyan-gold tension tether
      ctx.beginPath();
      ctx.moveTo(this.cx, this.restY);
      ctx.lineTo(this.ballX + shakeX, this.ballY + shakeY);
      ctx.lineWidth = 3;
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = isOver ? "#ff6854" : "#70f5e6";
      ctx.stroke();
      ctx.setLineDash([]);

      if (Math.abs(this.curlRatio) > 0.08) {
        let lbl;
        if (this.isPutter) {
          const deg = Math.round(Math.abs(this.curlRatio) * 35.5);
          lbl = this.curlRatio < 0 ? `เล็งขวา ↷ ${deg}°` : `↶ ${deg}° เล็งซ้าย`;
        } else {
          const pct = Math.round(Math.abs(this.curlRatio) * 100);
          lbl = this.curlRatio < 0 ? `FADE ↷ ${pct}%` : `↶ DRAW ${pct}%`;
        }
        ctx.font = `800 12.5px ${APPLE_NUM}`;
        ctx.textAlign = "center";
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = "#16243e";
        ctx.strokeText(lbl, this.ballX, this.ballY + 42);
        ctx.fillStyle = "#ffd95c";
        ctx.fillText(lbl, this.ballX, this.ballY + 42);
      }
    }

    // ------------------------------------------------------------------------
    // 4. 2.5D ANIME HAND-PAINTED DIMPLED GOLF BALL HANDLE (spin_ball.webp!)
    // ------------------------------------------------------------------------
    const bx = this.ballX + shakeX;
    const by = this.ballY + shakeY;
    const bRad = this.dragging ? 29 : 27;

    if (this.dragging) {
      ctx.beginPath();
      ctx.arc(bx, by, bRad + 4.5, 0, Math.PI * 2);
      ctx.strokeStyle = isOver ? "rgba(255, 92, 74, 0.85)" : "rgba(107, 242, 255, 0.85)";
      ctx.lineWidth = 3.2;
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
