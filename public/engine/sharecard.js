import { CLUB_INFO, SIGNATURE_HOLES } from "../data/courses.js";

/**
 * Generates a deterministic Campaign Preview Code (explicitly labeled as demo/campaign-ready).
 */
export function generateCampaignCode(totalToPar, playerName) {
  const tier = totalToPar <= -2 ? "EAGLE" : totalToPar <= 0 ? "BIRDIE" : "PLAY";
  const clean = (playerName || "PRO").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3) || "KKC";
  const hash = String(Math.abs((clean.charCodeAt(0) * 73 + totalToPar * 17 + 429) % 900 + 100));
  return `KKCC-${tier}-${clean}${hash}`;
}

export function formatToPar(diff) {
  if (diff === 0) return "E (PAR)";
  return diff > 0 ? `+${diff}` : `${diff}`;
}

/**
 * Builds a shareable Friend-Challenge URL (?challenger=...&score=...&pin=...)
 */
export function buildChallengeUrl(playerName, totalToPar, bestPinM) {
  const url = new URL(window.location.href);
  url.search = "";
  url.searchParams.set("challenger", (playerName || "Golfer").trim().slice(0, 22));
  url.searchParams.set("score", String(totalToPar));
  url.searchParams.set("pin", bestPinM.toFixed(1));
  return url.toString();
}

export function parseChallengeFromUrl() {
  const p = new URLSearchParams(window.location.search);
  const name = p.get("challenger");
  if (!name) return null;
  const score = Number.parseInt(p.get("score") || "0", 10);
  const pin = Number.parseFloat(p.get("pin") || "3.0");
  return {
    name: name.slice(0, 24),
    score: Number.isFinite(score) ? score : 0,
    pinM: Number.isFinite(pin) ? Math.max(0, pin) : 3.0,
  };
}

/**
 * Renders a 1080x1350 Augusta x Aman Luxury Editorial Social Scorecard PNG
 * ready for TikTok, Instagram Story, Facebook, and LINE golf groups.
 */
