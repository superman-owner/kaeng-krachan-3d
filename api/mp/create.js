import { metric } from "@vercel/functions";
import {
  MAX_PLAYERS_PER_ROOM,
  ROOM_TTL_SEC,
  corsPreflight,
  createPlayerObj,
  generatePlayerId,
  generateRoomCode,
  getRedis,
  hasRedisConfig,
  jsonResponse,
  keyMeta,
  keyPlayers,
  keySeq,
  registerPublicRoom,
  sanitizeName,
  sanitizeRoomName,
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

    const redis = getRedis();
    let code = generateRoomCode();
    for (let i = 0; i < 6; i++) {
      const exists = await redis.exists(keyMeta(code));
      if (!exists) break;
      code = generateRoomCode();
    }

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
    const roomName = sanitizeRoomName(body.roomName, `ก๊วน ${name}`);

    const now = Date.now();
    const meta = {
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
      createdAt: now,
      updatedAt: now,
    };

    const hostPlayer = createPlayerObj(playerId, name, 0, holeId, true);
    if (body.ball && Number.isFinite(body.ball.x) && Number.isFinite(body.ball.z)) {
      hostPlayer.ball = {
        x: Number(body.ball.x),
        y: Number(body.ball.y || 0),
        z: Number(body.ball.z),
      };
    }

    const pipe = redis.pipeline();
    pipe.set(keyMeta(code), JSON.stringify(meta), { ex: ROOM_TTL_SEC });
    pipe.hset(keyPlayers(code), { [playerId]: JSON.stringify(hostPlayer) });
    pipe.expire(keyPlayers(code), ROOM_TTL_SEC);
    pipe.set(keySeq(code), 1, { ex: ROOM_TTL_SEC });
    await pipe.exec();

    if (isPublic) await registerPublicRoom(code);

    const room = serializeRoom(meta, { [playerId]: hostPlayer });
    return jsonResponse({ ok: true, roomCode: code, playerId, room });
  } catch (err) {
    outcome = "error";
    console.error("[api/mp/create]", err);
    return jsonResponse({ ok: false, error: "INTERNAL_ERROR" }, 500);
  } finally {
    metric("mp.room.created", 1, { outcome });
    metric("mp.api.duration_ms", performance.now() - startedAt, { route: "create", outcome });
  }
}
