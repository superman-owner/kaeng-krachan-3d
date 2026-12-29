import crypto from "node:crypto";
import { Redis } from "@upstash/redis";

export const MAX_PLAYERS_PER_ROOM = 4;
export const ROOM_TTL_SEC = 7200; // 2 hours
export const STALE_PLAYER_MS = 70_000; // 70s without heartbeat/action -> pruned

const PLAYER_PALETTE = [
  { hex: "#D2FA28", int: 0xd2fa28 },
  { hex: "#38D9FF", int: 0x38d9ff },
  { hex: "#FFB838", int: 0xffb838 },
  { hex: "#FF5E8A", int: 0xff5e8a },
];

const KEY_ROOMS_SET = "kkcc:mp:rooms";
const KEY_QM_LOCK = "kkcc:mp:qm:lock";
export const QUICK_MATCH_HOLES = ["C3", "A1", "B1", "C7", "A4", "B3"];
export const keyMeta = (code) => `kkcc:mp:meta:${code}`;
export const keyPlayers = (code) => `kkcc:mp:players:${code}`;
export const keySeq = (code) => `kkcc:mp:seq:${code}`;
export const keyEvents = (code) => `kkcc:mp:ev:${code}`;

let _redis = null;

export function hasRedisConfig() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return Boolean(url && token);
}

export function getRedis() {
  if (_redis) return _redis;
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    const err = new Error("REDIS_NOT_CONFIGURED");
    err.code = "REDIS_NOT_CONFIGURED";
    throw err;
  }
  _redis = new Redis({ url, token });
  return _redis;
}

export function jsonResponse(data, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}

export function corsPreflight() {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}

export function sanitizeName(raw, fallback = "Golfer") {
  const s = String(raw || "").trim().replace(/\s+/g, " ").slice(0, 18);
  return s || fallback;
}

export function sanitizeRoomName(raw, fallback = "Room") {
  const s = String(raw || "").trim().replace(/\s+/g, " ").slice(0, 24);
  return s || fallback;
}

export function sanitizeRoomCode(raw) {
  return String(raw || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
}

export function generateRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) code += chars[bytes[i] % chars.length];
  return code;
}

export function pickQuickMatchHole() {
  const idx = crypto.randomBytes(1)[0] % QUICK_MATCH_HOLES.length;
  return QUICK_MATCH_HOLES[idx];
}

export async function acquireQuickMatchLock(token, ttlMs = 2500) {
  const redis = getRedis();
  const deadline = Date.now() + 900;
  while (Date.now() < deadline) {
    const ok = await redis.set(KEY_QM_LOCK, token, { nx: true, px: ttlMs });
    if (ok === "OK" || ok === true) return true;
    await new Promise((r) => setTimeout(r, 60));
  }
  return false;
}

export async function releaseQuickMatchLock(token) {
  try {
    const redis = getRedis();
    const cur = await redis.get(KEY_QM_LOCK);
    if (cur === token) await redis.del(KEY_QM_LOCK);
  } catch {}
}

export async function findOpenQuickMatchRoom() {
  const rooms = await listPublicRooms();
  const candidates = rooms
    .filter((r) => r.mode === "quick" && r.phase === "lobby" && r.playerCount < r.maxPlayers)
    .sort((a, b) => (a.updatedAt || 0) - (b.updatedAt || 0)); // FIFO: oldest waiting player matches first

  for (const cand of candidates) {
    const loaded = await loadRoom(cand.code, { prune: true });
    if (!loaded) continue;
    const { meta, players } = loaded;
    const cap = meta.maxPlayers || 2;
    if (meta.mode === "quick" && meta.phase === "lobby" && Object.keys(players).length > 0 && Object.keys(players).length < cap) {
      return loaded;
    }
  }
  return null;
}

export function generatePlayerId() {
  return `p_${crypto.randomBytes(6).toString("hex")}`;
}

export function createPlayerObj(id, name, slot, holeId, isHost = false) {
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
  };
}

export function recomputePlayerTotals(p) {
  const vals = Object.values(p.scores || {});
  p.holesDone = vals.length;
  p.totalDiff = vals.reduce((acc, s) => acc + (s.strokes - s.par), 0);
}

function parseMaybeJson(val) {
  if (val == null) return null;
  if (typeof val === "object") return val;
  if (typeof val === "string") {
    try { return JSON.parse(val); } catch { return null; }
  }
  return null;
}

