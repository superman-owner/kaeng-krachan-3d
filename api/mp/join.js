import { metric } from "@vercel/functions";
import {
  MAX_PLAYERS_PER_ROOM,
  ROOM_TTL_SEC,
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
    if (meta.phase === "playing" && !meta.holeSummaryOpen) {
      ensureValidTurn(meta, players);
    }
    meta.updatedAt = Date.now();

    const redis = getRedis();
    const pipe = redis.pipeline();
    pipe.hset(keyPlayers(code), { [playerId]: JSON.stringify(player) });
    pipe.expire(keyPlayers(code), ROOM_TTL_SEC);
    pipe.set(keyMeta(code), JSON.stringify(meta), { ex: ROOM_TTL_SEC });
    await pipe.exec();

    const room = serializeRoom(meta, players);
    await pushRoomEvents(code, [
      {
        event: "player_event",
        excludeId: playerId,
        data: { kind: "join", playerId, name: player.name, colorHex: player.colorHex, ts: Date.now() },
      },
      { event: "room_state", data: room },
    ]);

    return jsonResponse({ ok: true, roomCode: code, playerId, room });
  } catch (err) {
    outcome = "error";
    console.error("[api/mp/join]", err);
    return jsonResponse({ ok: false, error: "INTERNAL_ERROR" }, 500);
  } finally {
    metric("mp.room.joined", 1, { outcome });
    metric("mp.api.duration_ms", performance.now() - startedAt, { route: "join", outcome });
  }
}
