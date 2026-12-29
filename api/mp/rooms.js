import { metric } from "@vercel/functions";
import { corsPreflight, hasRedisConfig, jsonResponse, listPublicRooms } from "../../lib/mp-store.js";

export async function OPTIONS() {
  return corsPreflight();
}

export async function GET() {
  const startedAt = performance.now();
  let outcome = "success";
  if (!hasRedisConfig()) {
    return jsonResponse({ ok: false, error: "REDIS_NOT_CONFIGURED" }, 503);
  }
  try {
    const rooms = await listPublicRooms();
    return jsonResponse({ ok: true, rooms, ts: Date.now() });
  } catch (err) {
    outcome = "error";
    console.error("[api/mp/rooms]", err);
    return jsonResponse({ ok: false, error: "INTERNAL_ERROR" }, 500);
  } finally {
    metric("mp.api.duration_ms", performance.now() - startedAt, { route: "rooms", outcome });
  }
}
