import { CLUB_INFO, HOLES_27, COURSES_META } from "../data/holes27.js";

const APPLE_SANS = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "SF Pro TH", "Sukhumvit Set", "Thonburi", "Inter Variable", "Anuphan Variable", system-ui, sans-serif';
const APPLE_MONO = '"SF Mono", SFMono-Regular, ui-monospace, Menlo, Monaco, "IBM Plex Mono", "Anuphan Variable", monospace';

export function formatToPar(diff) {
  if (diff === 0) return "E";
  return diff > 0 ? `+${diff}` : `${diff}`;
}

export function generateCampaignCode(totalToPar, playerName) {
  const tier = totalToPar <= -2 ? "EAGLE" : totalToPar <= 0 ? "BIRDIE" : "PLAY";
  const clean = (playerName || "PRO").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3) || "KKC";
  const hash = String(Math.abs((clean.charCodeAt(0) * 73 + totalToPar * 17 + 429) % 900 + 100));
  return `KKCC-${tier}-${clean}${hash}`;
}

export function buildChallengeUrl(playerName, holeId, totalToPar) {
  const url = new URL(window.location.href);
  url.search = "";
  url.searchParams.set("hole", holeId);
  url.searchParams.set("challenger", (playerName || "Golfer").trim().slice(0, 20));
  url.searchParams.set("score", String(totalToPar));
  url.searchParams.set("openExternalBrowser", "1");
  return url.toString();
}

export function parseChallengeFromUrl() {
  const p = new URLSearchParams(window.location.search);
  const hole = p.get("hole");
  const name = p.get("challenger");
  const score = Number.parseInt(p.get("score") || "0", 10);
  return {
    holeId: hole && HOLES_27.some((h) => h.id === hole) ? hole : null,
    challenger: name
      ? { name: name.slice(0, 22), score: Number.isFinite(score) ? score : 0, holeId: hole || "C3" }
      : null,
  };
}

/**
 * Generates Coffee-Golf / Wordle-style spoiler-free Emoji Scorecard for instant LINE / X / FB sharing!
 */
export function buildEmojiScorecard(playerName, scoreMap, currentHoleId, lang) {
  const played = HOLES_27.filter((h) => scoreMap[h.id]);
  const totalDiff = played.reduce((acc, h) => acc + (scoreMap[h.id].strokes - h.par), 0);
  const badgeFor = (diff, strokes) => {
    if (strokes === 1) return "🏆";
    if (diff <= -2) return "🦅";
    if (diff === -1) return "🟨";
    if (diff === 0) return "🟩";
    if (diff === 1) return "🟧";
    return "🟥";
  };

  const lines = [
    lang === "th"
      ? `⛳ แก่งกระจาน คันทรี่ คลับ (แปลนจริง 27 หลุม)`
      : `⛳ Kaeng Krachan Country Club (Real 27H)`,
    `${playerName || "Golfer"} · ${played.length}/27 ${lang === "th" ? "หลุม" : "Holes"} · ${formatToPar(totalDiff)}`,
  ];

  for (const code of ["C", "A", "B"]) {
    const cHoles = played.filter((h) => h.course === code);
    if (!cHoles.length) continue;
    const icon = code === "C" ? "🏔️" : code === "A" ? "💧" : "🌿";
    const row = cHoles.map((h) => `${h.id}${badgeFor(scoreMap[h.id].strokes - h.par, scoreMap[h.id].strokes)}`).join(" ");
    lines.push(`${icon} ${row}`);
  }

  lines.push(buildChallengeUrl(playerName, currentHoleId, totalDiff));
  return lines.join("\n");
}

/**
 * Renders a 1080x1350 Spatial Sports Telemetry Rank Card PNG (Dark Forest Glass + Acid Lime #D2FA28).
 */
