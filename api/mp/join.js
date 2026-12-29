import { metric } from "@vercel/functions";
import {
  MAX_PLAYERS_PER_ROOM,
  ROOM_TTL_SEC,
  advanceRoomTurn,
  allocSlot,
  corsPreflight,
  createPlayerObj,
  ensureValidTurn,
  generatePlayerId,
  getRedis,
  hasRedisConfig,
  jsonResponse,
  keyMeta,
  keyPlayers,
  loadRoom,
  pushRoomEvents,
  sanitizeName,
  sanitizeRoomCode,
  serializeRoom,
} from "../../lib/mp-store.js";

export async function OPTIONS() {
  return corsPreflight();
}

export async function POST(request) {
  const startedAt = performance.now();
  let outcome = "success";
  if (!hasRedisConfig()) {
    return jsonResponse({ ok: false, error: "REDIS_NOT_CONFIGURED" }, 503);
  }
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      outcome = "bad_request";
      return jsonResponse({ ok: false, error: "INVALID_JSON" }, 400);
    }

    const code = sanitizeRoomCode(body.code);
    const loaded = await loadRoom(code);
    if (!loaded) {
      outcome = "not_found";
      return jsonResponse({ ok: false, error: "ROOM_NOT_FOUND" }, 404);
    }

    const { meta, players } = loaded;
    const cap = meta.maxPlayers || MAX_PLAYERS_PER_ROOM;
    if (Object.keys(players).length >= cap) {
      outcome = "full";
      return jsonResponse({ ok: false, error: "ROOM_FULL" }, 409);
    }

    const playerId = generatePlayerId();
    const slot = allocSlot(players, cap);
    const name = sanitizeName(body.name, `Player ${slot + 1}`);
    const player = createPlayerObj(playerId, name, slot, meta.holeId, false);
    if (meta.phase === "playing") {
      if (meta.holeSummaryOpen) {
        // Hole is already summarized; joiner watches summary and starts together on the next hole
        player.holed = true;
        player.state = "ready";
        player.strokes = 0;
      } else {
        player.state = "aiming";
      }
    }
    players[playerId] = player;
    const now = Date.now();
    meta.updatedAt = now;

    // Auto-start Quick Match rooms immediately once the 2nd player joins (via room list or invite link)!
    const autoStartQuick = meta.mode === "quick" && meta.phase === "lobby" && Object.keys(players).length >= cap;
    const redis = getRedis();
    const pipe = redis.pipeline();
    if (autoStartQuick) {
      meta.phase = "playing";
      meta.holeSummaryOpen = false;
      const updates = {};
      for (const pl of Object.values(players)) {
        pl.holeId = meta.holeId;
        pl.ready = true;
        pl.strokes = 0;
        pl.holed = false;
        pl.ball = null;
        pl.distToPinM = null;
        pl.state = "aiming";
        updates[pl.id] = JSON.stringify(pl);
      }
      advanceRoomTurn(meta, players, null);
      pipe.hset(keyPlayers(code), updates);
    } else {
      if (meta.phase === "playing" && !meta.holeSummaryOpen) {
        ensureValidTurn(meta, players);
      }
      pipe.hset(keyPlayers(code), { [playerId]: JSON.stringify(player) });
    }
    pipe.expire(keyPlayers(code), ROOM_TTL_SEC);
    pipe.set(keyMeta(code), JSON.stringify(meta), { ex: ROOM_TTL_SEC });
    await pipe.exec();

    const room = serializeRoom(meta, players);
    const evs = [
      {
        event: "player_event",
        excludeId: playerId,
        data: { kind: "join", playerId, name: player.name, colorHex: player.colorHex, ts: now },
      },
    ];
    if (autoStartQuick) {
      evs.push({
        event: "start_play",
        data: {
          holeId: meta.holeId,
          windMph: meta.windMph,
          windAngleDeg: meta.windAngleDeg,
          turnPlayerId: meta.turnPlayerId,
          by: "Quick Match",
          ts: now,
        },
      });
    }
    evs.push({ event: "room_state", data: room });
    await pushRoomEvents(code, evs);

    return jsonResponse({ ok: true, matched: autoStartQuick, roomCode: code, playerId, room });
  } catch (err) {
    outcome = "error";
    console.error("[api/mp/join]", err);
    return jsonResponse({ ok: false, error: "INTERNAL_ERROR" }, 500);
  } finally {
    metric("mp.room.joined", 1, { outcome });
    metric("mp.api.duration_ms", performance.now() - startedAt, { route: "join", outcome });
  }
}