export function renderSocialScorecardCanvas({
  playerName,
  results,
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
      // 1. Deep Botanical Pine Canvas (#0D1914)
      ctx.fillStyle = "#0D1914";
      ctx.fillRect(0, 0, W, H);

      // Outer architectural hairline frame
      ctx.strokeStyle = "rgba(243, 239, 230, 0.18)";
      ctx.lineWidth = 2;
      ctx.strokeRect(42, 42, W - 84, H - 84);

      // Top Brass accent rule
      ctx.fillStyle = "#C6A463";
      ctx.fillRect(76, 86, 64, 3);

      // Club Header
      ctx.fillStyle = "#C6A463";
      ctx.font = "600 20px 'IBM Plex Mono', monospace";
      ctx.fillText("KAENG KRACHAN COUNTRY CLUB  ·  PHETCHABURI", 76, 128);

      ctx.fillStyle = "#F3EFE6";
      ctx.font = "600 44px 'Anuphan', 'Inter', sans-serif";
      ctx.fillText(
        lang === "th" ? "แก่งกระจาน คันทรี่ คลับ" : "Kaeng Krachan Country Club",
        76,
        186
      );

      ctx.fillStyle = "#B2BDB5";
      ctx.font = "400 22px 'Anuphan', 'Inter', sans-serif";
      ctx.fillText(
        lang === "th"
          ? "3-Hole Signature 3D Challenge · ไฮไลต์คอร์สภูเขา Jack Nicklaus"
          : "3-Hole Signature 3D Challenge · Featuring Jack Nicklaus Mountain 9",
        76,
        224
      );

      // 2. Live 3D Course Viewport Snapshot Frame
      const imgX = 76, imgY = 258, imgW = W - 152, imgH = 420;
      ctx.fillStyle = "#14241D";
      ctx.fillRect(imgX, imgY, imgW, imgH);
      if (snapImg) {
        const sRatio = snapImg.width / snapImg.height;
        const dRatio = imgW / imgH;
        let sx = 0, sy = 0, sw = snapImg.width, sh = snapImg.height;
        if (sRatio > dRatio) {
          sw = snapImg.height * dRatio;
          sx = (snapImg.width - sw) * 0.5;
        } else {
          sh = snapImg.width / dRatio;
          sy = (snapImg.height - sh) * 0.5;
        }
        ctx.drawImage(snapImg, sx, sy, sw, sh, imgX, imgY, imgW, imgH);
      }
      ctx.strokeStyle = "rgba(198, 164, 99, 0.45)";
      ctx.lineWidth = 2;
      ctx.strokeRect(imgX, imgY, imgW, imgH);

      // 3. Player Identity + Score Headline
      const totalStrokes = results.reduce((acc, r) => acc + r.strokes, 0);
      const totalPar = results.reduce((acc, r) => acc + r.par, 0);
      const diff = totalStrokes - totalPar;
      const bestPin = Math.min(...results.map((r) => r.bestPinM));

      ctx.fillStyle = "#B2BDB5";
      ctx.font = "500 18px 'IBM Plex Mono', monospace";
      ctx.fillText(lang === "th" ? "CHALLENGER" : "CHALLENGER", 76, 730);
      ctx.fillText(lang === "th" ? "TOTAL SCORE" : "TOTAL SCORE", 630, 730);
      ctx.fillText(lang === "th" ? "CLOSEST PIN" : "CLOSEST PIN", 848, 730);

      ctx.fillStyle = "#F3EFE6";
      ctx.font = "600 38px 'Anuphan', 'Inter', sans-serif";
      ctx.fillText((playerName || "GUEST GOLFER").slice(0, 18), 76, 782);

      ctx.fillStyle = diff <= 0 ? "#C6A463" : "#F3EFE6";
      ctx.font = "600 44px 'IBM Plex Mono', monospace";
      ctx.fillText(formatToPar(diff), 630, 782);

      ctx.fillStyle = "#F3EFE6";
      ctx.font = "600 40px 'IBM Plex Mono', monospace";
      ctx.fillText(`${bestPin.toFixed(1)}m`, 848, 782);

      // Hairline Divider
      ctx.strokeStyle = "rgba(243, 239, 230, 0.16)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(76, 814);
      ctx.lineTo(W - 76, 814);
      ctx.stroke();

      // 4. 3-Hole Scorecard Breakdown Table
      let rowY = 862;
      results.forEach((r, idx) => {
        const hole = SIGNATURE_HOLES[idx];
        ctx.fillStyle = idx % 2 === 0 ? "rgba(243, 239, 230, 0.04)" : "transparent";
        ctx.fillRect(76, rowY - 34, W - 152, 66);

        ctx.fillStyle = "#C6A463";
        ctx.font = "600 20px 'IBM Plex Mono', monospace";
        ctx.fillText(hole.courseCode, 96, rowY + 6);

        ctx.fillStyle = "#F3EFE6";
        ctx.font = "500 24px 'Anuphan', 'Inter', sans-serif";
        const label = lang === "th" ? hole.courseNameTh : hole.courseNameEn;
        ctx.fillText(label, 236, rowY + 6);

        ctx.fillStyle = "#B2BDB5";
        ctx.font = "500 20px 'IBM Plex Mono', monospace";
        ctx.fillText(`${hole.yardage} YDS · PAR ${hole.par}`, 615, rowY + 6);

        ctx.fillStyle = r.strokes <= r.par ? "#C6A463" : "#F3EFE6";
        ctx.font = "600 26px 'IBM Plex Mono', monospace";
        const scoreTag = r.strokes === 1 ? "ACE (1)" : `${r.strokes}`;
        ctx.fillText(scoreTag, 880, rowY + 8);

        rowY += 74;
      });

      // 5. Campaign Preview Voucher Plate (Transparently Marked)
      const boxY = 1094;
      ctx.fillStyle = "#14241D";
      ctx.fillRect(76, boxY, W - 152, 128);
      ctx.strokeStyle = "rgba(198, 164, 99, 0.45)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(76, boxY, W - 152, 128);

      ctx.fillStyle = "#C6A463";
      ctx.font = "600 16px 'IBM Plex Mono', monospace";
      ctx.fillText("CAMPAIGN PREVIEW CODE (DEMO)", 106, boxY + 40);

      ctx.fillStyle = "#F3EFE6";
      ctx.font = "600 38px 'IBM Plex Mono', monospace";
      ctx.fillText(campaignCode, 106, boxY + 94);

      ctx.fillStyle = "#B2BDB5";
      ctx.font = "400 20px 'Anuphan', 'Inter', sans-serif";
      ctx.fillText(
        lang === "th" ? `จองออกรอบจริง โทร ${CLUB_INFO.phone}` : `Tee-Time Booking: ${CLUB_INFO.phone}`,
        585,
        boxY + 56
      );
      ctx.fillText(
        lang === "th" ? CLUB_INFO.distanceHuaHinTh : CLUB_INFO.distanceHuaHinEn,
        585,
        boxY + 92
      );

      // Footer
      ctx.fillStyle = "#8C9A90";
      ctx.font = "500 18px 'IBM Plex Mono', monospace";
      ctx.fillText("PLAY ONLINE · KAENG KRACHAN 3D SIGNATURE CHALLENGE", 76, H - 68);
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
