import crypto from "node:crypto";
import { metric } from "@vercel/functions";
import {
  ROOM_TTL_SEC,
  acquireQuickMatchLock,
  advanceRoomTurn,
  allocSlot,
  corsPreflight,
  createPlayerObj,
  findOpenQuickMatchRoom,
  generatePlayerId,
  generateRoomCode,
  getRedis,
  hasRedisConfig,
  jsonResponse,
  keyMeta,
  keyPlayers,
  keySeq,
  pickQuickMatchHole,
  pushRoomEvents,
  registerPublicRoom,
  releaseQuickMatchLock,
  sanitizeName,
  serializeRoom,
} from "../../lib/mp-store.js";

const QM_MAX_PLAYERS = 2;
const QM_HOLE_COUNT = 3;

export async function OPTIONS() {
  return corsPreflight();
}

export async function POST(request) {
  const startedAt = performance.now();
  let outcome = "error";
  if (!hasRedisConfig()) {
    return jsonResponse({ ok: false, error: "REDIS_NOT_CONFIGURED" }, 503);
  }

  const lockToken = `qm_${crypto.randomBytes(6).toString("hex")}`;
  let locked = false;

  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      outcome = "bad_request";
      return jsonResponse({ ok: false, error: "INVALID_JSON" }, 400);
    }

    const name = sanitizeName(body.name, "Golfer");
    const windMph = Number.isFinite(Number(body.windMph)) ? Math.max(0, Math.min(45, Number(body.windMph))) : 0;
    const windAngleDeg = Number.isFinite(Number(body.windAngleDeg)) ? ((Number(body.windAngleDeg) % 360) + 360) % 360 : 0;

    locked = await acquireQuickMatchLock(lockToken, 2500);
    const redis = getRedis();
    const now = Date.now();

    // 1. Try matching into the oldest waiting Quick Match room (FIFO)
    const waiting = await findOpenQuickMatchRoom();
    if (waiting) {
      const { meta, players } = waiting;
      const cap = meta.maxPlayers || QM_MAX_PLAYERS;
      const playerId = generatePlayerId();
      const slot = allocSlot(players, cap);
      const joiner = createPlayerObj(playerId, name, slot, meta.holeId, false);
      joiner.ready = true;
      joiner.state = "aiming";
      players[playerId] = joiner;

      // Auto-launch the 1v1 Quick Match immediately for BOTH players!
      meta.phase = "playing";
      meta.holeSummaryOpen = false;
      meta.updatedAt = now;

      const playerUpdates = {};
      for (const pl of Object.values(players)) {
        pl.holeId = meta.holeId;
        pl.ready = true;
        pl.strokes = 0;
        pl.holed = false;
        pl.ball = null;
        pl.distToPinM = null;
        pl.state = "aiming";
        playerUpdates[pl.id] = JSON.stringify(pl);
      }
      advanceRoomTurn(meta, players, null);

      const pipe = redis.pipeline();
      pipe.set(keyMeta(meta.code), JSON.stringify(meta), { ex: ROOM_TTL_SEC });
      pipe.hset(keyPlayers(meta.code), playerUpdates);
      pipe.expire(keyPlayers(meta.code), ROOM_TTL_SEC);
      await pipe.exec();

      const room = serializeRoom(meta, players);
      await pushRoomEvents(meta.code, [
        {
          event: "player_event",
          excludeId: playerId,
          data: { kind: "join", playerId, name: joiner.name, colorHex: joiner.colorHex, ts: now },
        },
        {
          event: "start_play",
          data: {
            holeId: meta.holeId,
            windMph: meta.windMph,
            windAngleDeg: meta.windAngleDeg,
            turnPlayerId: meta.turnPlayerId,
            by: "Quick Match",
            ts: now,
          },
        },
        { event: "room_state", data: room },
      ]);

      outcome = "matched";
      return jsonResponse({ ok: true, matched: true, roomCode: meta.code, playerId, room });
    }

    // 2. Otherwise open a new public 1v1 3-hole Quick Match queue room
    let code = generateRoomCode();
    for (let i = 0; i < 6; i++) {
      const exists = await redis.exists(keyMeta(code));
      if (!exists) break;
      code = generateRoomCode();
    }

    const holeId = typeof body.holeId === "string" && /^[CAB][1-9]$/.test(body.holeId)
      ? body.holeId
      : pickQuickMatchHole();
    const courseCode = holeId[0];
    const playerId = generatePlayerId();

    const meta = {
      code,
      mode: "quick",
      roomName: `Quick Match · ${holeId}`,
      hostId: playerId,
      courseCode,
      holeId,
      holeCount: QM_HOLE_COUNT,
      maxPlayers: QM_MAX_PLAYERS,
      isPublic: true,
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

    await registerPublicRoom(code);

    const room = serializeRoom(meta, { [playerId]: hostPlayer });
    outcome = "queued";
    return jsonResponse({ ok: true, matched: false, roomCode: code, playerId, room });
  } catch (err) {
    outcome = "error";
    console.error("[api/mp/quick-match]", err);
    return jsonResponse({ ok: false, error: "INTERNAL_ERROR" }, 500);
  } finally {
    if (locked) await releaseQuickMatchLock(lockToken);
    metric("mp.quick_match", 1, { outcome });
    metric("mp.api.duration_ms", performance.now() - startedAt, { route: "quick_match", outcome });
  }
}
