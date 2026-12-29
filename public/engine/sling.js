// ============================================================================
// SPATIAL TELEMETRY PULL-BACK THUMB SLING (60FPS CANVAS2D)
// Calm, Precision-Engineered Apple Spatial Feel:
//   - Zero jitter / zero screen shake (steady weighted control even at max pull!)
//   - Elevated rest & full-power geometry leaving generous bottom thumb drag room
//   - Borderless frosted dark-glass socket & accuracy arc (zero thick neon rings)
//   - Pure crisp dimpled golf ball handle + smooth directional curl arrow
// ============================================================================

export class GolfClashSling {
  constructor(canvas, callbacks) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.cb = callbacks;

    this.enabled = false;
    this.isPutter = false;
    this.needleSpeed = 1.1;

    // Elevated geometry with generous 76px bottom headroom inside canvas (+ stage bottom margin)
    this.W = 340;
    this.H = 300;
    this.cx = this.W * 0.5;
    this.restY = 104;
    this.fullPowerY = 186;
    this.maxPullY = 224;
    this.maxCurlX = 96;

    this.dragging = false;
    this.pointerId = null;
    this.touchId = null;
    this.ballX = this.cx;
    this.ballY = this.restY;
    this.powerRatio = 0;
    this.curlRatio = 0;
    this.needlePos = 0;
    this.needleDir = 1;
    this.clock = 0;
    this.burstFlash = 0;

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
    this.touchId = null;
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

  _isHitHandle(pt) {
    const dist = Math.hypot(pt.x - this.cx, pt.y - this.restY);
    return dist <= 76 || (pt.y >= this.restY - 30 && pt.y <= this.fullPowerY + 52 && Math.abs(pt.x - this.cx) <= 86);
  }

  _beginDrag(pt) {
    this.dragging = true;
    this.needlePos = -0.32;
    this.needleDir = 1;
    this.updateDragPoint(pt);
  }

  _finishDrag() {
    this.dragging = false;
    this.pointerId = null;
    this.touchId = null;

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
  }

