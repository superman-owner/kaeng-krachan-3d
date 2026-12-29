import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";

const ROOT = process.cwd();
const PUBLIC_DIR = path.join(ROOT, "public");
const VENDOR_DIR = path.join(ROOT, "vendor");
const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || "0.0.0.0";

const MAX_PLAYERS_PER_ROOM = 4;
const ROOM_IDLE_TTL_MS = 2 * 60 * 60 * 1000;
const DISCONNECT_GRACE_MS = 8000;

const PLAYER_PALETTE = [
  { hex: "#D2FA28", int: 0xd2fa28, label: "Volt" },
  { hex: "#38D9FF", int: 0x38d9ff, label: "Cyan" },
  { hex: "#FFB838", int: 0xffb838, label: "Amber" },
  { hex: "#FF5E8A", int: 0xff5e8a, label: "Coral" },
];

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ico": "image/x-icon",
};

// In-memory active rooms: code -> room
const rooms = new Map();

function generateRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // No 0/O/1/I ambiguity
  for (let tries = 0; tries < 40; tries++) {
    let code = "";
    const bytes = crypto.randomBytes(6);
    for (let i = 0; i < 6; i++) code += chars[bytes[i] % chars.length];
    if (!rooms.has(code)) return code;
  }
  return `K${Date.now().toString(36).slice(-5).toUpperCase()}`;
}

function generatePlayerId() {
  return `p_${crypto.randomBytes(6).toString("hex")}`;
}

function sanitizeName(raw, fallback = "Golfer") {
  const s = String(raw || "").trim().replace(/\s+/g, " ").slice(0, 18);
  return s || fallback;
}

function sanitizeRoomCode(raw) {
  return String(raw || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
}

function allocSlot(room) {
  const used = new Set([...room.players.values()].map((p) => p.slot));
  const cap = room.maxPlayers || MAX_PLAYERS_PER_ROOM;
  for (let i = 0; i < cap; i++) {
    if (!used.has(i)) return i;
  }
  return 0;
}

function serializeRoom(room) {
  const players = [...room.players.values()]
    .sort((a, b) => {
      if (a.holesDone !== b.holesDone && a.holesDone > 0 && b.holesDone > 0) {
        if (a.totalDiff !== b.totalDiff) return a.totalDiff - b.totalDiff;
      }
      return a.slot - b.slot;
    })
    .map((p) => ({
      id: p.id,
      name: p.name,
      slot: p.slot,
      colorHex: p.colorHex,
      colorInt: p.colorInt,
      isHost: p.id === room.hostId,
      ready: Boolean(p.ready),
      holeId: p.holeId,
      strokes: p.strokes,
      holed: p.holed,
      state: p.state,
      clubId: p.clubId,
      distToPinM: p.distToPinM,
      ball: p.ball,
      scores: p.scores,
      totalDiff: p.totalDiff,
      holesDone: p.holesDone,
      connected: p.connected,
    }));

  return {
    code: room.code,
    mode: room.mode === "quick" ? "quick" : "custom",
    roomName: room.roomName,
    hostId: room.hostId,
    courseCode: room.courseCode,
    holeId: room.holeId,
    holeCount: room.holeCount,
    isPublic: room.isPublic,
    windMph: room.windMph,
    windAngleDeg: room.windAngleDeg,
    phase: room.phase,
    turnPlayerId: room.turnPlayerId || null,
    holeSummaryOpen: Boolean(room.holeSummaryOpen),
    maxPlayers: room.maxPlayers,
    players,
    serverTs: Date.now(),
  };
}

function advanceLocalTurn(room, afterPlayerId = null) {
  const ordered = [...room.players.values()].sort((a, b) => a.slot - b.slot);
  if (ordered.length === 0) {
    room.turnPlayerId = null;
    room.holeSummaryOpen = false;
    return { allHoled: false, nextTurnId: null };
  }
  const remaining = ordered.filter((p) => !p.holed);
  if (remaining.length === 0) {
    room.turnPlayerId = null;
    room.holeSummaryOpen = true;
    return { allHoled: true, nextTurnId: null };
  }
  room.holeSummaryOpen = false;
  if (!afterPlayerId) {
    room.turnPlayerId = remaining[0].id;
    return { allHoled: false, nextTurnId: room.turnPlayerId };
  }
  const curIdx = ordered.findIndex((p) => p.id === afterPlayerId);
  if (curIdx < 0) {
    room.turnPlayerId = remaining[0].id;
    return { allHoled: false, nextTurnId: room.turnPlayerId };
  }
  for (let step = 1; step <= ordered.length; step++) {
    const cand = ordered[(curIdx + step) % ordered.length];
    if (cand && !cand.holed) {
      room.turnPlayerId = cand.id;
      return { allHoled: false, nextTurnId: cand.id };
    }
  }
  room.turnPlayerId = remaining[0].id;
  return { allHoled: false, nextTurnId: room.turnPlayerId };
}

function ensureLocalTurn(room) {
  if (room.phase !== "playing") return;
  const cur = room.turnPlayerId ? room.players.get(room.turnPlayerId) : null;
  if (cur && !cur.holed) return;
  advanceLocalTurn(room, room.turnPlayerId);
}

function sendSse(res, eventName, data) {
  try {
    res.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
  } catch {
    // Socket closed; cleanup handled by res.on("close")
  }
}

function broadcast(room, eventName, data, excludePlayerId = null) {
  const payload = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const [pid, clientSet] of room.clients.entries()) {
    if (excludePlayerId && pid === excludePlayerId) continue;
    for (const res of clientSet) {
      try {
        res.write(payload);
      } catch {
        clientSet.delete(res);
      }
    }
  }
}

