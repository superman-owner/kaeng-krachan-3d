import {
  ROOM_TTL_SEC,
  corsPreflight,
  getRedis,
  hasRedisConfig,
  jsonResponse,
  keyPlayers,
  keySeq,
  loadRoom,
  readRecentEvents,
  sanitizeRoomCode,
  serializeRoom,
} from "../../lib/mp-store.js";

export const maxDuration = 300;

export async function OPTIONS() {
  return corsPreflight();
}

function sleepAbortable(ms, signal) {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve();
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export async function GET(request) {
  if (!hasRedisConfig()) {
    return jsonResponse({ ok: false, error: "REDIS_NOT_CONFIGURED" }, 503);
  }

  const url = new URL(request.url);
  const code = sanitizeRoomCode(url.searchParams.get("room") || url.searchParams.get("code"));
  const playerId = String(url.searchParams.get("pid") || "");

  const loaded = await loadRoom(code);
  if (!loaded || !loaded.players[playerId]) {
    return jsonResponse({ ok: false, error: "SESSION_NOT_FOUND" }, 404);
  }

  const redis = getRedis();
  const initialSeq = Number(await redis.get(keySeq(code))) || 0;
  const encoder = new TextEncoder();
  const signal = request.signal;

  // Touch player's lastSeen on stream connect
  loaded.players[playerId].lastSeen = Date.now();
  loaded.players[playerId].connected = true;
  await redis.hset(keyPlayers(code), { [playerId]: JSON.stringify(loaded.players[playerId]) });

  const stream = new ReadableStream({
    async start(controller) {
      const enqueueSse = (eventName, data) => {
        try {
          controller.enqueue(encoder.encode(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          // Stream already closed
        }
      };

      try {
        controller.enqueue(encoder.encode(": stream-open\n\n"));
        enqueueSse("room_state", serializeRoom(loaded.meta, loaded.players));

        let lastSeq = initialSeq;
        let lastActiveAt = Date.now();
        let lastPingAt = Date.now();
        let lastTouchAt = Date.now();
        const startedAt = Date.now();
        // Gracefully roll over at 240s (< 300s Hobby limit); EventSource reconnects automatically in <100ms
        const maxStreamMs = 240_000;

        while (!signal?.aborted && Date.now() - startedAt < maxStreamMs) {
          const isHot = Date.now() - lastActiveAt < 4500;
          await sleepAbortable(isHot ? 180 : 480, signal);
          if (signal?.aborted) break;

          const curSeq = Number(await redis.get(keySeq(code))) || 0;
          if (curSeq > lastSeq) {
            const events = await readRecentEvents(code, lastSeq);
            for (const ev of events) {
              if (ev.excludeId && ev.excludeId === playerId) continue;
              enqueueSse(ev.event, ev.data);
            }
            lastSeq = curSeq;
            lastActiveAt = Date.now();
          }

          const now = Date.now();
          if (now - lastPingAt >= 15_000) {
            enqueueSse("ping", { ts: now });
            lastPingAt = now;
          }
          if (now - lastTouchAt >= 25_000) {
            const rawP = await redis.hget(keyPlayers(code), playerId);
            const pObj = typeof rawP === "string" ? JSON.parse(rawP) : rawP;
            if (!pObj) break;
            pObj.lastSeen = now;
            pObj.connected = true;
            await redis.hset(keyPlayers(code), { [playerId]: JSON.stringify(pObj) });
            await redis.expire(keyPlayers(code), ROOM_TTL_SEC);
            lastTouchAt = now;
          }
        }
      } catch (err) {
        if (!signal?.aborted) console.error("[api/mp/stream]", err);
      } finally {
        try { controller.close(); } catch {}
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