export function serializeRoom(meta, playersMap) {
  const players = Object.values(playersMap)
    .filter(Boolean)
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
      isHost: p.id === meta.hostId,
      ready: Boolean(p.ready),
      holeId: p.holeId,
      strokes: p.strokes,
      holed: Boolean(p.holed),
      state: p.state,
      clubId: p.clubId,
      distToPinM: p.distToPinM,
      ball: p.ball,
      scores: p.scores || {},
      totalDiff: p.totalDiff || 0,
      holesDone: p.holesDone || 0,
      connected: Boolean(p.connected),
    }));

  return {
    code: meta.code,
    mode: meta.mode === "quick" ? "quick" : "custom",
    roomName: meta.roomName,
    hostId: meta.hostId,
    courseCode: meta.courseCode,
    holeId: meta.holeId,
    holeCount: meta.holeCount,
    isPublic: Boolean(meta.isPublic),
    windMph: meta.windMph,
    windAngleDeg: meta.windAngleDeg,
    phase: meta.phase,
    turnPlayerId: meta.turnPlayerId || null,
    holeSummaryOpen: Boolean(meta.holeSummaryOpen),
    maxPlayers: meta.maxPlayers || MAX_PLAYERS_PER_ROOM,
    players,
    serverTs: Date.now(),
  };
}

/**
 * Computes the next turn in fair slot order (A -> B -> C -> D -> A), skipping players who already holed out.
 * When every player in the room has holed out, sets turnPlayerId = null and holeSummaryOpen = true.
 */
export function advanceRoomTurn(meta, playersMap, afterPlayerId = null) {
  const ordered = Object.values(playersMap)
    .filter(Boolean)
    .sort((a, b) => a.slot - b.slot);

  if (ordered.length === 0) {
    meta.turnPlayerId = null;
    meta.holeSummaryOpen = false;
    return { allHoled: false, nextTurnId: null };
  }

  const remaining = ordered.filter((p) => !p.holed);
  if (remaining.length === 0) {
    meta.turnPlayerId = null;
    meta.holeSummaryOpen = true;
    return { allHoled: true, nextTurnId: null };
  }

  meta.holeSummaryOpen = false;
  if (!afterPlayerId) {
    meta.turnPlayerId = remaining[0].id;
    return { allHoled: false, nextTurnId: meta.turnPlayerId };
  }

  const curIdx = ordered.findIndex((p) => p.id === afterPlayerId);
  if (curIdx < 0) {
    meta.turnPlayerId = remaining[0].id;
    return { allHoled: false, nextTurnId: meta.turnPlayerId };
  }

  for (let step = 1; step <= ordered.length; step++) {
    const candidate = ordered[(curIdx + step) % ordered.length];
    if (candidate && !candidate.holed) {
      meta.turnPlayerId = candidate.id;
      return { allHoled: false, nextTurnId: candidate.id };
    }
  }

  meta.turnPlayerId = remaining[0].id;
  return { allHoled: false, nextTurnId: meta.turnPlayerId };
}

export function ensureValidTurn(meta, playersMap) {
  if (meta.phase !== "playing") return false;
  const cur = meta.turnPlayerId ? playersMap[meta.turnPlayerId] : null;
  if (cur && !cur.holed) return false;
  advanceRoomTurn(meta, playersMap, meta.turnPlayerId);
  return true;
}

/**
 * Load room metadata + all players in 1 Redis pipeline, lazily pruning timed-out ghost players
 * and migrating host if needed.
 */
export async function loadRoom(code, { prune = true } = {}) {
  const redis = getRedis();
  const pipe = redis.pipeline();
  pipe.get(keyMeta(code));
  pipe.hgetall(keyPlayers(code));
  const [rawMeta, rawPlayers] = await pipe.exec();

  const meta = parseMaybeJson(rawMeta);
  if (!meta) return null;

  const players = {};
  const staleIds = [];
  const now = Date.now();
  if (rawPlayers && typeof rawPlayers === "object") {
    for (const [pid, rawVal] of Object.entries(rawPlayers)) {
      const p = parseMaybeJson(rawVal);
      if (!p) continue;
      if (prune && now - (p.lastSeen || 0) > STALE_PLAYER_MS) {
        staleIds.push(pid);
      } else {
        players[pid] = p;
      }
    }
  }

  if (staleIds.length > 0) {
    const remaining = Object.values(players);
    if (remaining.length === 0) {
      await deleteRoom(code);
      return null;
    }
    const cleanPipe = redis.pipeline();
    cleanPipe.hdel(keyPlayers(code), ...staleIds);
    let metaDirty = false;
    if (!players[meta.hostId]) {
      const nextHost = remaining.sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0))[0];
      meta.hostId = nextHost.id;
      metaDirty = true;
    }
    if (ensureValidTurn(meta, players)) metaDirty = true;
    if (metaDirty) {
      meta.updatedAt = now;
      cleanPipe.set(keyMeta(code), JSON.stringify(meta), { ex: ROOM_TTL_SEC });
    }
    await cleanPipe.exec();
  }

  return { meta, players };
}

