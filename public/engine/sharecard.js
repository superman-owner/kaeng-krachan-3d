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
 * Renders a 1080x1350 Editorial Luxury Golf Scorecard PNG ready for IG Story / TikTok / LINE.
 */
export function renderSocialScorecardCanvas({
  playerName,
  scoreMap,
  activeHole,
  lang,
  snapshotDataUrl,
  campaignCode,
}) {
  return new Promise((resolve) => {
    const W = 1080;
    const H = 1350;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    const drawCard = (snapImg) => {
      ctx.fillStyle = "#0D1914";
      ctx.fillRect(0, 0, W, H);

      ctx.strokeStyle = "rgba(243, 239, 230, 0.18)";
      ctx.lineWidth = 2;
      ctx.strokeRect(42, 42, W - 84, H - 84);

      ctx.fillStyle = "#C6A463";
      ctx.fillRect(76, 84, 64, 3);

      ctx.fillStyle = "#C6A463";
      ctx.font = `600 19px ${APPLE_MONO}`;
      ctx.fillText("KAENG KRACHAN COUNTRY CLUB  ·  REAL 27-HOLE PLAN", 76, 126);

      ctx.fillStyle = "#F3EFE6";
      ctx.font = `700 42px ${APPLE_SANS}`;
      ctx.fillText(lang === "th" ? CLUB_INFO.nameTh : CLUB_INFO.nameEn, 76, 182);

      ctx.fillStyle = "#B2BDB5";
      ctx.font = `500 21px ${APPLE_SANS}`;
      ctx.fillText(
        lang === "th"
          ? "Mountain C (Jack Nicklaus) · Lake A · Valley B · จ.เพชรบุรี"
          : "Mountain C (Jack Nicklaus) · Lake A · Valley B · Phetchaburi",
        76,
        220
      );

      // 3D Live Course Snapshot
      const imgX = 76, imgY = 252, imgW = W - 152, imgH = 410;
      ctx.fillStyle = "#14241D";
      ctx.fillRect(imgX, imgY, imgW, imgH);
      if (snapImg) {
        const sr = snapImg.width / snapImg.height;
        const dr = imgW / imgH;
        let sx = 0, sy = 0, sw = snapImg.width, sh = snapImg.height;
        if (sr > dr) { sw = snapImg.height * dr; sx = (snapImg.width - sw) * 0.5; }
        else { sh = snapImg.width / dr; sy = (snapImg.height - sh) * 0.5; }
        ctx.drawImage(snapImg, sx, sy, sw, sh, imgX, imgY, imgW, imgH);
      }
      ctx.strokeStyle = "rgba(198, 164, 99, 0.45)";
      ctx.lineWidth = 2;
      ctx.strokeRect(imgX, imgY, imgW, imgH);

      // Player Stats Header
      const played = HOLES_27.filter((h) => scoreMap[h.id]);
      const totalStrokes = played.reduce((a, h) => a + scoreMap[h.id].strokes, 0);
      const totalPar = played.reduce((a, h) => a + h.par, 0);
      const diff = totalStrokes - totalPar;

      ctx.fillStyle = "#B2BDB5";
      ctx.font = `600 17px ${APPLE_MONO}`;
      ctx.fillText("PLAYER", 76, 714);
      ctx.fillText("HOLES PLAYED", 545, 714);
      ctx.fillText("SCORE TO PAR", 795, 714);

      ctx.fillStyle = "#F3EFE6";
      ctx.font = `700 36px ${APPLE_SANS}`;
      ctx.fillText((playerName || "KKCC GOLFER").slice(0, 18), 76, 764);

      ctx.font = `700 38px ${APPLE_MONO}`;
      ctx.fillText(`${played.length} / 27`, 545, 764);

      ctx.fillStyle = diff <= 0 ? "#C6A463" : "#F3EFE6";
      ctx.font = `700 42px ${APPLE_MONO}`;
      ctx.fillText(played.length ? formatToPar(diff) : "—", 795, 764);

      ctx.strokeStyle = "rgba(243, 239, 230, 0.16)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(76, 796);
      ctx.lineTo(W - 76, 796);
      ctx.stroke();

      // 3-Course Progress Summary Table
      let rowY = 844;
      for (const code of ["C", "A", "B"]) {
        const meta = COURSES_META[code];
        const ch = HOLES_27.filter((h) => h.course === code);
        const cp = ch.filter((h) => scoreMap[h.id]);
        const cDiff = cp.reduce((a, h) => a + (scoreMap[h.id].strokes - h.par), 0);

        ctx.fillStyle = code === "C" || code === "B" ? "rgba(243, 239, 230, 0.04)" : "transparent";
        ctx.fillRect(76, rowY - 34, W - 152, 68);

        ctx.fillStyle = "#C6A463";
        ctx.font = `700 20px ${APPLE_MONO}`;
        ctx.fillText(`COURSE ${code}`, 96, rowY + 6);

        ctx.fillStyle = "#F3EFE6";
        ctx.font = `600 23px ${APPLE_SANS}`;
        ctx.fillText(lang === "th" ? meta.nameTh : meta.nameEn, 240, rowY + 6);

        ctx.fillStyle = "#B2BDB5";
        ctx.font = `600 19px ${APPLE_MONO}`;
        ctx.fillText(`${cp.length}/9 HOLES · ${meta.blueTotal} YDS`, 610, rowY + 6);

        ctx.fillStyle = cp.length && cDiff <= 0 ? "#C6A463" : "#F3EFE6";
        ctx.font = `700 24px ${APPLE_MONO}`;
        ctx.fillText(cp.length ? formatToPar(cDiff) : "—", 900, rowY + 7);

        rowY += 76;
      }

      // Campaign Preview Code Box
      const boxY = 1094;
      ctx.fillStyle = "#14241D";
      ctx.fillRect(76, boxY, W - 152, 128);
      ctx.strokeStyle = "rgba(198, 164, 99, 0.45)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(76, boxY, W - 152, 128);

      ctx.fillStyle = "#C6A463";
      ctx.font = `700 16px ${APPLE_MONO}`;
      ctx.fillText("CAMPAIGN PREVIEW CODE (DEMO)", 106, boxY + 40);

      ctx.fillStyle = "#F3EFE6";
      ctx.font = `700 36px ${APPLE_MONO}`;
      ctx.fillText(campaignCode, 106, boxY + 94);

      ctx.fillStyle = "#B2BDB5";
      ctx.font = `500 20px ${APPLE_SANS}`;
      ctx.fillText(
        lang === "th" ? `จองออกรอบจริง โทร ${CLUB_INFO.phone}` : `Tee-Time Booking: ${CLUB_INFO.phone}`,
        580,
        boxY + 56
      );
      ctx.fillText(
        lang === "th" ? CLUB_INFO.distanceHuaHinTh : CLUB_INFO.distanceHuaHinEn,
        580,
        boxY + 92
      );

      ctx.fillStyle = "#8C9A90";
      ctx.font = `600 17px ${APPLE_MONO}`;
      ctx.fillText(`LAST PLAYED: ${activeHole.id} (PAR ${activeHole.par} · ${activeHole.blue} YDS)`, 76, H - 68);
      ctx.fillText("12.8823° N, 99.7564° E", W - 308, H - 68);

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
