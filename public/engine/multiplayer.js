import * as THREE from "three";
import { CLUBS } from "../data/holes27.js?v=20261229f";
import { BALL_RADIUS, GolfPhysicsEngine, createGolfBallMaps, createSoftShadowTexture } from "./physics.js?v=20261229mp26";
import { sampleNormal } from "./terrain.js?v=20261229mp26";

const YARDS_PER_M = 1.0936133;

export function parseRoomFromUrl() {
  try {
    const p = new URLSearchParams(window.location.search);
    const code = (p.get("room") || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
    return code.length >= 4 ? code : null;
  } catch {
    return null;
  }
}

export function buildRoomInviteUrl(roomCode) {
  const url = new URL(window.location.href);
  url.search = "";
  url.searchParams.set("room", roomCode);
  // Tells LINE iOS/Android in-app browser to launch directly in full-screen Safari/Chrome (no swipe-down sheet!)
  url.searchParams.set("openExternalBrowser", "1");
  return url.toString();
}

/**
 * Real-Time Simultaneous Multiplayer Client (SSE + JSON Action API)
 * Connects directly to /api/mp/* on server-local.mjs (and portable to Redis/PartyKit in production).
 */
export class MultiplayerClient {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.roomCode = null;
    this.playerId = null;
    this.room = null;
    this.es = null;
    this.connected = false;
    this._lastBallPostMs = 0;
    this._lastEventAt = 0;
    this._resyncTimer = null;
    this._pendingTurnEnd = false;
    this._boundUnload = () => this._beaconLeave();
    window.addEventListener("pagehide", this._boundUnload);
  }

  get inRoom() {
    return Boolean(this.roomCode && this.playerId && this.room);
  }

  get isHost() {
    return Boolean(this.inRoom && this.room.hostId === this.playerId);
  }

  get me() {
    if (!this.inRoom) return null;
    return this.room.players.find((p) => p.id === this.playerId) || null;
  }

  get peers() {
    if (!this.inRoom) return [];
    return this.room.players.filter((p) => p.id !== this.playerId);
  }

  get turnPlayerId() {
    return this.inRoom ? (this.room.turnPlayerId || null) : null;
  }

  get turnPlayer() {
    if (!this.inRoom || !this.room.turnPlayerId) return null;
    return this.room.players.find((p) => p.id === this.room.turnPlayerId) || null;
  }

  get isMyTurn() {
    if (!this.inRoom) return true;
    if (this.room.holeSummaryOpen) return false;
    if (this._pendingTurnEnd) return false;
    if (!this.room.turnPlayerId) return true;
    return this.room.turnPlayerId === this.playerId;
  }

  get holeSummaryOpen() {
    return Boolean(this.inRoom && this.room.holeSummaryOpen);
  }

  async _post(endpoint, body) {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    if (!res.ok) {
      const errCode = json?.error || (res.status === 404 ? "SERVER_UNAVAILABLE" : `HTTP_${res.status}`);
      const err = new Error(errCode);
      err.code = errCode;
      err.status = res.status;
      throw err;
    }
    return json;
  }

  async listRooms() {
    const res = await fetch("/api/mp/rooms", { cache: "no-store" });
    if (!res.ok) {
      const err = new Error(res.status === 404 ? "SERVER_UNAVAILABLE" : `HTTP_${res.status}`);
      err.code = res.status === 404 ? "SERVER_UNAVAILABLE" : `HTTP_${res.status}`;
      throw err;
    }
    const data = await res.json();
    return Array.isArray(data?.rooms) ? data.rooms : [];
  }

  async createRoom({ name, roomName, courseCode, holeId, holeCount, maxPlayers, isPublic, windMph, windAngleDeg, ball }) {
    if (this.inRoom) await this.leaveRoom();
    const data = await this._post("/api/mp/create", {
      name,
      roomName,
      courseCode,
      holeId,
      holeCount,
      maxPlayers,
      isPublic,
      windMph,
      windAngleDeg,
      ball,
    });
    this.roomCode = data.roomCode;
    this.playerId = data.playerId;
    this.room = data.room;
    this._openStream();
    this._syncUrlParam(this.roomCode);
    this.handlers.onRoomState?.(this.room);
    return data;
  }

  async joinRoom({ code, name }) {
    const cleanCode = String(code || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (cleanCode.length < 4) {
      const err = new Error("INVALID_CODE");
      err.code = "INVALID_CODE";
      throw err;
    }
    if (this.inRoom) await this.leaveRoom();
    const data = await this._post("/api/mp/join", { code: cleanCode, name });
    this.roomCode = data.roomCode;
    this.playerId = data.playerId;
    this.room = data.room;
    this._openStream();
    this._syncUrlParam(this.roomCode);
    this.handlers.onRoomState?.(this.room);
    if (data.matched && this.room.phase === "playing") {
      this.handlers.onStartPlay?.({
        holeId: this.room.holeId,
        windMph: this.room.windMph,
        windAngleDeg: this.room.windAngleDeg,
        turnPlayerId: this.room.turnPlayerId,
        by: "Quick Match",
      });
    }
    return data;
  }

  async quickMatch({ name, windMph, windAngleDeg, ball, holeId } = {}) {
    if (this.inRoom) await this.leaveRoom();
    const data = await this._post("/api/mp/quick-match", {
      name,
      windMph,
      windAngleDeg,
      ball,
      holeId,
    });
    this.roomCode = data.roomCode;
    this.playerId = data.playerId;
    this.room = data.room;
    this._openStream();
    this._syncUrlParam(this.roomCode);
    this.handlers.onRoomState?.(this.room);
    if (data.matched && this.room.phase === "playing") {
      this.handlers.onStartPlay?.({
        holeId: this.room.holeId,
        windMph: this.room.windMph,
        windAngleDeg: this.room.windAngleDeg,
        turnPlayerId: this.room.turnPlayerId,
        by: "Quick Match",
      });
    }
    return data;
  }

  _openStream() {
    this._closeStream();
    const qs = `room=${encodeURIComponent(this.roomCode)}&pid=${encodeURIComponent(this.playerId)}`;
    const es = new EventSource(`/api/mp/stream?${qs}`);
    this.es = es;

    es.onopen = () => {
      this.connected = true;
      this._lastEventAt = Date.now();
      this.handlers.onConnectionChange?.(true);
    };
    es.onerror = () => {
      this.connected = false;
      this.handlers.onConnectionChange?.(false);
    };

    es.addEventListener("ping", () => {
      this._lastEventAt = Date.now();
      if (!this.connected) {
        this.connected = true;
        this.handlers.onConnectionChange?.(true);
      }
    });

    es.addEventListener("room_state", (ev) => {
      try {
        this._lastEventAt = Date.now();
        this._pendingTurnEnd = false;
        this.room = JSON.parse(ev.data);
        this.connected = true;
        this.handlers.onRoomState?.(this.room);
      } catch {}
    });

    es.addEventListener("ball_pos", (ev) => {
      try {
        this._lastEventAt = Date.now();
        this.handlers.onBallPos?.(JSON.parse(ev.data));
      } catch {}
    });

    es.addEventListener("shot_start", (ev) => {
      try {
        this._lastEventAt = Date.now();
        this.handlers.onShotStart?.(JSON.parse(ev.data));
      } catch {}
    });

    es.addEventListener("hole_sync", (ev) => {
      try {
        this._lastEventAt = Date.now();
        this.handlers.onHoleSync?.(JSON.parse(ev.data));
      } catch {}
    });

    es.addEventListener("start_play", (ev) => {
      try {
        this._lastEventAt = Date.now();
        this.handlers.onStartPlay?.(JSON.parse(ev.data));
      } catch {}
    });

    es.addEventListener("player_event", (ev) => {
      try {
        this._lastEventAt = Date.now();
        this.handlers.onPlayerEvent?.(JSON.parse(ev.data));
      } catch {}
    });

    es.addEventListener("turn_change", (ev) => {
      try {
        this._lastEventAt = Date.now();
        this._pendingTurnEnd = false;
        const data = JSON.parse(ev.data);
        if (this.room && data?.turnPlayerId) {
          this.room.turnPlayerId = data.turnPlayerId;
          this.room.holeSummaryOpen = false;
        }
        this.handlers.onTurnChange?.(data);
      } catch {}
    });

    es.addEventListener("hole_complete", (ev) => {
      try {
        this._lastEventAt = Date.now();
        this._pendingTurnEnd = false;
        const data = JSON.parse(ev.data);
        if (this.room) {
          this.room.holeSummaryOpen = true;
          this.room.turnPlayerId = null;
        }
        this.handlers.onHoleComplete?.(data);
      } catch {}
    });

    // Resilient fallback resync for strict mobile / LINE in-app WebView proxies
    this._startResyncWatchdog();
  }

  _startResyncWatchdog() {
    this._stopResyncWatchdog();
    this._resyncTimer = setInterval(async () => {
      if (!this.roomCode || !this.playerId) return;
      const stale = !this.connected || (Date.now() - this._lastEventAt > 4500);
      if (!stale) return;
      try {
        const res = await fetch(
          `/api/mp/room?code=${encodeURIComponent(this.roomCode)}&pid=${encodeURIComponent(this.playerId)}`,
          { cache: "no-store" }
        );
        if (!res.ok) return;
        const data = await res.json();
        if (data?.ok && data.room) {
          this._lastEventAt = Date.now();
          this.room = data.room;
          this.connected = true;
          this.handlers.onRoomState?.(this.room);
        }
      } catch {}
    }, 2500);
  }

  _stopResyncWatchdog() {
    if (this._resyncTimer) {
      clearInterval(this._resyncTimer);
      this._resyncTimer = null;
    }
  }

  _closeStream() {
    this._stopResyncWatchdog();
    if (this.es) {
      try { this.es.close(); } catch {}
      this.es = null;
    }
    this.connected = false;
  }

  _syncUrlParam(code) {
    try {
      const u = new URL(window.location.href);
      if (code) u.searchParams.set("room", code);
      else u.searchParams.delete("room");
      window.history.replaceState({}, "", u.toString());
    } catch {}
  }

  _beaconLeave() {
    if (!this.roomCode || !this.playerId) return;
    try {
      const payload = JSON.stringify({ code: this.roomCode, playerId: this.playerId, type: "leave", payload: {} });
      navigator.sendBeacon?.("/api/mp/action", new Blob([payload], { type: "application/json" }));
    } catch {}
  }

  async sendAction(type, payload = {}) {
    if (!this.roomCode || !this.playerId) return null;
    const endsTurn =
      type === "holed" ||
      ((type === "shot_settled" || type === "water") && this.peers.some((p) => !p.holed));
    if (endsTurn) this._pendingTurnEnd = true;
    try {
      const res = await this._post("/api/mp/action", {
        code: this.roomCode,
        playerId: this.playerId,
        type,
        payload,
      });
      this._pendingTurnEnd = false;
      if (this.room && res && ("turnPlayerId" in res || "allHoled" in res)) {
        if ("turnPlayerId" in res) this.room.turnPlayerId = res.turnPlayerId;
        if (res.allHoled) {
          this.room.holeSummaryOpen = true;
          this.room.turnPlayerId = null;
        }
        this.handlers.onRoomState?.(this.room);
      }
      return res;
    } catch {
      this._pendingTurnEnd = false;
      if (this.room) this.handlers.onRoomState?.(this.room);
      return null;
    }
  }

  sendBallPosThrottled(holeId, pos, distToPinM, state = "flight", force = false) {
    if (!this.inRoom) return;
    const now = performance.now();
    // Deterministic local physics handles smooth 60fps spectator flight; only send lightweight fallback beacons!
    if (!force && now - this._lastBallPostMs < 850) return;
    this._lastBallPostMs = now;
    this.sendAction("ball_pos", {
      holeId,
      x: Number(pos.x.toFixed(3)),
      y: Number(pos.y.toFixed(3)),
      z: Number(pos.z.toFixed(3)),
      distToPinM: Number.isFinite(distToPinM) ? Number(distToPinM.toFixed(2)) : null,
      state,
    });
  }

  async leaveRoom() {
    const code = this.roomCode;
    const pid = this.playerId;
    this._closeStream();
    this._pendingTurnEnd = false;
    this.roomCode = null;
    this.playerId = null;
    this.room = null;
    this._syncUrlParam(null);
    if (code && pid) {
      try {
        await this._post("/api/mp/action", { code, playerId: pid, type: "leave", payload: {} });
      } catch {}
    }
    this.handlers.onRoomState?.(null);
  }
}

/**
 * 3D Ghost Golf Balls + Colored Flight Trails + Screen-Projected Nameplates for All Live Peers!
 */
export class RemoteGolfers3D {
  constructor(scene, overlayContainer, { audio = null, onBurst = null } = {}) {
    this.scene = scene;
    this.overlayContainer = overlayContainer;
    this.audio = audio;
    this.onBurst = onBurst;
    this.peers = new Map(); // playerId -> { mesh, ring, trailLine, trailGeo, trailPts, curPos, targetPos, sim, simActive, ... }
    this._ballGeo = new THREE.SphereGeometry(BALL_RADIUS, 28, 22);
    this._shadowGeo = new THREE.CircleGeometry(BALL_RADIUS * 1.48, 22);
    this._shadowGeo.rotateX(-Math.PI / 2);
    this._shadowTex = createSoftShadowTexture();
    this._ringGeo = new THREE.RingGeometry(0.19, 0.27, 28);
    this._ringGeo.rotateX(-Math.PI / 2);
    this._projVec = new THREE.Vector3();
    this._upAxis = new THREE.Vector3(0, 1, 0);
    this._rollAxis = new THREE.Vector3();
  }

  _ensurePeer(p) {
    let entry = this.peers.get(p.id);
    if (entry) {
      entry.data = p;
      return entry;
    }

    const col = new THREE.Color(p.colorHex || "#38D9FF");
    const ballMaps = createGolfBallMaps(p.colorHex || "#38D9FF", { isPeer: true });
    const ballMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: ballMaps?.map || null,
      bumpMap: ballMaps?.bumpMap || null,
      bumpScale: 0.022,
      roughnessMap: ballMaps?.roughnessMap || null,
      roughness: ballMaps ? 1.0 : 0.40,
      metalness: 0.0,
      emissive: col,
      emissiveIntensity: 0.0,
      transparent: true,
      opacity: 1.0,
    });
    const mesh = new THREE.Mesh(this._ballGeo, ballMat);
    mesh.castShadow = true;
    mesh.visible = false;
    mesh.renderOrder = 14;
    this.scene.add(mesh);

    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x040d06,
      map: this._shadowTex,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const shadow = new THREE.Mesh(this._shadowGeo, shadowMat);
    shadow.visible = false;
    shadow.renderOrder = 10;
    this.scene.add(shadow);

    const ringMat = new THREE.MeshBasicMaterial({
      color: col,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const ring = new THREE.Mesh(this._ringGeo, ringMat);
    ring.visible = false;
    ring.renderOrder = 11;
    this.scene.add(ring);

    const trailGeo = new THREE.BufferGeometry();
    const trailMat = new THREE.LineBasicMaterial({
      color: col,
      transparent: true,
      opacity: 0.85,
      depthTest: true,
    });
    const trailLine = new THREE.Line(trailGeo, trailMat);
    trailLine.frustumCulled = false;
    trailLine.renderOrder = 13;
    trailLine.visible = false;
    this.scene.add(trailLine);

    const badgeEl = document.createElement("div");
    badgeEl.className = "sp-mp-tag is-hidden";
    badgeEl.innerHTML = `<span class="sp-mp-tag-dot"></span><span class="sp-mp-tag-name"></span><span class="sp-mp-tag-meta"></span>`;
    badgeEl.querySelector(".sp-mp-tag-dot").style.background = p.colorHex || "#38D9FF";
    this.overlayContainer.appendChild(badgeEl);

    entry = {
      id: p.id,
      data: p,
      mesh,
      ballMat,
      shadow,
      shadowMat,
      ring,
      ringMat,
      trailLine,
      trailGeo,
      trailMat,
      trailPts: [],
      curPos: new THREE.Vector3(),
      targetPos: new THREE.Vector3(),
      lastVisX: null,
      lastVisZ: null,
      hasPos: false,
      sim: null,
      simActive: false,
      simFastForward: false,
      simWind: { x: 0, z: 0 },
      settledTarget: null,
      launchYaw: null,
      lastBallTs: 0,
      badgeEl,
    };
    this.peers.set(p.id, entry);
    return entry;
  }

  syncRoomPlayers(room, selfId, currentHole) {
    const activeIds = new Set();
    if (room && Array.isArray(room.players)) {
      for (const p of room.players) {
        if (p.id === selfId) continue;
        activeIds.add(p.id);
        const entry = this._ensurePeer(p);
        entry.badgeEl.querySelector(".sp-mp-tag-dot").style.background = p.colorHex || "#38D9FF";
        if (p.state !== "flight") {
          if (entry.simActive) {
            // Let active local physics roll smoothly finish (fast-forward 2.2x) instead of hard-snapping midair!
            entry.simFastForward = true;
            if (p.ball && Number.isFinite(p.ball.x) && Number.isFinite(p.ball.z)) {
              entry.settledTarget = new THREE.Vector3(p.ball.x, p.ball.y || 0, p.ball.z);
            }
          } else {
            entry.trailPts = [];
            entry.trailGeo.setFromPoints([]);
            entry.trailLine.visible = false;
          }
        }
        if (p.ball && Number.isFinite(p.ball.x) && Number.isFinite(p.ball.z)) {
          if (!entry.simActive) {
            entry.targetPos.set(p.ball.x, p.ball.y || 0, p.ball.z);
            if (!entry.hasPos) {
              entry.curPos.copy(entry.targetPos);
              entry.hasPos = true;
            }
          }
        } else if (currentHole && p.holeId === currentHole.id && !entry.simActive) {
          // Place neatly offset beside tee marker while waiting to tee off
          const offsetX = (p.slot - 1.5) * 0.65;
          entry.targetPos.set(currentHole.tee.x + offsetX, currentHole.tee.y || 0, currentHole.tee.z);
          if (!entry.hasPos) {
            entry.curPos.copy(entry.targetPos);
            entry.hasPos = true;
          }
        }
      }
    }

    // Dispose departed peers cleanly
    for (const [id, entry] of this.peers.entries()) {
      if (!activeIds.has(id)) {
        this._disposeEntry(entry);
        this.peers.delete(id);
      }
    }
  }

  onPeerShotStart(ev, currentHole = null) {
    const entry = this.peers.get(ev.playerId);
    if (!entry) return;
    entry.trailPts = [];
    entry.settledTarget = null;
    entry.simFastForward = false;
    entry.data.state = "flight";
    if (Number.isFinite(ev.strokes)) entry.data.strokes = ev.strokes;

    // 100% Deterministic Local 120Hz Physics Simulation for locked 60fps zero-stutter spectator flight!
    const L = ev.launch;
    if (L && currentHole && ev.holeId === currentHole.id && Number.isFinite(L.x) && Number.isFinite(L.z)) {
      const club = CLUBS.find((c) => c.id === L.clubId) || CLUBS[0];
      if (!entry.sim) entry.sim = new GolfPhysicsEngine(this.audio);
      entry.sim.placeBall(currentHole, L.x, L.z);
      entry.sim.launch(
        currentHole,
        club,
        L.yaw,
        L.power,
        L.curl || 0,
        L.err || 0,
        L.lie || "fairway",
        Boolean(L.isPerfect),
        L.spin || 0,
        L.puttSpd ?? null
      );
      const rad = THREE.MathUtils.degToRad(L.windDeg || 0);
      const mps = (L.windMph || 0) * 0.44704;
      entry.simWind = { x: Math.sin(rad) * mps, z: -Math.cos(rad) * mps };
      entry.simActive = true;
      entry.launchYaw = L.yaw;
      entry.curPos.copy(entry.sim.pos);
      entry.targetPos.copy(entry.sim.pos);
      entry.hasPos = true;
      entry.trailGeo.setFromPoints(entry.sim.trailPoints);
      entry.trailLine.visible = false;
      return;
    }

    entry.simActive = false;
    if (ev.ball && Number.isFinite(ev.ball.x) && Number.isFinite(ev.ball.z)) {
      const p = new THREE.Vector3(ev.ball.x, ev.ball.y || 0, ev.ball.z);
      entry.curPos.copy(p);
      entry.targetPos.copy(p);
      entry.hasPos = true;
      entry.trailPts.push(p.clone());
    }
    entry.trailGeo.setFromPoints(entry.trailPts);
    entry.trailLine.visible = false;
  }

  onPeerBallPos(ev) {
    const entry = this.peers.get(ev.playerId);
    if (!entry) return;
    if (Number.isFinite(ev.ts) && ev.ts < entry.lastBallTs) return;
    if (Number.isFinite(ev.ts)) entry.lastBallTs = ev.ts;

    const p = new THREE.Vector3(ev.x, ev.y || 0, ev.z);
    if (ev.settled) {
      entry.data.distToPinM = ev.distToPinM;
      entry.data.state = "aiming";
      if (entry.simActive) {
        entry.settledTarget = p;
        entry.simFastForward = true;
      } else {
        entry.targetPos.copy(p);
        entry.trailPts = [];
        entry.trailGeo.setFromPoints([]);
        entry.trailLine.visible = false;
      }
      return;
    }

    // While local deterministic 120Hz sim is flying, ignore coarse network position beacons!
    if (entry.simActive && ev.state === "flight") return;

    entry.targetPos.copy(p);
    if (!entry.hasPos) {
      entry.curPos.copy(p);
      entry.hasPos = true;
    }
    entry.data.distToPinM = ev.distToPinM;
    entry.data.state = ev.state;
    entry.data.holeId = ev.holeId || entry.data.holeId;

    if (ev.state === "flight") {
      const last = entry.trailPts[entry.trailPts.length - 1];
      if (!last || last.distanceTo(p) > 0.6) {
        entry.trailPts.push(p.clone());
        if (entry.trailPts.length > 90) entry.trailPts.shift();
        entry.trailGeo.setFromPoints(entry.trailPts);
        entry.trailGeo.computeBoundingSphere();
      }
    }
  }

  getPeerPosition(playerId) {
    const entry = this.peers.get(playerId);
    if (!entry || !entry.hasPos) return null;
    return entry.curPos;
  }

  getPeerFlightState(playerId) {
    const entry = this.peers.get(playerId);
    if (!entry || !entry.hasPos) return null;
    const isAirborne = entry.simActive
      ? entry.sim.state === "flying"
      : entry.data.state === "flight";
    return {
      pos: entry.curPos,
      vel: entry.simActive && entry.sim ? entry.sim.vel : null,
      isFlying: entry.simActive || entry.data.state === "flight",
      isAirborne,
      launchYaw: entry.launchYaw,
    };
  }

  clearAllTrails() {
    for (const entry of this.peers.values()) {
      entry.simActive = false;
      entry.simFastForward = false;
      entry.settledTarget = null;
      entry.trailPts = [];
      entry.trailGeo.setFromPoints([]);
      entry.trailLine.visible = false;
      entry.hasPos = false;
    }
  }

  update(dt, camera, activeWorld, currentHole, opts = {}) {
    if (!activeWorld || !currentHole) return;
    const ghostMode = Boolean(opts.ghostMode);
    const activePlayerId = opts.activePlayerId || null;
    const selfPos = opts.selfPos || null;
    const clampedDt = Math.min(dt, 0.05);
    const alpha = 1 - Math.exp(-10 * clampedDt);
    const W = window.innerWidth;
    const H = window.innerHeight;

    // Resolve focal ball position to prevent ghost balls overlapping within 2.2m of the shooter's ball
    const activeEntry = activePlayerId ? this.peers.get(activePlayerId) : null;
    const focalPos = ghostMode ? selfPos : (activeEntry && activeEntry.hasPos ? activeEntry.curPos : null);

    for (const entry of this.peers.values()) {
      const p = entry.data;
      const sameHole = !p.holeId || p.holeId === currentHole.id;
      const isPrimaryActive = Boolean(activePlayerId && entry.id === activePlayerId);
      const isGhost = ghostMode || Boolean(activePlayerId && !isPrimaryActive);

      // Step deterministic local 120Hz physics every frame (silky 60fps ball flight & trail!)
      if (entry.simActive && entry.sim && sameHole) {
        const stepDt = entry.simFastForward ? clampedDt * 2.2 : clampedDt;
        const simEv = entry.sim.step(
          currentHole,
          stepDt,
          entry.simWind,
          isGhost ? null : this.onBurst
        );
        entry.curPos.copy(entry.sim.pos);
        entry.targetPos.copy(entry.sim.pos);
        entry.hasPos = true;
        entry.data.distToPinM = entry.sim.getDistanceToPinM(currentHole);
        if (entry.sim.trailPoints.length >= 2) {
          entry.trailGeo.setFromPoints(entry.sim.trailPoints);
          entry.trailGeo.computeBoundingSphere();
        }
        if (simEv || entry.sim.state === "idle" || entry.sim.state === "holed" || entry.sim.state === "water") {
          entry.simActive = false;
          entry.simFastForward = false;
          if (entry.settledTarget) {
            entry.targetPos.copy(entry.settledTarget);
            entry.settledTarget = null;
          }
          if (p.state !== "flight") {
            entry.trailPts = [];
            entry.trailGeo.setFromPoints([]);
            entry.trailLine.visible = false;
          }
        }
      } else if (entry.hasPos) {
        entry.curPos.lerp(entry.targetPos, alpha);
      }

      // Hide ghosts that haven't teed off yet (strokes === 0) or sit within 2.2m of the active shooter's ball
      let hiddenGhost = false;
      if (isGhost) {
        if (!p.strokes || p.strokes <= 0 || p.holed) {
          hiddenGhost = true;
        } else if (focalPos && Math.hypot(entry.curPos.x - focalPos.x, entry.curPos.z - focalPos.z) < 2.2) {
          hiddenGhost = true;
        }
      }

      if (!sameHole || !entry.hasPos || !p.connected || hiddenGhost) {
        entry.mesh.visible = false;
        entry.shadow.visible = false;
        entry.ring.visible = false;
        entry.trailLine.visible = false;
        entry.badgeEl.classList.add("is-hidden");
        continue;
      }

      const cx = entry.curPos.x;
      const cz = entry.curPos.z;
      const groundY = activeWorld.getExactMeshY(cx, cz);
      const supportY = activeWorld.getBallSupportY
        ? activeWorld.getBallSupportY(cx, cz, BALL_RADIUS)
        : (groundY + BALL_RADIUS);
      // Pin resting & rolling peer balls strictly flush to the 3D mesh surface so they NEVER float or clip into slopes!
      const isAirborne = entry.simActive
        ? entry.sim.state === "flying"
        : (p.state === "flight" && entry.curPos.y > supportY + 0.55);
      const renderY = isAirborne ? Math.max(entry.curPos.y, supportY) : supportY;
      if (!isAirborne) {
        entry.curPos.y = supportY;
        entry.targetPos.y = supportY;
      }

      // Authentic real-size golf ball on turf; smooth scale assist only while airborne far from camera
      const rawAlt = isAirborne ? Math.max(0, renderY - supportY) : 0;
      let visScale = 1.0;
      if (isAirborne && rawAlt > 0.55) {
        const camDist = camera.position.distanceTo(entry.curPos);
        const targetScale = THREE.MathUtils.clamp(1.0 + (camDist - 6.0) * 0.10, 1.0, 2.55);
        const airBlend = THREE.MathUtils.clamp((rawAlt - 0.55) / 1.6, 0, 1);
        visScale = 1.0 + (targetScale - 1.0) * airBlend;
      }

      // Physical roll rotation so peer dimples & Tour alignment stripe visibly tumble across the fairway/green
      if (entry.lastVisX !== null && entry.lastVisZ !== null) {
        const dx = cx - entry.lastVisX;
        const dz = cz - entry.lastVisZ;
        const moveDist = Math.hypot(dx, dz);
        if (moveDist > 0.0004 && moveDist < 12) {
          this._rollAxis.set(dz / moveDist, 0, -dx / moveDist);
          const spinAng = isAirborne ? -clampedDt * 14.0 : (moveDist / BALL_RADIUS);
          entry.mesh.rotateOnWorldAxis(this._rollAxis, spinAng);
        }
      }
      entry.lastVisX = cx;
      entry.lastVisZ = cz;

      // Real white dimpled Tour golf ball when active vs translucent cool Ghost ball for resting friends
      entry.ballMat.opacity = isGhost ? 0.48 : 1.0;
      entry.ballMat.depthWrite = !isGhost;
      entry.ballMat.emissiveIntensity = isGhost ? 0.22 : 0.0;
      entry.mesh.scale.setScalar(visScale);
      entry.mesh.position.set(cx, renderY + (visScale - 1) * BALL_RADIUS, cz);
      entry.mesh.visible = !p.holed;

      // Soft terrain-aligned contact shadow directly beneath the peer ball
      const triN = activeWorld.getExactMeshNormal(cx, cz);
      entry.shadow.visible = !p.holed && rawAlt < 22;
      if (entry.shadow.visible) {
        entry.shadow.position.set(cx, groundY + 0.010, cz);
        entry.shadow.quaternion.setFromUnitVectors(this._upAxis, triN);
        entry.shadow.scale.setScalar(Math.max(0.45, 1.0 - rawAlt * 0.04));
        const baseShadowOp = isGhost ? 0.22 : 0.50;
        entry.shadowMat.opacity = Math.max(0.05, baseShadowOp - rawAlt * 0.026);
      }

      // Slope-aligned non-sinking ground ring proportional to real golf ball size
      entry.ring.visible = !p.holed && rawAlt < 0.55;
      if (entry.ring.visible) {
        const ringN = sampleNormal(currentHole, cx, cz);
        const ny = Math.max(0.35, ringN.y);
        const r = 0.27;
        let extraLift = 0;
        const offsets = [[r, 0], [-r, 0], [0, r], [0, -r]];
        for (let i = 0; i < 4; i++) {
          const ox = offsets[i][0];
          const oz = offsets[i][1];
          const planeY = groundY - (ringN.x * ox + ringN.z * oz) / ny;
          const rimMeshY = activeWorld.getExactMeshY(cx + ox, cz + oz);
          const diff = rimMeshY - planeY;
          if (diff > extraLift) extraLift = diff;
        }
        entry.ring.quaternion.setFromUnitVectors(this._upAxis, ringN);
        entry.ring.position.set(cx, groundY + extraLift + 0.032, cz);
        entry.ringMat.opacity = isGhost ? 0.36 : 0.72;
      }

      const hasTrail = entry.simActive ? entry.sim.trailPoints.length >= 2 : entry.trailPts.length >= 2;
      entry.trailLine.visible = !isGhost && !p.holed && (entry.simActive || p.state === "flight") && hasTrail;

      // Project floating multiplayer nameplate
      this._projVec.set(cx, renderY + 1.6, cz).project(camera);
      if (this._projVec.z <= 1) {
        const sx = (this._projVec.x * 0.5 + 0.5) * W;
        const sy = (-this._projVec.y * 0.5 + 0.5) * H;
        if (sx >= 24 && sx <= W - 24 && sy >= 58 && sy <= H - 72) {
          entry.badgeEl.classList.remove("is-hidden");
          entry.badgeEl.classList.toggle("is-flight", !isGhost && p.state === "flight");
          entry.badgeEl.classList.toggle("is-ghost", isGhost);
          entry.badgeEl.style.left = `${sx.toFixed(1)}px`;
          entry.badgeEl.style.top = `${sy.toFixed(1)}px`;
          entry.badgeEl.querySelector(".sp-mp-tag-name").textContent = p.name;
          let meta = "";
          if (p.holed) {
            meta = `✓${p.strokes}`;
          } else if (p.state === "flight") {
            meta = `#${p.strokes}`;
          } else if (Number.isFinite(p.distToPinM)) {
            meta = p.distToPinM < 25 ? `${p.distToPinM.toFixed(1)}m` : `${Math.round(p.distToPinM * YARDS_PER_M)}y`;
          } else {
            meta = p.strokes > 0 ? `#${p.strokes}` : "";
          }
          entry.badgeEl.querySelector(".sp-mp-tag-meta").textContent = meta;
          continue;
        }
      }
      entry.badgeEl.classList.add("is-hidden");
    }
  }

  _disposeEntry(entry) {
    this.scene.remove(entry.mesh);
    this.scene.remove(entry.shadow);
    this.scene.remove(entry.ring);
    this.scene.remove(entry.trailLine);
    entry.ballMat.dispose();
    entry.shadowMat.dispose();
    entry.ringMat.dispose();
    entry.trailGeo.dispose();
    entry.trailMat.dispose();
    entry.badgeEl.remove();
  }

  disposeAll() {
    for (const entry of this.peers.values()) this._disposeEntry(entry);
    this.peers.clear();
  }
}