export async function deleteRoom(code) {
  const redis = getRedis();
  const pipe = redis.pipeline();
  pipe.del(keyMeta(code), keyPlayers(code), keySeq(code), keyEvents(code));
  pipe.srem(KEY_ROOMS_SET, code);
  await pipe.exec();
}

export async function registerPublicRoom(code) {
  const redis = getRedis();
  await redis.sadd(KEY_ROOMS_SET, code);
}

/**
 * Atomically append 1..N SSE events to the room's bounded Redis event log and bump sequence.
 */
export async function pushRoomEvents(code, eventsList) {
  if (!eventsList || eventsList.length === 0) return 0;
  const redis = getRedis();
  const seq = await redis.incr(keySeq(code));
  const pipe = redis.pipeline();
  for (const item of eventsList) {
    const entry = JSON.stringify({
      seq,
      event: item.event,
      excludeId: item.excludeId || null,
      data: item.data,
    });
    pipe.lpush(keyEvents(code), entry);
  }
  pipe.ltrim(keyEvents(code), 0, 59);
  pipe.expire(keySeq(code), ROOM_TTL_SEC);
  pipe.expire(keyEvents(code), ROOM_TTL_SEC);
  await pipe.exec();
  return seq;
}

export async function readRecentEvents(code, afterSeq) {
  const redis = getRedis();
  const rawList = await redis.lrange(keyEvents(code), 0, 39);
  if (!Array.isArray(rawList) || rawList.length === 0) return [];
  const parsed = [];
  for (const item of rawList) {
    const obj = parseMaybeJson(item);
    if (obj && Number(obj.seq) > afterSeq) parsed.push(obj);
  }
  // LPUSH puts newest first; reverse to deliver in strict chronological order
  parsed.reverse();
  return parsed;
}

export async function listPublicRooms() {
  const redis = getRedis();
  const codes = await redis.smembers(KEY_ROOMS_SET);
  if (!Array.isArray(codes) || codes.length === 0) return [];

  const pipe = redis.pipeline();
  for (const code of codes) {
    pipe.get(keyMeta(code));
    pipe.hgetall(keyPlayers(code));
  }
  const results = await pipe.exec();
  const now = Date.now();
  const deadCodes = [];
  const out = [];

  for (let i = 0; i < codes.length; i++) {
    const code = codes[i];
    const meta = parseMaybeJson(results[i * 2]);
    const rawPlayers = results[i * 2 + 1];
    if (!meta || !rawPlayers || typeof rawPlayers !== "object") {
      deadCodes.push(code);
      continue;
    }
    const activePlayers = Object.values(rawPlayers)
      .map(parseMaybeJson)
      .filter((p) => p && now - (p.lastSeen || 0) <= STALE_PLAYER_MS);

    if (activePlayers.length === 0) {
      deadCodes.push(code);
      continue;
    }
    if (!meta.isPublic) continue;

    const host = activePlayers.find((p) => p.id === meta.hostId) || activePlayers[0];
    out.push({
      code: meta.code,
      mode: meta.mode === "quick" ? "quick" : "custom",
      roomName: meta.roomName,
      hostName: host?.name || "Host",
      courseCode: meta.courseCode,
      holeId: meta.holeId,
      holeCount: meta.holeCount,
      playerCount: activePlayers.length,
      maxPlayers: meta.maxPlayers || MAX_PLAYERS_PER_ROOM,
      phase: meta.phase,
      windMph: meta.windMph,
      updatedAt: meta.updatedAt || meta.createdAt || now,
    });
  }

  if (deadCodes.length > 0) {
    await redis.srem(KEY_ROOMS_SET, ...deadCodes);
  }

  out.sort((a, b) => {
    const aFull = a.playerCount >= a.maxPlayers ? 1 : 0;
    const bFull = b.playerCount >= b.maxPlayers ? 1 : 0;
    if (aFull !== bFull) return aFull - bFull;
    const aWait = a.phase === "lobby" ? 0 : 1;
    const bWait = b.phase === "lobby" ? 0 : 1;
    if (aWait !== bWait) return aWait - bWait;
    return b.updatedAt - a.updatedAt;
  });

  return out;
}

export function allocSlot(playersMap, maxPlayers = MAX_PLAYERS_PER_ROOM) {
  const used = new Set(Object.values(playersMap).map((p) => p.slot));
  for (let i = 0; i < maxPlayers; i++) {
    if (!used.has(i)) return i;
  }
  return 0;
}