function broadcastRoomState(room) {
  room.updatedAt = Date.now();
  broadcast(room, "room_state", serializeRoom(room));
}

function removePlayerFromRoom(room, playerId, reason = "left") {
  const p = room.players.get(playerId);
  if (!p) return;
  if (p.disconnectTimer) {
    clearTimeout(p.disconnectTimer);
    p.disconnectTimer = null;
  }
  const oldName = p.name;
  room.players.delete(playerId);
  const clientSet = room.clients.get(playerId);
  if (clientSet) {
    for (const res of clientSet) {
      try { res.end(); } catch {}
    }
    room.clients.delete(playerId);
  }

  if (room.players.size === 0) {
    rooms.delete(room.code);
    return;
  }

  // Host migration: promote oldest remaining player
  if (room.hostId === playerId) {
    const nextHost = [...room.players.values()].sort((a, b) => a.joinedAt - b.joinedAt)[0];
    if (nextHost) room.hostId = nextHost.id;
  }
  ensureLocalTurn(room);

  broadcast(room, "player_event", {
    kind: "leave",
    playerId,
    name: oldName,
    reason,
    ts: Date.now(),
  });
  if (room.holeSummaryOpen) broadcast(room, "hole_complete", { holeId: room.holeId, ts: Date.now() });
  broadcastRoomState(room);
}

function createPlayerObj(id, name, slot, holeId, isHost = false) {
  const pal = PLAYER_PALETTE[slot % PLAYER_PALETTE.length];
  return {
    id,
    name,
    slot,
    colorHex: pal.hex,
    colorInt: pal.int,
    ready: Boolean(isHost),
    holeId,
    strokes: 0,
    holed: false,
    state: "ready",
    clubId: "dr",
    distToPinM: null,
    ball: null,
    scores: {},
    totalDiff: 0,
    holesDone: 0,
    connected: true,
    joinedAt: Date.now(),
    lastSeen: Date.now(),
    disconnectTimer: null,
  };
}

function recomputePlayerTotals(p) {
  const vals = Object.values(p.scores);
  p.holesDone = vals.length;
  p.totalDiff = vals.reduce((acc, s) => acc + (s.strokes - s.par), 0);
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*",
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error("BODY_TOO_LARGE"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const txt = Buffer.concat(chunks).toString("utf8").trim();
        resolve(txt ? JSON.parse(txt) : {});
      } catch {
        reject(new Error("INVALID_JSON"));
      }
    });
    req.on("error", reject);
  });
}

function getLanUrls() {
  const urls = [];
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const ni of list || []) {
      if (ni.family === "IPv4" && !ni.internal) {
        urls.push(`http://${ni.address}:${PORT}`);
      }
    }
  }
  return urls;
}

// Heartbeat & idle room garbage collection
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    if (now - room.updatedAt > ROOM_IDLE_TTL_MS) {
      for (const clientSet of room.clients.values()) {
        for (const res of clientSet) {
          try { res.end(); } catch {}
        }
      }
      rooms.delete(code);
      continue;
    }
    broadcast(room, "ping", { ts: now });
  }
}, 15_000).unref();