export function renderSocialScorecardCanvas({
  playerName,
  scoreMap,
  activeHole,
  lang,
  snapshotDataUrl,
  rankPos = 1,
  rankTier = "CLUB PLAYER",
}) {
  return new Promise((resolve) => {
    const W = 1080;
    const H = 1350;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    const drawRoundRect = (x, y, w, h, r) => {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      ctx.closePath();
    };

    const drawCard = (snapImg) => {
      // Deep Forest Telemetry Backdrop
      const bgGrad = ctx.createLinearGradient(0, 0, W, H);
      bgGrad.addColorStop(0, "#08120B");
      bgGrad.addColorStop(0.55, "#0D1B12");
      bgGrad.addColorStop(1, "#060D08");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // Subtle Top Brand Accent Pill
      drawRoundRect(72, 74, 210, 44, 22);
      ctx.fillStyle = "#D2FA28";
      ctx.fill();
      ctx.fillStyle = "#0A140D";
      ctx.font = `800 18px ${APPLE_MONO}`;
      ctx.fillText(`RANK #${rankPos} · ${rankTier.slice(0, 8)}`, 92, 102);

      ctx.fillStyle = "#8EA895";
      ctx.font = `600 19px ${APPLE_MONO}`;
      ctx.fillText("KAENG KRACHAN 27H · SPATIAL TELEMETRY", 304, 102);

      ctx.fillStyle = "#F4F8F4";
      ctx.font = `700 44px ${APPLE_SANS}`;
      ctx.fillText(lang === "th" ? CLUB_INFO.nameTh : CLUB_INFO.nameEn, 72, 176);

      ctx.fillStyle = "#9DB4A4";
      ctx.font = `500 21px ${APPLE_SANS}`;
      ctx.fillText(
        lang === "th"
          ? "Mountain C (Jack Nicklaus) · Lake A · Valley B · จ.เพชรบุรี"
          : "Mountain C (Jack Nicklaus) · Lake A · Valley B · Phetchaburi",
        72,
        214
      );

      // 3D Live Course Aerial Snapshot (rounded mask, borderless glass depth)
      const imgX = 72, imgY = 248, imgW = W - 144, imgH = 420;
      ctx.save();
      drawRoundRect(imgX, imgY, imgW, imgH, 28);
      ctx.clip();
      ctx.fillStyle = "#112317";
      ctx.fillRect(imgX, imgY, imgW, imgH);
      if (snapImg) {
        const sr = snapImg.width / snapImg.height;
        const dr = imgW / imgH;
        let sx = 0, sy = 0, sw = snapImg.width, sh = snapImg.height;
        if (sr > dr) { sw = snapImg.height * dr; sx = (snapImg.width - sw) * 0.5; }
        else { sh = snapImg.width / dr; sy = (snapImg.height - sh) * 0.5; }
        ctx.drawImage(snapImg, sx, sy, sw, sh, imgX, imgY, imgW, imgH);
      }
      ctx.restore();

      // Player Stats Glass Panel
      const played = HOLES_27.filter((h) => scoreMap[h.id]);
      const totalStrokes = played.reduce((a, h) => a + scoreMap[h.id].strokes, 0);
      const totalPar = played.reduce((a, h) => a + h.par, 0);
      const diff = totalStrokes - totalPar;

      drawRoundRect(72, 700, W - 144, 152, 24);
      ctx.fillStyle = "rgba(255, 255, 255, 0.055)";
      ctx.fill();

      ctx.fillStyle = "#8EA895";
      ctx.font = `600 17px ${APPLE_MONO}`;
      ctx.fillText("PLAYER", 104, 748);
      ctx.fillText("HOLES", 560, 748);
      ctx.fillText("TO PAR", 805, 748);

      ctx.fillStyle = "#F4F8F4";
      ctx.font = `700 36px ${APPLE_SANS}`;
      ctx.fillText((playerName || "KKCC GOLFER").slice(0, 18), 104, 804);

      ctx.font = `700 38px ${APPLE_MONO}`;
      ctx.fillText(`${played.length}/27`, 560, 804);

      ctx.fillStyle = diff <= 0 ? "#D2FA28" : "#F4F8F4";
      ctx.font = `800 44px ${APPLE_MONO}`;
      ctx.fillText(played.length ? formatToPar(diff) : "E", 805, 806);

      // 3-Course Progress Rows
      let rowY = 890;
      const dotColors = { C: "#F4C856", A: "#58D4FF", B: "#D2FA28" };
      for (const code of ["C", "A", "B"]) {
        const meta = COURSES_META[code];
        const ch = HOLES_27.filter((h) => h.course === code);
        const cp = ch.filter((h) => scoreMap[h.id]);
        const cDiff = cp.reduce((a, h) => a + (scoreMap[h.id].strokes - h.par), 0);

        drawRoundRect(72, rowY, W - 144, 80, 18);
        ctx.fillStyle = "rgba(255, 255, 255, 0.04)";
        ctx.fill();

        ctx.beginPath();
        ctx.arc(108, rowY + 40, 7, 0, Math.PI * 2);
        ctx.fillStyle = dotColors[code];
        ctx.fill();

        ctx.fillStyle = "#F4F8F4";
        ctx.font = `600 24px ${APPLE_SANS}`;
        ctx.fillText(lang === "th" ? meta.nameTh : meta.nameEn, 134, rowY + 48);

        ctx.fillStyle = "#8EA895";
        ctx.font = `600 20px ${APPLE_MONO}`;
        ctx.fillText(`${cp.length}/9 · ${meta.blueTotal} YDS`, 610, rowY + 48);

        ctx.fillStyle = cp.length && cDiff <= 0 ? "#D2FA28" : "#F4F8F4";
        ctx.font = `700 26px ${APPLE_MONO}`;
        ctx.fillText(cp.length ? formatToPar(cDiff) : "—", 895, rowY + 49);

        rowY += 94;
      }

      // Footer Telemetry Bar
      ctx.fillStyle = "#8EA895";
      ctx.font = `600 18px ${APPLE_MONO}`;
      ctx.fillText(`LAST HOLE: ${activeHole.id} (PAR ${activeHole.par} · ${activeHole.blue} YDS)`, 72, H - 96);
      ctx.fillStyle = "#D2FA28";
      ctx.fillText(`BOOKING ${CLUB_INFO.phone}`, 72, H - 62);
      ctx.fillStyle = "#8EA895";
      ctx.fillText("12.8823° N, 99.7564° E", W - 318, H - 62);

      resolve(canvas);
    };

    if (snapshotDataUrl) {
      const img = new Image();
      img.onload = () => drawCard(img);
      img.onerror = () => drawCard(null);
      img.src = snapshotDataUrl;
    } else {
      drawCard(null);
    }
  });
}
