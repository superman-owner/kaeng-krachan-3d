import {
  ROOM_TTL_SEC,
  corsPreflight,
  getRedis,
  hasRedisConfig,
  jsonResponse,
  keyPlayers,
  loadRoom,
  sanitizeRoomCode,
  serializeRoom,
} from "../../lib/mp-store.js";

export async function OPTIONS() {
  return corsPreflight();
}

export async function GET(request) {
  if (!hasRedisConfig()) {
    return jsonResponse({ ok: false, error: "REDIS_NOT_CONFIGURED" }, 503);
  }
  try {
    const url = new URL(request.url);
    const code = sanitizeRoomCode(url.searchParams.get("code") || url.searchParams.get("room"));
    const playerId = String(url.searchParams.get("pid") || "");
    const loaded = await loadRoom(code);
    if (!loaded) {
      return jsonResponse({ ok: false, error: "ROOM_NOT_FOUND" }, 404);
    }
    const { meta, players } = loaded;
    if (playerId && players[playerId]) {
      players[playerId].lastSeen = Date.now();
      players[playerId].connected = true;
      const redis = getRedis();
      await redis.hset(keyPlayers(code), { [playerId]: JSON.stringify(players[playerId]) });
      await redis.expire(keyPlayers(code), ROOM_TTL_SEC);
    }
    return jsonResponse({ ok: true, room: serializeRoom(meta, players) });
  } catch (err) {
    console.error("[api/mp/room]", err);
    return jsonResponse({ ok: false, error: "INTERNAL_ERROR" }, 500);
  }
}