async function handleApi(req, res, url) {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    });
    res.end();
    return;
  }

  // Health & LAN discovery
  if (req.method === "GET" && url.pathname === "/api/mp/health") {
    let activePlayers = 0;
    for (const r of rooms.values()) activePlayers += r.players.size;
    sendJson(res, 200, {
      ok: true,
      mode: "local-realtime-sse",
      activeRooms: rooms.size,
      activePlayers,
      lanUrls: getLanUrls(),
      ts: Date.now(),
    });
    return;
  }

  // Public Live Server / Room Browser List (100% real active rooms, zero mock bots!)
  if (req.method === "GET" && url.pathname === "/api/mp/rooms") {
    const list = [];
    for (const r of rooms.values()) {
      if (!r.isPublic) continue;
      if (r.players.size === 0) continue;
      const host = r.players.get(r.hostId);
      list.push({
        code: r.code,
        mode: r.mode === "quick" ? "quick" : "custom",
        roomName: r.roomName,
        hostName: host?.name || "Host",
        courseCode: r.courseCode,
        holeId: r.holeId,
        holeCount: r.holeCount,
        playerCount: r.players.size,
        maxPlayers: r.maxPlayers,
        phase: r.phase,
        windMph: r.windMph,
        updatedAt: r.updatedAt,
      });
    }
    list.sort((a, b) => {
      // Waiting rooms with open slots first, newest first
      const aFull = a.playerCount >= a.maxPlayers ? 1 : 0;
      const bFull = b.playerCount >= b.maxPlayers ? 1 : 0;
      if (aFull !== bFull) return aFull - bFull;
      const aWait = a.phase === "lobby" ? 0 : 1;
      const bWait = b.phase === "lobby" ? 0 : 1;
      if (aWait !== bWait) return aWait - bWait;
      return b.updatedAt - a.updatedAt;
    });
    sendJson(res, 200, { ok: true, rooms: list, ts: Date.now() });
    return;
  }

  // Create new room
  if (req.method === "POST" && url.pathname === "/api/mp/create") {
    let body;
    try { body = await readJsonBody(req); } catch { sendJson(res, 400, { ok: false, error: "INVALID_JSON" }); return; }

    const code = generateRoomCode();
    const playerId = generatePlayerId();
    const courseCode = ["C", "A", "B", "ALL"].includes(body.courseCode) ? body.courseCode : "C";
    const defaultHole = courseCode === "A" ? "A1" : courseCode === "B" ? "B1" : courseCode === "C" ? "C1" : "C3";
    const holeId = typeof body.holeId === "string" && /^[CAB][1-9]$/.test(body.holeId) ? body.holeId : defaultHole;
    const holeCount = [3, 9, 18, 27].includes(Number(body.holeCount)) ? Number(body.holeCount) : 9;
    const maxPlayers = Math.max(2, Math.min(MAX_PLAYERS_PER_ROOM, Number(body.maxPlayers) || MAX_PLAYERS_PER_ROOM));
    const isPublic = body.isPublic !== false;
    const windMph = Number.isFinite(Number(body.windMph)) ? Math.max(0, Math.min(45, Number(body.windMph))) : 0;
    const windAngleDeg = Number.isFinite(Number(body.windAngleDeg)) ? ((Number(body.windAngleDeg) % 360) + 360) % 360 : 0;
    const name = sanitizeName(body.name, "Host");
    const roomName = sanitizeName(body.roomName, `${name}'s Room`).slice(0, 24);

    const room = {
      code,
      mode: "custom",
      roomName,
      hostId: playerId,
      courseCode,
      holeId,
      holeCount,
      maxPlayers,
      isPublic,
      windMph,
      windAngleDeg,
      phase: "lobby",
      turnPlayerId: playerId,
      holeSummaryOpen: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      players: new Map(),
      clients: new Map(),
    };
    const hostPlayer = createPlayerObj(playerId, name, 0, holeId, true);
    if (body.ball && Number.isFinite(body.ball.x) && Number.isFinite(body.ball.z)) {
      hostPlayer.ball = {
        x: Number(body.ball.x),
        y: Number(body.ball.y || 0),
        z: Number(body.ball.z),
      };
    }
    room.players.set(playerId, hostPlayer);
    rooms.set(code, room);
    console.log(`[mp] CREATE ${code} "${roomName}" host="${name}" course=${courseCode} hole=${holeId} (${holeCount}H, max=${maxPlayers}, pub=${isPublic})`);

    sendJson(res, 200, {
      ok: true,
      roomCode: code,
      playerId,
      room: serializeRoom(room),
    });
    return;
  }

  // Quick Match 1v1 3-Hole Matchmaking (FIFO join + auto-start or open waiting queue)
  if (req.method === "POST" && url.pathname === "/api/mp/quick-match") {
    let body;
    try { body = await readJsonBody(req); } catch { sendJson(res, 400, { ok: false, error: "INVALID_JSON" }); return; }

    const name = sanitizeName(body.name, "Golfer");
    const windMph = Number.isFinite(Number(body.windMph)) ? Math.max(0, Math.min(45, Number(body.windMph))) : 0;
    const windAngleDeg = Number.isFinite(Number(body.windAngleDeg)) ? ((Number(body.windAngleDeg) % 360) + 360) % 360 : 0;

    const waiting = [...rooms.values()]
      .filter((r) => r.mode === "quick" && r.phase === "lobby" && r.players.size > 0 && r.players.size < (r.maxPlayers || 2))
      .sort((a, b) => a.createdAt - b.createdAt)[0];

    if (waiting) {
      const playerId = generatePlayerId();
      const slot = allocSlot(waiting);
      const joiner = createPlayerObj(playerId, name, slot, waiting.holeId, false);
      waiting.players.set(playerId, joiner);
      waiting.phase = "playing";
      waiting.holeSummaryOpen = false;
      for (const pl of waiting.players.values()) {
        pl.holeId = waiting.holeId;
        pl.ready = true;
        pl.strokes = 0;
        pl.holed = false;
        pl.ball = null;
        pl.distToPinM = null;
        pl.state = "aiming";
      }
      advanceLocalTurn(waiting, null);
      broadcast(waiting, "player_event", { kind: "join", playerId, name: joiner.name, colorHex: joiner.colorHex, ts: Date.now() }, playerId);
      broadcast(waiting, "start_play", {
        holeId: waiting.holeId,
        windMph: waiting.windMph,
        windAngleDeg: waiting.windAngleDeg,
        turnPlayerId: waiting.turnPlayerId,
        by: "Quick Match",
        ts: Date.now(),
      });
      broadcastRoomState(waiting);
      sendJson(res, 200, { ok: true, matched: true, roomCode: waiting.code, playerId, room: serializeRoom(waiting) });
      return;
    }

    const qmHoles = ["C3", "A1", "B1", "C7", "A4", "B3"];
    const holeId = typeof body.holeId === "string" && /^[CAB][1-9]$/.test(body.holeId)
      ? body.holeId
      : qmHoles[Math.floor(Math.random() * qmHoles.length)];
    const code = generateRoomCode();
    const playerId = generatePlayerId();
    const room = {
      code,
      mode: "quick",
      roomName: `Quick Match · ${holeId}`,
      hostId: playerId,
      courseCode: holeId[0],
      holeId,
      holeCount: 3,
      maxPlayers: 2,
      isPublic: true,
      windMph,
      windAngleDeg,
      phase: "lobby",
      turnPlayerId: playerId,
      holeSummaryOpen: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      players: new Map(),
      clients: new Map(),
    };
    const hostPlayer = createPlayerObj(playerId, name, 0, holeId, true);
    room.players.set(playerId, hostPlayer);
    rooms.set(code, room);
    sendJson(res, 200, { ok: true, matched: false, roomCode: code, playerId, room: serializeRoom(room) });
    return;
  }

  // Join existing room
  if (req.method === "POST" && url.pathname === "/api/mp/join") {
    let body;
    try { body = await readJsonBody(req); } catch { sendJson(res, 400, { ok: false, error: "INVALID_JSON" }); return; }

    const code = sanitizeRoomCode(body.code);
    const room = rooms.get(code);
    if (!room) {
      sendJson(res, 404, { ok: false, error: "ROOM_NOT_FOUND" });
      return;
    }
    if (room.players.size >= (room.maxPlayers || MAX_PLAYERS_PER_ROOM)) {
      sendJson(res, 409, { ok: false, error: "ROOM_FULL" });
      return;
    }

    const playerId = generatePlayerId();
    const slot = allocSlot(room);
    const name = sanitizeName(body.name, `Player ${slot + 1}`);
    const player = createPlayerObj(playerId, name, slot, room.holeId, false);
    if (room.phase === "playing") {
      if (room.holeSummaryOpen) {
        player.holed = true;
        player.state = "ready";
        player.strokes = 0;
      } else {
        player.state = "aiming";
      }
    }
    room.players.set(playerId, player);
    const autoStartQuick = room.mode === "quick" && room.phase === "lobby" && room.players.size >= (room.maxPlayers || 2);
    if (autoStartQuick) {
      room.phase = "playing";
      room.holeSummaryOpen = false;
      for (const pl of room.players.values()) {
        pl.holeId = room.holeId;
        pl.ready = true;
        pl.strokes = 0;
        pl.holed = false;
        pl.ball = null;
        pl.distToPinM = null;
        pl.state = "aiming";
      }
      advanceLocalTurn(room, null);
    } else if (room.phase === "playing" && !room.holeSummaryOpen) {
      ensureLocalTurn(room);
    }
    console.log(`[mp] JOIN ${code} player="${name}" (${room.players.size}/${room.maxPlayers})`);

    broadcast(room, "player_event", {
      kind: "join",
      playerId,
      name: player.name,
      colorHex: player.colorHex,
      ts: Date.now(),
    }, playerId);
    if (autoStartQuick) {
      broadcast(room, "start_play", {
        holeId: room.holeId,
        windMph: room.windMph,
        windAngleDeg: room.windAngleDeg,
        turnPlayerId: room.turnPlayerId,
        by: "Quick Match",
        ts: Date.now(),
      });
    }
    broadcastRoomState(room);

    sendJson(res, 200, {
      ok: true,
      matched: autoStartQuick,
      roomCode: code,
      playerId,
      room: serializeRoom(room),
    });
    return;
  }

  // Lightweight room state snapshot (fallback resync for strict mobile/LINE WebView proxies)
  if (req.method === "GET" && url.pathname === "/api/mp/room") {
    const code = sanitizeRoomCode(url.searchParams.get("code") || url.searchParams.get("room"));
    const playerId = String(url.searchParams.get("pid") || "");
    const room = rooms.get(code);
    if (!room) {
      sendJson(res, 404, { ok: false, error: "ROOM_NOT_FOUND" });
      return;
    }
    if (playerId && room.players.has(playerId)) {
      const pl = room.players.get(playerId);
      pl.lastSeen = Date.now();
      if (!pl.connected) {
        pl.connected = true;
        if (pl.disconnectTimer) { clearTimeout(pl.disconnectTimer); pl.disconnectTimer = null; }
      }
    }
    sendJson(res, 200, { ok: true, room: serializeRoom(room) });
    return;
  }

  // SSE Live Stream
  if (req.method === "GET" && url.pathname === "/api/mp/stream") {
    const code = sanitizeRoomCode(url.searchParams.get("room"));
    const playerId = String(url.searchParams.get("pid") || "");
    const room = rooms.get(code);
    if (!room || !room.players.has(playerId)) {
      sendJson(res, 404, { ok: false, error: "SESSION_NOT_FOUND" });
      return;
    }

    const player = room.players.get(playerId);
    if (player.disconnectTimer) {
      clearTimeout(player.disconnectTimer);
      player.disconnectTimer = null;
    }
    player.connected = true;
    player.lastSeen = Date.now();

    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no",
      "Access-Control-Allow-Origin": "*",
    });
    res.flushHeaders?.();

    let set = room.clients.get(playerId);
    if (!set) {
      set = new Set();
      room.clients.set(playerId, set);
    }
    set.add(res);

    try { res.write(": stream-open\n\n"); } catch {}
    sendSse(res, "room_state", serializeRoom(room));

    req.on("close", () => {
      const cSet = room.clients.get(playerId);
      if (cSet) {
        cSet.delete(res);
        if (cSet.size === 0) room.clients.delete(playerId);
      }
      const stillActive = room.clients.get(playerId)?.size > 0;
      if (!stillActive && room.players.has(playerId)) {
        const pl = room.players.get(playerId);
        pl.connected = false;
        broadcastRoomState(room);
        pl.disconnectTimer = setTimeout(() => {
          if (rooms.has(code) && room.players.has(playerId) && !room.players.get(playerId).connected) {
            removePlayerFromRoom(room, playerId, "disconnected");
          }
        }, DISCONNECT_GRACE_MS);
      }
    });
    return;
  }

  // Real-time game actions
  if (req.method === "POST" && url.pathname === "/api/mp/action") {
    let body;
    try { body = await readJsonBody(req); } catch { sendJson(res, 400, { ok: false, error: "INVALID_JSON" }); return; }

    const code = sanitizeRoomCode(body.code);
    const playerId = String(body.playerId || "");
    const type = String(body.type || "");
    const payload = body.payload && typeof body.payload === "object" ? body.payload : {};

    const room = rooms.get(code);
    if (!room) {
      sendJson(res, 404, { ok: false, error: "ROOM_NOT_FOUND" });
      return;
    }
    const player = room.players.get(playerId);
    if (!player) {
      sendJson(res, 404, { ok: false, error: "PLAYER_NOT_FOUND" });
      return;
    }

    player.lastSeen = Date.now();
    room.updatedAt = Date.now();

    switch (type) {
      case "leave": {
        removePlayerFromRoom(room, playerId, "left");
        sendJson(res, 200, { ok: true });
        return;
      }

      case "rename": {
        player.name = sanitizeName(payload.name, player.name);
        broadcastRoomState(room);
        sendJson(res, 200, { ok: true });
        return;
      }

      case "toggle_ready": {
        player.ready = typeof payload.ready === "boolean" ? payload.ready : !player.ready;
        console.log(`[mp] READY ${code} player="${player.name}" ready=${player.ready}`);
        broadcast(room, "player_event", {
          kind: "ready",
          playerId,
          name: player.name,
          ready: player.ready,
          colorHex: player.colorHex,
          ts: Date.now(),
        }, playerId);
        broadcastRoomState(room);
        sendJson(res, 200, { ok: true, ready: player.ready });
        return;
      }

      case "start_play": {
        if (room.hostId === playerId) {
          room.phase = "playing";
          room.holeSummaryOpen = false;
          if (typeof payload.holeId === "string" && /^[CAB][1-9]$/.test(payload.holeId)) {
            room.holeId = payload.holeId;
          }
          for (const pl of room.players.values()) {
            pl.holeId = room.holeId;
            pl.ready = true;
            pl.strokes = 0;
            pl.holed = false;
            pl.ball = null;
            pl.distToPinM = null;
            pl.state = "aiming";
          }
          advanceLocalTurn(room, null);
          console.log(`[mp] START ${code} hole=${room.holeId} players=${room.players.size} turn=${room.turnPlayerId}`);
          broadcast(room, "start_play", {
            holeId: room.holeId,
            windMph: room.windMph,
            windAngleDeg: room.windAngleDeg,
            turnPlayerId: room.turnPlayerId,
            by: player.name,
            ts: Date.now(),
          });
          broadcastRoomState(room);
        } else {
          player.state = "aiming";
          ensureLocalTurn(room);
          broadcastRoomState(room);
        }
        sendJson(res, 200, { ok: true });
        return;
      }

      case "change_hole": {
        if (room.hostId !== playerId) {
          sendJson(res, 403, { ok: false, error: "HOST_ONLY" });
          return;
        }
        const nextHoleId = typeof payload.holeId === "string" && /^[CAB][1-9]$/.test(payload.holeId) ? payload.holeId : room.holeId;
        room.holeId = nextHoleId;
        room.courseCode = nextHoleId[0];
        room.holeSummaryOpen = false;
        if (Number.isFinite(Number(payload.windMph))) room.windMph = Math.max(0, Math.min(45, Number(payload.windMph)));
        if (Number.isFinite(Number(payload.windAngleDeg))) room.windAngleDeg = ((Number(payload.windAngleDeg) % 360) + 360) % 360;
        const targetMode = payload.targetMode === "sling" ? "sling" : "drone";
        if (targetMode === "sling") room.phase = "playing";
        for (const pl of room.players.values()) {
          pl.holeId = nextHoleId;
          pl.strokes = 0;
          pl.holed = false;
          pl.state = targetMode === "sling" ? "aiming" : "ready";
          pl.ball = null;
          pl.distToPinM = null;
        }
        advanceLocalTurn(room, null);
        broadcast(room, "hole_sync", {
          holeId: nextHoleId,
          windMph: room.windMph,
          windAngleDeg: room.windAngleDeg,
          turnPlayerId: room.turnPlayerId,
          targetMode,
          by: player.name,
          ts: Date.now(),
        });
        broadcastRoomState(room);
        sendJson(res, 200, { ok: true });
        return;
      }

      case "sync_wind": {
        if (room.hostId === playerId && Number.isFinite(Number(payload.windMph))) {
          room.windMph = Math.max(0, Math.min(45, Number(payload.windMph)));
          room.windAngleDeg = ((Number(payload.windAngleDeg || 0) % 360) + 360) % 360;
          broadcastRoomState(room);
        }
        sendJson(res, 200, { ok: true });
        return;
      }

      case "shot_start": {
        if (room.phase === "playing" && room.turnPlayerId && room.turnPlayerId !== playerId) {
          sendJson(res, 409, { ok: false, error: "NOT_YOUR_TURN", turnPlayerId: room.turnPlayerId });
          return;
        }
        player.holeId = typeof payload.holeId === "string" ? payload.holeId : room.holeId;
        player.strokes = Math.max(1, Number(payload.strokes) || player.strokes + 1);
        player.holed = false;
        player.state = "flight";
        player.clubId = String(payload.clubId || "dr").slice(0, 8);
        if (payload.ball && Number.isFinite(payload.ball.x) && Number.isFinite(payload.ball.z)) {
          player.ball = {
            x: Number(payload.ball.x),
            y: Number(payload.ball.y || 0),
            z: Number(payload.ball.z),
          };
        }
        let launch = null;
        if (payload.launch && typeof payload.launch === "object") {
          const L = payload.launch;
          if (Number.isFinite(Number(L.x)) && Number.isFinite(Number(L.z)) && Number.isFinite(Number(L.yaw)) && Number.isFinite(Number(L.power))) {
            launch = {
              x: Number(L.x),
              y: Number(L.y || 0),
              z: Number(L.z),
              clubId: String(L.clubId || player.clubId).slice(0, 8),
              yaw: Number(L.yaw),
              power: Number(L.power),
              curl: Number(L.curl || 0),
              err: Number(L.err || 0),
              lie: String(L.lie || "fairway").slice(0, 16),
              isPerfect: Boolean(L.isPerfect),
              spin: Number(L.spin || 0),
              puttSpd: L.puttSpd == null ? null : Number(L.puttSpd),
              windMph: Number.isFinite(Number(L.windMph)) ? Number(L.windMph) : (room.windMph || 0),
              windDeg: Number.isFinite(Number(L.windDeg)) ? Number(L.windDeg) : (room.windAngleDeg || 0),
            };
          }
        }
        broadcast(room, "shot_start", {
          playerId,
          name: player.name,
          colorHex: player.colorHex,
          holeId: player.holeId,
          strokes: player.strokes,
          clubId: player.clubId,
          clubName: String(payload.clubName || "").slice(0, 16),
          ball: player.ball,
          launch,
          ts: Date.now(),
        }, playerId);
        broadcastRoomState(room);
        sendJson(res, 200, { ok: true });
        return;
      }

      case "ball_pos": {
        if (payload.state === "flight" && player.state !== "flight") {
          sendJson(res, 200, { ok: true, ignored: "stale_flight" });
          return;
        }
        if (Number.isFinite(payload.x) && Number.isFinite(payload.z)) {
          player.ball = {
            x: Number(payload.x),
            y: Number(payload.y || 0),
            z: Number(payload.z),
          };
          if (Number.isFinite(payload.distToPinM)) player.distToPinM = Number(payload.distToPinM);
          if (typeof payload.state === "string") player.state = payload.state;
          broadcast(room, "ball_pos", {
            playerId,
            holeId: typeof payload.holeId === "string" ? payload.holeId : player.holeId,
            x: player.ball.x,
            y: player.ball.y,
            z: player.ball.z,
            distToPinM: player.distToPinM,
            state: player.state,
            ts: Date.now(),
          }, playerId);
        }
        sendJson(res, 200, { ok: true });
        return;
      }

      case "shot_settled": {
        player.state = "aiming";
        if (Number.isFinite(payload.strokes)) player.strokes = Number(payload.strokes);
        if (Number.isFinite(payload.distToPinM)) player.distToPinM = Number(payload.distToPinM);
        if (payload.ball && Number.isFinite(payload.ball.x) && Number.isFinite(payload.ball.z)) {
          player.ball = {
            x: Number(payload.ball.x),
            y: Number(payload.ball.y || 0),
            z: Number(payload.ball.z),
          };
        }
        const turnRes = advanceLocalTurn(room, playerId);
        const nextP = turnRes.nextTurnId ? room.players.get(turnRes.nextTurnId) : null;
        broadcast(room, "ball_pos", {
          playerId,
          holeId: player.holeId,
          x: player.ball?.x ?? 0,
          y: player.ball?.y ?? 0,
          z: player.ball?.z ?? 0,
          distToPinM: player.distToPinM,
          state: "aiming",
          settled: true,
          ts: Date.now(),
        }, playerId);
        if (nextP) {
          broadcast(room, "turn_change", { turnPlayerId: nextP.id, name: nextP.name, colorHex: nextP.colorHex, strokes: nextP.strokes, ts: Date.now() });
        }
        broadcastRoomState(room);
        sendJson(res, 200, { ok: true, turnPlayerId: room.turnPlayerId });
        return;
      }

      case "water": {
        player.state = "aiming";
        player.strokes = Number(payload.strokes) || player.strokes + 1;
        if (payload.ball && Number.isFinite(payload.ball.x) && Number.isFinite(payload.ball.z)) {
          player.ball = {
            x: Number(payload.ball.x),
            y: Number(payload.ball.y || 0),
            z: Number(payload.ball.z),
          };
        }
        const turnRes = advanceLocalTurn(room, playerId);
        const nextP = turnRes.nextTurnId ? room.players.get(turnRes.nextTurnId) : null;
        broadcast(room, "player_event", {
          kind: "water",
          playerId,
          name: player.name,
          colorHex: player.colorHex,
          strokes: player.strokes,
          ts: Date.now(),
        }, playerId);
        if (nextP) {
          broadcast(room, "turn_change", { turnPlayerId: nextP.id, name: nextP.name, colorHex: nextP.colorHex, strokes: nextP.strokes, ts: Date.now() });
        }
        broadcastRoomState(room);
        sendJson(res, 200, { ok: true, turnPlayerId: room.turnPlayerId });
        return;
      }

      case "holed": {
        const holeId = typeof payload.holeId === "string" ? payload.holeId : room.holeId;
        const strokes = Math.max(1, Number(payload.strokes) || player.strokes || 1);
        const par = Math.max(3, Math.min(5, Number(payload.par) || 4));
        player.holeId = holeId;
        player.strokes = strokes;
        player.holed = true;
        player.state = "holed";
        player.distToPinM = 0;
        if (payload.ball && Number.isFinite(payload.ball.x) && Number.isFinite(payload.ball.z)) {
          player.ball = {
            x: Number(payload.ball.x),
            y: Number(payload.ball.y || 0),
            z: Number(payload.ball.z),
          };
        }
        player.scores[holeId] = { strokes, par };
        recomputePlayerTotals(player);
        const turnRes = advanceLocalTurn(room, playerId);

        broadcast(room, "player_event", {
          kind: "holed",
          playerId,
          name: player.name,
          colorHex: player.colorHex,
          holeId,
          strokes,
          par,
          badge: String(payload.badge || "").slice(0, 24),
          ts: Date.now(),
        }, playerId);
        if (turnRes.allHoled) {
          broadcast(room, "hole_complete", { holeId, ts: Date.now() });
        } else if (turnRes.nextTurnId && room.players.has(turnRes.nextTurnId)) {
          const nextP = room.players.get(turnRes.nextTurnId);
          broadcast(room, "turn_change", { turnPlayerId: nextP.id, name: nextP.name, colorHex: nextP.colorHex, strokes: nextP.strokes, ts: Date.now() });
        }
        broadcastRoomState(room);
        sendJson(res, 200, { ok: true, allHoled: turnRes.allHoled, turnPlayerId: room.turnPlayerId });
        return;
      }

      case "reset_hole": {
        player.strokes = 0;
        player.holed = false;
        player.state = "aiming";
        player.distToPinM = null;
        if (payload.ball && Number.isFinite(payload.ball.x) && Number.isFinite(payload.ball.z)) {
          player.ball = {
            x: Number(payload.ball.x),
            y: Number(payload.ball.y || 0),
            z: Number(payload.ball.z),
          };
        }
        broadcastRoomState(room);
        sendJson(res, 200, { ok: true });
        return;
      }

      default:
        sendJson(res, 400, { ok: false, error: "UNKNOWN_ACTION" });
        return;
    }
  }

  sendJson(res, 404, { ok: false, error: "API_NOT_FOUND" });
}

