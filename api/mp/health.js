import { corsPreflight, hasRedisConfig, jsonResponse, listPublicRooms } from "../../lib/mp-store.js";

export async function OPTIONS() {
  return corsPreflight();
}

export async function GET() {
  if (!hasRedisConfig()) {
    return jsonResponse({ ok: false, error: "REDIS_NOT_CONFIGURED", mode: "vercel-upstash" }, 503);
  }
  try {
    const rooms = await listPublicRooms();
    const activePlayers = rooms.reduce((acc, r) => acc + r.playerCount, 0);
    return jsonResponse({
      ok: true,
      mode: "vercel-upstash-redis",
      activeRooms: rooms.length,
      activePlayers,
      ts: Date.now(),
    });
  } catch (err) {
    console.error("[api/mp/health]", err);
    return jsonResponse({ ok: false, error: "REDIS_ERROR" }, 500);
  }
}