  bindEvents() {
    // 1. Native non-passive Touch Events for iOS Safari / LINE WKWebView (blocks pull-to-refresh & sheet pull-down!)
    const findTouch = (list, id) => {
      for (let i = 0; i < list.length; i++) {
        if (list[i].identifier === id) return list[i];
      }
      return null;
    };

    this.canvas.addEventListener("touchstart", (e) => {
      if (!this.enabled) return;
      const t = e.changedTouches[0];
      if (!t) return;
      const pt = this.getLocalPt(t);
      if (this._isHitHandle(pt)) {
        e.preventDefault();
        e.stopPropagation();
        this.touchId = t.identifier;
        this._beginDrag(pt);
      }
    }, { passive: false });

    const onTouchMove = (e) => {
      if (this.enabled && e.target === this.canvas) e.preventDefault();
      if (!this.dragging || this.touchId === null) return;
      const t = findTouch(e.touches, this.touchId) || findTouch(e.changedTouches, this.touchId);
      if (!t) return;
      e.preventDefault();
      e.stopPropagation();
      this.updateDragPoint(this.getLocalPt(t));
    };

    const onTouchEnd = (e) => {
      if (!this.dragging || this.touchId === null) return;
      const t = findTouch(e.changedTouches, this.touchId);
      if (!t) return;
      e.preventDefault();
      e.stopPropagation();
      this._finishDrag();
    };

    const onTouchCancel = (e) => {
      if (!this.dragging || this.touchId === null) return;
      if (!findTouch(e.changedTouches, this.touchId)) return;
      this.reset();
      this.cb.onCancel?.();
    };

    this.canvas.addEventListener("touchmove", onTouchMove, { passive: false });
    this.canvas.addEventListener("touchend", onTouchEnd, { passive: false });
    this.canvas.addEventListener("touchcancel", onTouchCancel, { passive: false });
    // Keep tracking & blocking iOS native sheet drag even if thumb slides past canvas bottom edge!
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("touchend", onTouchEnd, { passive: false });
    window.addEventListener("touchcancel", onTouchCancel, { passive: false });

    // 2. Pointer Events for Desktop Mouse / Pen / Trackpad (skip touch so zero double-handling!)
    this.canvas.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "touch" || !this.enabled) return;
      const pt = this.getLocalPt(e);
      if (this._isHitHandle(pt)) {
        e.preventDefault();
        e.stopPropagation();
        this.pointerId = e.pointerId;
        this.canvas.setPointerCapture?.(e.pointerId);
        this._beginDrag(pt);
      }
    });

    this.canvas.addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch" || !this.dragging || e.pointerId !== this.pointerId) return;
      e.preventDefault();
      e.stopPropagation();
      this.updateDragPoint(this.getLocalPt(e));
    });

    const onRelease = (e) => {
      if (e.pointerType === "touch" || !this.dragging || e.pointerId !== this.pointerId) return;
      e.preventDefault();
      e.stopPropagation();
      this._finishDrag();
    };

    this.canvas.addEventListener("pointerup", onRelease);
    this.canvas.addEventListener("pointercancel", (e) => {
      if (e.pointerType === "touch" || !this.dragging) return;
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

    const clampedDx = Math.max(-this.maxCurlX, Math.min(this.maxCurlX, pt.x - this.cx));
    this.ballX = this.cx + clampedDx;
    this.curlRatio = clampedDx / this.maxCurlX;
    this.ballY = clampedY;

    const aimOffsetRad = this.isPutter
      ? -this.curlRatio * 0.62
      : -this.curlRatio * 0.16;

    this.cb.onPullChange?.({
      active: rawDy > 10,
      power: this.powerRatio,
      curl: this.isPutter ? 0 : this.curlRatio,
      aimOffsetRad,
      overpower: this.powerRatio > 1.02,
    });
  }

  drawStudioGolfBall(ctx, bx, by, r) {
    ctx.save();
    // Soft grounded shadow
    ctx.beginPath();
    ctx.arc(bx, by + 5, r * 0.98, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(4, 10, 6, 0.34)";
    ctx.fill();

    // Pure studio-lit white sphere
    const bg = ctx.createRadialGradient(bx - r * 0.32, by - r * 0.36, r * 0.08, bx, by, r);
    bg.addColorStop(0.0, "#ffffff");
    bg.addColorStop(0.58, "#f1f5f2");
    bg.addColorStop(0.88, "#cad5ce");
    bg.addColorStop(1.0, "#9ba9a0");
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fillStyle = bg;
    ctx.fill();

    // Subtle recessed micro-dimples clipped neatly inside the ball
    ctx.save();
    ctx.beginPath();
    ctx.arc(bx, by, r - 1.5, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = "rgba(42, 62, 50, 0.10)";
    const rows = [-0.62, -0.32, 0.0, 0.32, 0.62];
    rows.forEach((ry, ri) => {
      const cols = ri % 2 === 0 ? [-0.6, -0.2, 0.2, 0.6] : [-0.4, 0.0, 0.4];
      cols.forEach((rx) => {
        if (rx * rx + ry * ry > 0.72) return;
        ctx.beginPath();
        ctx.arc(bx + rx * r * 0.95, by + ry * r * 0.95, r * 0.115, 0, Math.PI * 2);
        ctx.fill();
      });
    });
    // Crisp specular highlight
    ctx.beginPath();
    ctx.ellipse(bx - r * 0.28, by - r * 0.34, r * 0.26, r * 0.14, -0.5, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
    ctx.fill();
    ctx.restore();
    ctx.restore();
  }

  render(dt) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.W, this.H);
    if (!this.enabled) return;

    this.clock += dt;
    if (this.burstFlash > 0) this.burstFlash = Math.max(0, this.burstFlash - dt * 3.5);

    if (this.dragging && this.powerRatio >= 0.16) {
      const overMult = this.powerRatio > 1.02 ? 1.45 : 1.0;
      const spd = 1.95 * this.needleSpeed * overMult;
      this.needlePos += this.needleDir * spd * dt;
      if (this.needlePos >= 1.0) { this.needlePos = 1.0; this.needleDir = -1; }
      if (this.needlePos <= -1.0) { this.needlePos = -1.0; this.needleDir = 1; }
    }

    // Zero shake — completely calm and steady at all pull depths!
    const isOver = this.dragging && this.powerRatio > 1.02;
    const isNearFull = this.dragging && this.powerRatio >= 0.90 && this.powerRatio <= 1.04;

    // ------------------------------------------------------------------------
    // 1. BORDERLESS SPATIAL ACCURACY ARC (CLEAN FROSTED GLASS, ZERO HEAVY OUTLINE)
    // ------------------------------------------------------------------------
    if (this.dragging && this.powerRatio >= 0.16) {
      const fx = this.cx;
      const fy = 166;
      const rOuter = 128;
      const rInner = 88;
      const span = 0.76;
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
      buildFanPath();
      ctx.fillStyle = "rgba(10, 20, 13, 0.62)";
      ctx.fill();

      // Smooth borderless inner telemetry gradient
      ctx.save();
      buildFanPath();
      ctx.clip();
      const g = ctx.createLinearGradient(fx - 104, fy - rOuter, fx + 104, fy - rOuter);
      g.addColorStop(0.00, "rgba(232, 69, 82, 0.88)");
      g.addColorStop(0.24, "rgba(242, 182, 61, 0.84)");
      g.addColorStop(0.43, "rgba(210, 250, 40, 0.92)");
      g.addColorStop(0.50, "#d2fa28");
      g.addColorStop(0.57, "rgba(210, 250, 40, 0.92)");
      g.addColorStop(0.76, "rgba(242, 182, 61, 0.84)");
      g.addColorStop(1.00, "rgba(232, 69, 82, 0.88)");
      ctx.beginPath();
      ctx.arc(fx, fy, rOuter - 4, a0, a1);
      ctx.arc(fx, fy, rInner + 4, a1, a0, true);
      ctx.closePath();
      ctx.fillStyle = g;
      ctx.fill();
      ctx.restore();

      // Clean center sweet-spot target pip (borderless dark dot + bright volt core)
      const bullY = fy - (rOuter + rInner) * 0.5;
      ctx.beginPath();
      ctx.arc(fx, bullY, 11, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(10, 20, 13, 0.88)";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(fx, bullY, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = "#d2fa28";
      ctx.fill();

      // Sleek minimal precision pointer needle
      const nAng = mid + this.needlePos * span;
      const tipX = fx + Math.cos(nAng) * (rOuter + 6);
      const tipY = fy + Math.sin(nAng) * (rOuter + 6);
      const baseX = fx + Math.cos(nAng) * (rInner - 10);
      const baseY = fy + Math.sin(nAng) * (rInner - 10);
      const perpX = -Math.sin(nAng);
      const perpY = Math.cos(nAng);

      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(baseX + perpX * 4.5, baseY + perpY * 4.5);
      ctx.lineTo(baseX - perpX * 4.5, baseY - perpY * 4.5);
      ctx.closePath();
      ctx.fillStyle = Math.abs(this.needlePos) <= 0.125 ? "#d2fa28" : "#ffffff";
      ctx.fill();
      ctx.restore();
    }

    // ------------------------------------------------------------------------
    // 2. BORDERLESS FROSTED TARGET SOCKET (SOFT TINT SHIFT, ZERO THICK COLORED RINGS!)
    // ------------------------------------------------------------------------
    const ringR = 32;
    ctx.save();

    // Soft ambient radial tint disc (no thick red/cyan border strokes!)
    ctx.beginPath();
    ctx.arc(this.cx, this.fullPowerY, ringR + 7, 0, Math.PI * 2);
    ctx.fillStyle = isOver
      ? "rgba(232, 69, 82, 0.18)"
      : isNearFull
        ? "rgba(210, 250, 40, 0.16)"
        : "rgba(10, 20, 13, 0.22)";
    ctx.fill();

    // Clean inner frosted socket surface
    ctx.beginPath();
    ctx.arc(this.cx, this.fullPowerY, ringR, 0, Math.PI * 2);
    ctx.fillStyle = isOver
      ? "rgba(232, 69, 82, 0.30)"
      : isNearFull
        ? "rgba(210, 250, 40, 0.24)"
        : "rgba(10, 20, 13, 0.50)";
    ctx.fill();

    // Minimal precision crosshair inside socket
    ctx.strokeStyle = isOver
      ? "rgba(255, 224, 226, 0.85)"
      : isNearFull
        ? "#d2fa28"
        : "rgba(244, 248, 244, 0.55)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(this.cx - 8, this.fullPowerY);
    ctx.lineTo(this.cx + 8, this.fullPowerY);
    ctx.moveTo(this.cx, this.fullPowerY - 8);
    ctx.lineTo(this.cx, this.fullPowerY + 8);
    ctx.stroke();

    // Subtle wordless pull chevrons when idle
    if (!this.dragging) {
      const bob = Math.sin(this.clock * 3.6) * 3.2;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (let k = 0; k < 2; k++) {
        const cy = this.restY + 34 + k * 9 + bob;
        ctx.globalAlpha = k === 0 ? 0.82 : 0.42;
        ctx.strokeStyle = "#f3f8f4";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(this.cx - 7, cy - 3);
        ctx.lineTo(this.cx, cy + 3);
        ctx.lineTo(this.cx + 7, cy - 3);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    // ------------------------------------------------------------------------
    // 3. CLEAN ELASTIC TETHER & DIRECTIONAL CURL ARROW (NO THICK DARK OUTLINE)
    // ------------------------------------------------------------------------
    if (this.dragging && this.powerRatio > 0.1) {
      ctx.beginPath();
      ctx.moveTo(this.cx, this.restY);
      ctx.lineTo(this.ballX, this.ballY);
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = isOver ? "rgba(232, 69, 82, 0.82)" : "rgba(243, 248, 244, 0.65)";
      ctx.stroke();
      ctx.setLineDash([]);

      if (Math.abs(this.curlRatio) > 0.10) {
        const mag = Math.min(1.0, Math.abs(this.curlRatio));
        const dir = this.curlRatio > 0 ? 1 : -1;
        const rArc = 36 + mag * 8;
        const startA = dir > 0 ? Math.PI * 0.20 : Math.PI * 0.80;
        const sweep = (0.45 + mag * 0.55) * Math.PI * (dir > 0 ? -1 : 1);
        const endA = startA + sweep;

        ctx.save();
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(this.ballX, this.ballY, rArc, startA, endA, dir > 0);
        ctx.strokeStyle = "#d2fa28";
        ctx.lineWidth = 2.8;
        ctx.stroke();

        const ax = this.ballX + Math.cos(endA) * rArc;
        const ay = this.ballY + Math.sin(endA) * rArc;
        const tanA = endA + (dir > 0 ? -Math.PI * 0.5 : Math.PI * 0.5);
        ctx.beginPath();
        ctx.moveTo(ax + Math.cos(tanA) * 7, ay + Math.sin(tanA) * 7);
        ctx.lineTo(ax + Math.cos(tanA + 2.4) * 7.5, ay + Math.sin(tanA + 2.4) * 7.5);
        ctx.lineTo(ax + Math.cos(tanA - 2.4) * 7.5, ay + Math.sin(tanA - 2.4) * 7.5);
        ctx.closePath();
        ctx.fillStyle = "#d2fa28";
        ctx.fill();
        ctx.restore();
      }
    }

    // ------------------------------------------------------------------------
    // 4. PURE STUDIO DIMPLED GOLF BALL HANDLE (ZERO COLORED BORDER RING!)
    // ------------------------------------------------------------------------
    this.drawStudioGolfBall(ctx, this.ballX, this.ballY, this.dragging ? 26 : 25);
    ctx.restore();
  }
}