function serveStatic(req, res, url) {
  let reqPath = decodeURIComponent(url.pathname);
  if (reqPath === "/") reqPath = "/index.html";

  let baseDir = PUBLIC_DIR;
  let relPath = reqPath.replace(/^\/+/, "");
  if (relPath.startsWith("vendor/")) {
    baseDir = VENDOR_DIR;
    relPath = relPath.slice("vendor/".length);
  }

  const fullPath = path.resolve(baseDir, relPath);
  if (!fullPath.startsWith(baseDir)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.stat(fullPath, (err, st) => {
    if (err || !st.isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not Found");
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    const mime = MIME_TYPES[ext] || "application/octet-stream";
    const isVendor = baseDir === VENDOR_DIR;
    res.writeHead(200, {
      "Content-Type": mime,
      "Content-Length": st.size,
      "Cache-Control": isVendor ? "public, max-age=86400" : "no-store",
    });
    fs.createReadStream(fullPath).pipe(res);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  if (url.pathname.startsWith("/api/mp/")) {
    handleApi(req, res, url).catch((err) => {
      console.error("[mp-api] error:", err);
      if (!res.headersSent) sendJson(res, 500, { ok: false, error: "INTERNAL_ERROR" });
    });
    return;
  }
  serveStatic(req, res, url);
});

server.listen(PORT, HOST, () => {
  console.log(`[kkcc-mp] Local 3D Golf + Real-Time Multiplayer Server running:`);
  console.log(`  Local: http://127.0.0.1:${PORT}`);
  for (const lan of getLanUrls()) {
    console.log(`  LAN:   ${lan}`);
  }
});
