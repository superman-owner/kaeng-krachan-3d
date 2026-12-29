import { metric } from "@vercel/functions";
import {
  ROOM_TTL_SEC,
  advanceRoomTurn,
  corsPreflight,
  deleteRoom,
  ensureValidTurn,
  getRedis,
  hasRedisConfig,
  jsonResponse,
  keyMeta,
  keyPlayers,
  loadRoom,
  pushRoomEvents,
  recomputePlayerTotals,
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
  let actionType = "unknown";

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
    const playerId = String(body.playerId || "");
    const type = String(body.type || "");
    actionType = type || "unknown";
    const payload = body.payload && typeof body.payload === "object" ? body.payload : {};

    const redis = getRedis();

    // Fast path for high-frequency in-flight ball telemetry (single HGET + HSET + LPUSH, zero full-room serialization!)
    if (type === "ball_pos") {
      const rawP = await redis.hget(keyPlayers(code), playerId);
      const player = typeof rawP === "string" ? JSON.parse(rawP) : rawP;
      if (!player) {
        outcome = "not_found";
        return jsonResponse({ ok: false, error: "PLAYER_NOT_FOUND" }, 404);
      }
      // Guard against out-of-order late flight packets arriving after shot_settled / holed!
      if (payload.state === "flight" && player.state !== "flight") {
        return jsonResponse({ ok: true, ignored: "stale_flight" });
      }
      if (Number.isFinite(payload.x) && Number.isFinite(payload.z)) {
        player.lastSeen = Date.now();
        player.connected = true;
        player.ball = {
          x: Number(payload.x),
          y: Number(payload.y || 0),
          z: Number(payload.z),
        };
        if (Number.isFinite(payload.distToPinM)) player.distToPinM = Number(payload.distToPinM);
        if (typeof payload.state === "string") player.state = payload.state;
        const holeId = typeof payload.holeId === "string" ? payload.holeId : player.holeId;
        await redis.hset(keyPlayers(code), { [playerId]: JSON.stringify(player) });
        await pushRoomEvents(code, [
          {
            event: "ball_pos",
            excludeId: playerId,
            data: {
              playerId,
              holeId,
              x: player.ball.x,
              y: player.ball.y,
              z: player.ball.z,
              distToPinM: player.distToPinM,
              state: player.state,
              ts: Date.now(),
            },
          },
        ]);
      }
      return jsonResponse({ ok: true });
    }

    const loaded = await loadRoom(code);
    if (!loaded) {
      outcome = "not_found";
      return jsonResponse({ ok: false, error: "ROOM_NOT_FOUND" }, 404);
    }
    const { meta, players } = loaded;
    const player = players[playerId];
    if (!player) {
      outcome = "not_found";
      return jsonResponse({ ok: false, error: "PLAYER_NOT_FOUND" }, 404);
    }

    const now = Date.now();
    player.lastSeen = now;
    player.connected = true;
    meta.updatedAt = now;

    switch (type) {
      case "leave": {
        const oldName = player.name;
        delete players[playerId];
        const remaining = Object.values(players);
        if (remaining.length === 0) {
          await deleteRoom(code);
          return jsonResponse({ ok: true });
        }
        const pipe = redis.pipeline();
        pipe.hdel(keyPlayers(code), playerId);
        if (meta.hostId === playerId) {
          const nextHost = remaining.sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0))[0];
          if (nextHost) meta.hostId = nextHost.id;
        }
        ensureValidTurn(meta, players);
        pipe.set(keyMeta(code), JSON.stringify(meta), { ex: ROOM_TTL_SEC });
        await pipe.exec();

        const room = serializeRoom(meta, players);
        const evs = [
          { event: "player_event", excludeId: playerId, data: { kind: "leave", playerId, name: oldName, ts: now } },
        ];
        if (meta.holeSummaryOpen) {
          evs.push({ event: "hole_complete", data: { holeId: meta.holeId, ts: now } });
        }
        evs.push({ event: "room_state", data: room });
        await pushRoomEvents(code, evs);
        return jsonResponse({ ok: true });
      }

      case "rename": {
        player.name = sanitizeName(payload.name, player.name);
        await redis.hset(keyPlayers(code), { [playerId]: JSON.stringify(player) });
        await pushRoomEvents(code, [{ event: "room_state", data: serializeRoom(meta, players) }]);
        return jsonResponse({ ok: true });
      }

      case "toggle_ready": {
        player.ready = typeof payload.ready === "boolean" ? payload.ready : !player.ready;
        await redis.hset(keyPlayers(code), { [playerId]: JSON.stringify(player) });
        const room = serializeRoom(meta, players);
        await pushRoomEvents(code, [
          {
            event: "player_event",
            excludeId: playerId,
            data: { kind: "ready", playerId, name: player.name, ready: player.ready, colorHex: player.colorHex, ts: now },
          },
          { event: "room_state", data: room },
        ]);
        return jsonResponse({ ok: true, ready: player.ready });
      }

      case "start_play": {
        const pipe = redis.pipeline();
        if (meta.hostId === playerId) {
          meta.phase = "playing";
          meta.holeSummaryOpen = false;
          if (typeof payload.holeId === "string" && /^[CAB][1-9]$/.test(payload.holeId)) {
            meta.holeId = payload.holeId;
          }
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
          pipe.set(keyMeta(code), JSON.stringify(meta), { ex: ROOM_TTL_SEC });
          pipe.hset(keyPlayers(code), playerUpdates);
          pipe.expire(keyPlayers(code), ROOM_TTL_SEC);
          await pipe.exec();

          const room = serializeRoom(meta, players);
          await pushRoomEvents(code, [
            {
              event: "start_play",
              data: {
                holeId: meta.holeId,
                windMph: meta.windMph,
                windAngleDeg: meta.windAngleDeg,
                turnPlayerId: meta.turnPlayerId,
                by: player.name,
                ts: now,
              },
            },
            { event: "room_state", data: room },
          ]);
        } else {
          player.state = "aiming";
          ensureValidTurn(meta, players);
          await redis.hset(keyPlayers(code), { [playerId]: JSON.stringify(player) });
          await pushRoomEvents(code, [{ event: "room_state", data: serializeRoom(meta, players) }]);
        }
        return jsonResponse({ ok: true });
      }

      case "change_hole": {
        if (meta.hostId !== playerId) {
          outcome = "forbidden";
          return jsonResponse({ ok: false, error: "HOST_ONLY" }, 403);
        }
        const nextHoleId = typeof payload.holeId === "string" && /^[CAB][1-9]$/.test(payload.holeId) ? payload.holeId : meta.holeId;
        meta.holeId = nextHoleId;
        meta.courseCode = nextHoleId[0];
        meta.holeSummaryOpen = false;
        if (Number.isFinite(Number(payload.windMph))) meta.windMph = Math.max(0, Math.min(45, Number(payload.windMph)));
        if (Number.isFinite(Number(payload.windAngleDeg))) meta.windAngleDeg = ((Number(payload.windAngleDeg) % 360) + 360) % 360;
        const targetMode = payload.targetMode === "sling" ? "sling" : "drone";
        if (targetMode === "sling") meta.phase = "playing";

        const playerUpdates = {};
        for (const pl of Object.values(players)) {
          pl.holeId = nextHoleId;
          pl.strokes = 0;
          pl.holed = false;
          pl.state = targetMode === "sling" ? "aiming" : "ready";
          pl.ball = null;
          pl.distToPinM = null;
          playerUpdates[pl.id] = JSON.stringify(pl);
        }
        advanceRoomTurn(meta, players, null);

        const pipe = redis.pipeline();
        pipe.set(keyMeta(code), JSON.stringify(meta), { ex: ROOM_TTL_SEC });
        pipe.hset(keyPlayers(code), playerUpdates);
        pipe.expire(keyPlayers(code), ROOM_TTL_SEC);
        await pipe.exec();

        const room = serializeRoom(meta, players);
        await pushRoomEvents(code, [
          {
            event: "hole_sync",
            data: {
              holeId: nextHoleId,
              windMph: meta.windMph,
              windAngleDeg: meta.windAngleDeg,
              turnPlayerId: meta.turnPlayerId,
              targetMode,
              by: player.name,
              ts: now,
            },
          },
          { event: "room_state", data: room },
        ]);
        return jsonResponse({ ok: true });
      }

      case "sync_wind": {
        if (meta.hostId === playerId && Number.isFinite(Number(payload.windMph))) {
          meta.windMph = Math.max(0, Math.min(45, Number(payload.windMph)));
          meta.windAngleDeg = ((Number(payload.windAngleDeg || 0) % 360) + 360) % 360;
          await redis.set(keyMeta(code), JSON.stringify(meta), { ex: ROOM_TTL_SEC });
          await pushRoomEvents(code, [{ event: "room_state", data: serializeRoom(meta, players) }]);
        }
        return jsonResponse({ ok: true });
      }

      case "shot_start": {
        if (meta.phase === "playing" && meta.turnPlayerId && meta.turnPlayerId !== playerId) {
          outcome = "not_your_turn";
          return jsonResponse({ ok: false, error: "NOT_YOUR_TURN", turnPlayerId: meta.turnPlayerId }, 409);
        }
        player.holeId = typeof payload.holeId === "string" ? payload.holeId : meta.holeId;
        player.strokes = Math.max(1, Number(payload.strokes) || player.strokes + 1);
        player.holed = false;
        player.state = "flight";
        player.clubId = String(payload.clubId || "dr").slice(0, 8);
        if (payload.ball && Number.isFinite(payload.ball.x) && Number.isFinite(payload.ball.z)) {
          player.ball = { x: Number(payload.ball.x), y: Number(payload.ball.y || 0), z: Number(payload.ball.z) };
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
              windMph: Number.isFinite(Number(L.windMph)) ? Number(L.windMph) : (meta.windMph || 0),
              windDeg: Number.isFinite(Number(L.windDeg)) ? Number(L.windDeg) : (meta.windAngleDeg || 0),
            };
          }
        }
        await redis.hset(keyPlayers(code), { [playerId]: JSON.stringify(player) });
        const room = serializeRoom(meta, players);
        await pushRoomEvents(code, [
          {
            event: "shot_start",
            excludeId: playerId,
            data: {
              playerId,
              name: player.name,
              colorHex: player.colorHex,
              holeId: player.holeId,
              strokes: player.strokes,
              clubId: player.clubId,
              clubName: String(payload.clubName || "").slice(0, 16),
              ball: player.ball,
              launch,
              ts: now,
            },
          },
          { event: "room_state", data: room },
        ]);
        return jsonResponse({ ok: true });
      }

      case "shot_settled": {
        player.state = "aiming";
        if (Number.isFinite(payload.strokes)) player.strokes = Number(payload.strokes);
        if (Number.isFinite(payload.distToPinM)) player.distToPinM = Number(payload.distToPinM);
        if (payload.ball && Number.isFinite(payload.ball.x) && Number.isFinite(payload.ball.z)) {
          player.ball = { x: Number(payload.ball.x), y: Number(payload.ball.y || 0), z: Number(payload.ball.z) };
        }
        const turnResult = advanceRoomTurn(meta, players, playerId);
        const pipe = redis.pipeline();
        pipe.hset(keyPlayers(code), { [playerId]: JSON.stringify(player) });
        pipe.set(keyMeta(code), JSON.stringify(meta), { ex: ROOM_TTL_SEC });
        await pipe.exec();

        const nextP = turnResult.nextTurnId ? players[turnResult.nextTurnId] : null;
        const room = serializeRoom(meta, players);
        const evs = [
          {
            event: "ball_pos",
            excludeId: playerId,
            data: {
              playerId,
              holeId: player.holeId,
              x: player.ball?.x ?? 0,
              y: player.ball?.y ?? 0,
              z: player.ball?.z ?? 0,
              distToPinM: player.distToPinM,
              state: "aiming",
              settled: true,
              ts: now,
            },
          },
        ];
        if (nextP) {
          evs.push({
            event: "turn_change",
            data: { turnPlayerId: nextP.id, name: nextP.name, colorHex: nextP.colorHex, strokes: nextP.strokes, ts: now },
          });
        }
        evs.push({ event: "room_state", data: room });
        await pushRoomEvents(code, evs);
        return jsonResponse({ ok: true, turnPlayerId: meta.turnPlayerId });
      }

      case "water": {
        player.state = "aiming";
        player.strokes = Number(payload.strokes) || player.strokes + 1;
        if (payload.ball && Number.isFinite(payload.ball.x) && Number.isFinite(payload.ball.z)) {
          player.ball = { x: Number(payload.ball.x), y: Number(payload.ball.y || 0), z: Number(payload.ball.z) };
        }
        const turnResult = advanceRoomTurn(meta, players, playerId);
        const pipe = redis.pipeline();
        pipe.hset(keyPlayers(code), { [playerId]: JSON.stringify(player) });
        pipe.set(keyMeta(code), JSON.stringify(meta), { ex: ROOM_TTL_SEC });
        await pipe.exec();

        const nextP = turnResult.nextTurnId ? players[turnResult.nextTurnId] : null;
        const room = serializeRoom(meta, players);
        const evs = [
          {
            event: "player_event",
            excludeId: playerId,
            data: { kind: "water", playerId, name: player.name, colorHex: player.colorHex, strokes: player.strokes, ts: now },
          },
        ];
        if (nextP) {
          evs.push({
            event: "turn_change",
            data: { turnPlayerId: nextP.id, name: nextP.name, colorHex: nextP.colorHex, strokes: nextP.strokes, ts: now },
          });
        }
        evs.push({ event: "room_state", data: room });
        await pushRoomEvents(code, evs);
        return jsonResponse({ ok: true, turnPlayerId: meta.turnPlayerId });
      }

      case "holed": {
        const holeId = typeof payload.holeId === "string" ? payload.holeId : meta.holeId;
        const strokes = Math.max(1, Number(payload.strokes) || player.strokes || 1);
        const par = Math.max(3, Math.min(5, Number(payload.par) || 4));
        player.holeId = holeId;
        player.strokes = strokes;
        player.holed = true;
        player.state = "holed";
        player.distToPinM = 0;
        if (payload.ball && Number.isFinite(payload.ball.x) && Number.isFinite(payload.ball.z)) {
          player.ball = { x: Number(payload.ball.x), y: Number(payload.ball.y || 0), z: Number(payload.ball.z) };
        }
        player.scores = player.scores || {};
        player.scores[holeId] = { strokes, par };
        recomputePlayerTotals(player);

        const turnResult = advanceRoomTurn(meta, players, playerId);
        const pipe = redis.pipeline();
        pipe.hset(keyPlayers(code), { [playerId]: JSON.stringify(player) });
        pipe.set(keyMeta(code), JSON.stringify(meta), { ex: ROOM_TTL_SEC });
        await pipe.exec();

        const room = serializeRoom(meta, players);
        const evs = [
          {
            event: "player_event",
            excludeId: playerId,
            data: {
              kind: "holed",
              playerId,
              name: player.name,
              colorHex: player.colorHex,
              holeId,
              strokes,
              par,
              badge: String(payload.badge || "").slice(0, 24),
              ts: now,
            },
          },
        ];
        if (turnResult.allHoled) {
          evs.push({ event: "hole_complete", data: { holeId, ts: now } });
        } else if (turnResult.nextTurnId && players[turnResult.nextTurnId]) {
          const nextP = players[turnResult.nextTurnId];
          evs.push({
            event: "turn_change",
            data: { turnPlayerId: nextP.id, name: nextP.name, colorHex: nextP.colorHex, strokes: nextP.strokes, ts: now },
          });
        }
        evs.push({ event: "room_state", data: room });
        await pushRoomEvents(code, evs);
        return jsonResponse({ ok: true, allHoled: turnResult.allHoled, turnPlayerId: meta.turnPlayerId });
      }

      case "reset_hole": {
        player.strokes = 0;
        player.holed = false;
        player.state = "aiming";
        player.distToPinM = null;
        if (payload.ball && Number.isFinite(payload.ball.x) && Number.isFinite(payload.ball.z)) {
          player.ball = { x: Number(payload.ball.x), y: Number(payload.ball.y || 0), z: Number(payload.ball.z) };
        }
        await redis.hset(keyPlayers(code), { [playerId]: JSON.stringify(player) });
        await pushRoomEvents(code, [{ event: "room_state", data: serializeRoom(meta, players) }]);
        return jsonResponse({ ok: true });
      }

      default:
        outcome = "bad_request";
        return jsonResponse({ ok: false, error: "UNKNOWN_ACTION" }, 400);
    }
  } catch (err) {
    outcome = "error";
    console.error("[api/mp/action]", err);
    return jsonResponse({ ok: false, error: "INTERNAL_ERROR" }, 500);
  } finally {
    if (actionType !== "ball_pos") {
      metric("mp.action", 1, { type: actionType, outcome });
      metric("mp.api.duration_ms", performance.now() - startedAt, { route: "action", outcome });
    }
  }
}
