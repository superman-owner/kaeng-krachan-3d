// ============================================================================
// KAENG KRACHAN COUNTRY CLUB & RESORT — REAL 27-HOLE MASTERPLAN DATASET
// Verified Official Scorecards (Yards) + Esri Zoom-17 GPS + Copernicus 30m DEM:
//   - Course C (Mountain, West Jack Nicklaus Ridge): 9H Par 36 | Gold 3,569 / Blue 3,406 (3,114m) / White 3,220 yds
//   - Course A (Lake, East Reservoir Basin):         9H Par 36 | Blue 3,663 / White 3,271 yds
//   - Course B (Valley, Center & SW Wooded Bowl):    9H Par 36 | Blue 3,668 / White 3,156 yds
// Real Copernicus 30m DEM Relief: 60m (East Lakes) -> 98m (West Nicklaus Ridge Peak) · Clubhouse 95m
// ============================================================================

export const CLUB_INFO = {
  nameTh: "แก่งกระจาน คันทรี่ คลับ",
  nameEn: "Kaeng Krachan Country Club",
  subtitleTh: "แปลนจริง 27 หลุม · เพชรบุรี",
  subtitleEn: "Real 27-Hole Layout · Phetchaburi",
  addressTh: "299 หมู่ 1 ต.ท่าไม้รวก อ.ท่ายาง จ.เพชรบุรี 76130",
  addressEn: "299 Moo 1, Tha Mai Ruak, Tha Yang, Phetchaburi 76130",
  phone: "081-585-3499",
  phoneHref: "tel:0815853499",
  mapsUrl: "https://www.google.com/maps/place/Kaeng+Krachan+Country+Club/@12.8822666,99.7564023,17z",
  distanceHuaHinTh: "45–60 นาทีจากหัวหิน / ชะอำ",
  distanceHuaHinEn: "45–60 min from Hua Hin / Cha-Am",
  rateRefTh: "แพ็กเกจวันธรรมดาอ้างอิงเริ่มต้น ~฿1,199+ (กรีนฟี + แคดดี้ + รถกอล์ฟร่วม*)",
  rateRefEn: "Weekday all-inclusive reference from ~฿1,199+ (Green Fee + Caddie + Shared Cart*)",
  rateDisclaimerTh: "*อัตราอ้างอิงตามช่วงฤดูกาล กรุณายืนยันราคาล่าสุดที่ 081-585-3499",
  rateDisclaimerEn: "*Seasonal reference rate. Confirm live tee times via 081-585-3499.",
};

// Full 9-Club Golf Clash Bag supporting real Par-3 (125y), Par-4 (484y), and Par-5 (579y) holes!
export const CLUBS = [
  { id: "dr", name: "DRIVER",   short: "DR", carryYds: 264, loftDeg: 13.5, spin: 0.28, curlMult: 1.35, needleSpd: 1.45, teeOnly: false },
  { id: "3w", name: "3 WOOD",   short: "3W", carryYds: 230, loftDeg: 17.5, spin: 0.40, curlMult: 1.20, needleSpd: 1.32 },
  { id: "5i", name: "5 IRON",   short: "5i", carryYds: 198, loftDeg: 25.0, spin: 0.56, curlMult: 1.05, needleSpd: 1.20 },
  { id: "7i", name: "7 IRON",   short: "7i", carryYds: 174, loftDeg: 32.0, spin: 0.68, curlMult: 0.95, needleSpd: 1.12 },
  { id: "8i", name: "8 IRON",   short: "8i", carryYds: 156, loftDeg: 36.5, spin: 0.76, curlMult: 0.85, needleSpd: 1.06 },
  { id: "9i", name: "9 IRON",   short: "9i", carryYds: 138, loftDeg: 41.5, spin: 0.84, curlMult: 0.75, needleSpd: 1.00 },
  { id: "pw", name: "P WEDGE",  short: "PW", carryYds: 118, loftDeg: 47.0, spin: 0.92, curlMult: 0.60, needleSpd: 0.92 },
  { id: "sw", name: "S WEDGE",  short: "SW", carryYds: 92,  loftDeg: 55.0, spin: 0.98, curlMult: 0.45, needleSpd: 0.86 },
  { id: "pt", name: "PUTTER",   short: "PT", carryYds: 34,  loftDeg: 3.0,  spin: 0.12, curlMult: 0.0,  needleSpd: 0.68, isPutter: true },
];

export const COURSES_META = {
  C: {
    code: "C",
    key: "mountain",
    nameTh: "Mountain Course (คอร์สภูเขา)",
    nameEn: "Mountain Course",
    shortTh: "ภูเขา C",
    shortEn: "Mountain C",
    designerTh: "Jack Nicklaus (2008)",
    designerEn: "Jack Nicklaus Design (2008)",
    parTotal: 36,
    blueTotal: 3406,
    whiteTotal: 3220,
    goldTotal: 3569,
    zoneLabelTh: "สันเขาป่าตะวันตก · สูง 71–98 ม.",
    zoneLabelEn: "West Jungle Ridge · 71–98m Elev",
    palette: {
      skyTop: 0x1e66b8,
      skyMid: 0x6cb8eb,
      skyHorizon: 0xf4e8c8,
      fogColor: 0xcfe2d8,
      fogDensity: 0.00145,
      sunColor: 0xfff2cc,
      sunPos: [160, 130, -90],
    },
  },
  A: {
    code: "A",
    key: "lake",
    nameTh: "Lake Course (คอร์สทะเลสาบ)",
    nameEn: "Lake Course",
    shortTh: "ทะเลสาบ A",
    shortEn: "Lake A",
    designerTh: "เชิด บุณยะรัตเวช (1994)",
    designerEn: "Cherd Bunyaratavej (1994)",
    parTotal: 36,
    blueTotal: 3663,
    whiteTotal: 3271,
    zoneLabelTh: "แอ่งอ่างเก็บน้ำตะวันออก · สูง 54–74 ม.",
    zoneLabelEn: "East Reservoir Basin · 54–74m Elev",
    palette: {
      skyTop: 0x1a6cc4,
      skyMid: 0x76c2f0,
      skyHorizon: 0xf5ebd2,
      fogColor: 0xd2e6e2,
      fogDensity: 0.00135,
      sunColor: 0xfff5d8,
      sunPos: [-150, 140, -70],
    },
  },
  B: {
    code: "B",
    key: "valley",
    nameTh: "Valley Course (คอร์สหุบเขา)",
    nameEn: "Valley Course",
    shortTh: "หุบเขา B",
    shortEn: "Valley B",
    designerTh: "เชิด บุณยะรัตเวช (1994)",
    designerEn: "Cherd Bunyaratavej (1994)",
    parTotal: 36,
    blueTotal: 3668,
    whiteTotal: 3156,
    zoneLabelTh: "หุบเขาป่าทิศใต้ · สูง 60–90 ม.",
    zoneLabelEn: "South Wooded Valley · 60–90m Elev",
    palette: {
      skyTop: 0x2068b4,
      skyMid: 0x7bc0e6,
      skyHorizon: 0xf6e6c4,
      fogColor: 0xd4e2d2,
      fogDensity: 0.0014,
      sunColor: 0xfff0c8,
      sunPos: [130, 135, 95],
    },
  },
};

/**
 * Helper to convert clean architectural hole specifications into full spline waypoints,
 * bunkers, lakes, and pin coordinates in meters (1 yd = 0.9144 m; Tee near +Z, Green near -Z).
 *
 * Each hole entry uses 100% verified scorecard Par, Blue/White/Red(/Gold) yardage, and HCP,
 * paired with satellite-traced dogleg bend, elevation change (SRTM-calibrated), water hazards,
 * and estate map position [mx, my] (normalized 0..1 matching Google Maps satellite image!).
 */
// Exact satellite-measured Tee->Green true compass bearings (degrees, 0=N, 90=E, 180=S, 270=W)
// Sourced 1:1 from real_27holes_gps_blueprint.json so live Open-Meteo wind calculates true hole-relative wind!
const HOLE_BEARINGS_DEG = {
  C1: 221.2, C2: 157.8, C3: 247.2, C4: 358.9, C5: 50.4,  C6: 279.8, C7: 299.1, C8: 94.4,  C9: 115.6,
  A1: 172.6, A2: 161.5, A3: 187.1, A4: 56.3,  A5: 1.3,   A6: 45.4,  A7: 255.0, A8: 331.7, A9: 344.9,
  B1: 173.4, B2: 162.0, B3: 221.7, B4: 238.7, B5: 288.4, B6: 85.6,  B7: 20.2,  B8: 344.6, B9: 357.0,
};

function buildHoleSpec(raw) {
  const M_PER_YD = 0.9144;
  // Playable yardage defaults to Championship Blue Tee (real scorecard!)
  const playYds = raw.blue;
  const lenM = playYds * M_PER_YD;
  const halfZ = lenM * 0.5;
  const teeZ = halfZ;
  const greenZ = -halfZ;

  // Build smooth 4-point or 5-point centerline spline matching real hole dogleg & elevation
  // dogleg: lateral bend in meters at mid-corridor (negative = dogleg left, positive = dogleg right)
  // sCurve: optional second bend for Par-5 S-curve corridors
  const bend = raw.doglegM || 0;
  const sCurve = raw.sCurveM || 0;
  const elevStart = raw.teeElevM || 0;
  const elevMid = raw.midElevM ?? (elevStart * 0.45);
  const elevEnd = 0; // Green sits at reference y = 0m

  const fwWidth = raw.par === 3 ? 18 : raw.fwWidth || 32;
  let waypoints;
  if (raw.par === 3) {
    waypoints = [
      { x: 0, z: teeZ, w: 14, elev: elevStart },
      { x: bend * 0.5, z: 0, w: fwWidth, elev: elevMid },
      { x: bend, z: greenZ, w: 19, elev: elevEnd },
    ];
  } else if (raw.par === 4) {
    waypoints = [
      { x: 0, z: teeZ, w: 16, elev: elevStart },
      { x: bend * 0.22, z: teeZ - lenM * 0.34, w: fwWidth, elev: elevMid },
      { x: bend * 0.95, z: teeZ - lenM * 0.68, w: fwWidth * 0.95, elev: elevMid * 0.4 },
      { x: bend * 0.72 + sCurve, z: greenZ, w: 22, elev: elevEnd },
    ];
  } else {
    // Par 5 (445–579 yards): sweeping 5-waypoint championship corridor
    waypoints = [
      { x: 0, z: teeZ, w: 16, elev: elevStart },
      { x: bend * 0.35, z: teeZ - lenM * 0.28, w: fwWidth, elev: elevMid },
      { x: bend, z: teeZ - lenM * 0.56, w: fwWidth * 0.94, elev: elevMid * 0.55 },
      { x: bend * 0.75 + sCurve * 0.85, z: teeZ - lenM * 0.80, w: fwWidth * 0.88, elev: elevMid * 0.2 },
      { x: bend * 0.55 + sCurve, z: greenZ, w: 22, elev: elevEnd },
    ];
  }

  const endWp = waypoints[waypoints.length - 1];
  const greenCenter = { x: endWp.x, z: endWp.z };
  const pinOffset = raw.pinOffset || { x: 2.0, z: -1.5 };
  const pin = { x: greenCenter.x + pinOffset.x, z: greenCenter.z + pinOffset.z };

  // Convert normalized hazard definitions along hole progression t ∈ [0..1] into world meters
  const sampleCenter = (t) => {
    const segs = waypoints.length - 1;
    const f = Math.max(0, Math.min(segs - 0.0001, t * segs));
    const i = Math.floor(f);
    const u = f - i;
    const a = waypoints[i], b = waypoints[i + 1];
    return {
      x: a.x + (b.x - a.x) * u,
      z: a.z + (b.z - a.z) * u,
      elev: a.elev + (b.elev - a.elev) * u,
    };
  };

  const bunkers = (raw.bunkers || []).map((b) => {
    const c = sampleCenter(b.t);
    return {
      x: c.x + b.side,
      z: c.z + (b.dz || 0),
      rx: b.rx || 7.2,
      rz: b.rz || 4.8,
      rot: b.rot || 0.2,
      depth: b.depth || 1.15,
    };
  });

  const lakes = (raw.lakes || []).map((lk) => {
    const rx = lk.rx || 36;
    const rz = lk.rz || 42;
    const c = sampleCenter(lk.t);
    const isCrossCorridor = Math.abs(lk.side) < rx * 0.85;
    let waterY;
    if (typeof lk.waterY === "number") {
      waterY = lk.waterY;
    } else if (isCrossCorridor) {
      // Cross-fairway carry (e.g. C2 ravine, A4 lake carry): sit cleanly below both tee and green
      waterY = Math.min(raw.waterLevel ?? -1.35, Math.min(elevStart, elevEnd) - 1.15);
    } else {
      // Lateral pond/reservoir: anchor below the local fairway spline across the lake's span
      const dt = (rz * 1.25) / Math.max(40, lenM);
      const eMin = Math.min(
        sampleCenter(Math.max(0, lk.t - dt)).elev,
        c.elev,
        sampleCenter(Math.min(1, lk.t + dt)).elev
      );
      waterY = Math.min(eMin - 1.55, Math.max(raw.waterLevel ?? -1.4, eMin - 2.6));
    }
    return {
      x: c.x + lk.side,
      z: c.z,
      rx,
      rz,
      rot: lk.rot || 0,
      waterY,
    };
  });

  const courseMeta = COURSES_META[raw.course];
  const holeId = `${raw.course}${raw.num}`;
  return {
    ...raw,
    id: holeId,
    bearingDeg: HOLE_BEARINGS_DEG[holeId] ?? 0,
    courseMeta,
    lenM,
    tee: { x: 0, z: teeZ },
    greenCenter,
    pin,
    greenRadiusX: raw.greenRx || 15.5,
    greenRadiusZ: raw.greenRz || 13.5,
    waypoints,
    bunkers,
    lakes,
    waterLevel: raw.waterLevel ?? -1.35,
    elevationFt: Math.round((-elevStart) / 0.3048), // Negative = downhill from tee, Positive = uphill
    slopeProfile: raw.slopeProfile || { tiltX: -0.022, tiltZ: 0.024, tierDrop: 0.34 },
    palette: courseMeta.palette,
  };
}

// ============================================================================
// ALL 27 REAL HOLES OF KAENG KRACHAN COUNTRY CLUB
// Ordered with Mountain C (Jack Nicklaus) first, followed by Lake A & Valley B
// ============================================================================
const RAW_HOLES_27 = [
  // --------------------------------------------------------------------------
  // COURSE C: MOUNTAIN COURSE (JACK NICKLAUS DESIGN, 2008) — West Jungle Ridge
  // Official Scorecard: Par 36 | Gold 3,569y | Blue 3,406y (3,114m) | White 3,220y
  // Real Satellite Clockwise Routing (9/9 GPS + Copernicus 30m DEM Verified!)
  // --------------------------------------------------------------------------
  {
    course: "C", num: 1, par: 4, gold: 425, blue: 409, white: 390, red: 358, hcp: 9,
    shapeTh: "พาร์ 4 ไต่สันเขาตะวันตกเฉียงใต้", shapeEn: "Uphill SW Ridge Opener",
    noteTh: "เปิดคอร์ส Jack Nicklaus ตีขึ้นสันเขา +12 ม. (71→83ม.) ลัดเลาะแนวป่าด้านตะวันออกของหุบเขา",
    noteEn: "Nicklaus opener climbing +12m (71→83m) SW along the inner forested hillside ridge.",
    doglegM: -14, teeElevM: -12.0, midElevM: -5.0, fwWidth: 32,
    demTeeM: 71, demGreenM: 83,
    mapPos: [0.424, 0.344],
    bunkers: [
      { t: 0.54, side: 19, rx: 7.5, rz: 5.5, rot: 0.25 },
      { t: 0.96, side: -16, rx: 6.8, rz: 4.5, rot: 0.35 },
      { t: 0.99, side: 15, rx: 6.2, rz: 4.6, rot: -0.2 },
    ],
    lakes: [],
    windRange: [5, 11],
  },
  {
    course: "C", num: 2, par: 3, gold: 196, blue: 175, white: 153, red: 102, hcp: 17,
    shapeTh: "พาร์ 3 ข้ามหุบป่าสันเขา", shapeEn: "Jungle Ravine Par 3",
    noteTh: "ทีออฟบนสันเขาสูง 88 ม. ตีข้ามร่องหุบป่าสู่กรีน 2 ชั้นล้อมบังเกอร์สไตล์ Nicklaus",
    noteEn: "Elevated 88m ridge tee carrying across jungle ravine onto a bunker-framed Nicklaus green.",
    doglegM: 0, teeElevM: 2.0, midElevM: -6.0, fwWidth: 16,
    demTeeM: 88, demGreenM: 88,
    mapPos: [0.364, 0.472],
    bunkers: [
      { t: 0.94, side: -19.0, rx: 7.2, rz: 4.8, rot: 0.3, depth: 1.35 },
      { t: 0.97, side: 19.0, rx: 6.6, rz: 5.0, rot: -0.25, depth: 1.3 },
      { t: 1.0, side: -2, dz: -19.5, rx: 8.0, rz: 4.0, rot: 0.05, depth: 1.2 },
    ],
    lakes: [{ t: 0.50, side: 0, rx: 72, rz: 24 }],
    waterLevel: -7.5,
    windRange: [6, 13],
  },
  {
    course: "C", num: 3, par: 5, gold: 554, blue: 538, white: 516, red: 475, hcp: 1,
    signature: true,
    shapeTh: "ซิกเนเจอร์ พาร์ 5 ยอดสันเขา 98 ม.", shapeEn: "Signature 538y Summit Ridge Par 5",
    noteTh: "หลุมยากที่สุด (HCP 1) ระยะ 538 หลา โค้งซ้ายไต่ขึ้นยอดสันเขาสูงที่สุดของโครงการ (98 ม.)",
    noteEn: "Signature HCP 1 Par 5 (538 yds) sweeping left up to the highest 98m crest on the estate.",
    doglegM: -46, sCurveM: -12, teeElevM: -7.0, midElevM: 2.0, fwWidth: 31,
    demTeeM: 89, demGreenM: 96,
    mapPos: [0.283, 0.573],
    bunkers: [
      { t: 0.44, side: -18, rx: 8.2, rz: 5.2, rot: -0.35 },
      { t: 0.72, side: 18, rx: 7.8, rz: 5.0, rot: 0.25 },
      { t: 0.95, side: -16, rx: 7.4, rz: 4.8, rot: 0.3, depth: 1.35 },
      { t: 0.98, side: 16.5, rx: 6.8, rz: 5.0, rot: -0.25, depth: 1.3 },
    ],
    lakes: [{ t: 0.65, side: -46, rx: 24, rz: 44 }],
    waterLevel: -4.2,
    windRange: [6, 13],
  },
  {
    course: "C", num: 4, par: 4, gold: 445, blue: 418, white: 395, red: 362, hcp: 7,
    shapeTh: "พาร์ 4 แนวหน้าผาตะวันตก", shapeEn: "West Cliff Corridor Par 4",
    noteTh: "ตีตรงขึ้นทิศเหนือลงเนิน -5 ม. (96→91ม.) ขนาบแนวป่าอุทยานแก่งกระจานสองข้างทาง",
    noteEn: "Straight northbound -5m downhill corridor (96→91m) framed by western national park forest.",
    doglegM: 6, teeElevM: 5.0, midElevM: 3.0, fwWidth: 28,
    demTeeM: 96, demGreenM: 91,
    mapPos: [0.153, 0.533],
    bunkers: [
      { t: 0.58, side: 17, rx: 7.4, rz: 4.6, rot: -0.3 },
      { t: 0.96, side: -15.5, rx: 6.8, rz: 4.6, rot: 0.2 },
    ],
    lakes: [],
    windRange: [5, 11],
  },
  {
    course: "C", num: 5, par: 5, gold: 509, blue: 487, white: 470, red: 387, hcp: 3,
    shapeTh: "พาร์ 5 ดิ่งลงเขา -14 ม. โค้งขวา", shapeEn: "Plunging -14m Dogleg-Right Par 5",
    noteTh: "พาร์ 5 ทิ้งดิ่งลงเนินถึง -14 ม. (93→79ม.) โค้งขวาเปิดโอกาสลุ้นทำ 2 ออนและอีเกิล",
    noteEn: "Dramatic -14m downhill dogleg-right Par 5 (93→79m) rewarding bold eagle approaches.",
    doglegM: 42, sCurveM: 12, teeElevM: 14.0, midElevM: 8.5, fwWidth: 30,
    demTeeM: 93, demGreenM: 79,
    mapPos: [0.205, 0.345],
    bunkers: [
      { t: 0.48, side: 18, rx: 8.0, rz: 5.0, rot: 0.2 },
      { t: 0.88, side: -15, rx: 7.6, rz: 5.0, rot: 0.35 },
      { t: 0.94, side: 15.5, rx: 7.0, rz: 4.6, rot: -0.3 },
    ],
    lakes: [],
    windRange: [6, 12],
  },
  {
    course: "C", num: 6, par: 4, gold: 388, blue: 384, white: 361, red: 230, hcp: 11,
    shapeTh: "พาร์ 4 ไต่แนวระเบียงทิศเหนือ", shapeEn: "North Terrace Uphill Par 4",
    noteTh: "พาร์ 4 ระยะ 384 หลา ตีทวนทิศตะวันตกขึ้นเนิน +5 ม. (77→82ม.) ผ่านแนวต้นไม้สันบน",
    noteEn: "384-yard westbound +5m uphill terrace Par 4 (77→82m) threading mature ridge trees.",
    doglegM: -14, teeElevM: -5.0, midElevM: -2.0, fwWidth: 29,
    demTeeM: 77, demGreenM: 82,
    mapPos: [0.285, 0.256],
    bunkers: [
      { t: 0.52, side: 16, rx: 7.5, rz: 4.8, rot: -0.4 },
      { t: 0.95, side: -15, rx: 6.5, rz: 4.5, rot: 0.2 },
    ],
    lakes: [],
    windRange: [4, 10],
  },
  {
    course: "C", num: 7, par: 3, gold: 155, blue: 137, white: 115, red: 101, hcp: 15,
    shapeTh: "พาร์ 3 สั้นมุมตะวันตกเฉียงเหนือ", shapeEn: "NW Corner Precision Par 3",
    noteTh: "พาร์ 3 สั้น 137 หลา ขึ้นเนินเล็กน้อย +2 ม. (85→87ม.) ต้องคุมเวดจ์และสปินให้หยุดแม่น",
    noteEn: "Precision 137-yard wedge Par 3 climbing +2m (85→87m) into a guarded corner green.",
    doglegM: 0, teeElevM: -2.0, midElevM: -1.5, fwWidth: 16,
    demTeeM: 85, demGreenM: 87,
    mapPos: [0.135, 0.238],
    bunkers: [
      { t: 0.95, side: -15, rx: 6.5, rz: 4.6, rot: 0.35 },
      { t: 0.95, side: 15.5, rx: 6.5, rz: 4.6, rot: -0.35 },
    ],
    lakes: [],
    windRange: [5, 11],
  },
  {
    course: "C", num: 8, par: 4, gold: 421, blue: 401, white: 383, red: 355, hcp: 13,
    shapeTh: "พาร์ 4 สันเหนือลงเนิน", shapeEn: "Northern Brow Downhill Par 4",
    noteTh: "ตีมุ่งตะวันออกลงเนิน -5 ม. (87→82ม.) เปิดมุมมองผืนป่าอุทยานแห่งชาติแก่งกระจานกว้างสุดตา",
    noteEn: "401-yard eastbound -5m downhill Par 4 (87→82m) sweeping across the northern ridge brow.",
    doglegM: 12, teeElevM: 5.0, midElevM: 3.5, fwWidth: 30,
    demTeeM: 87, demGreenM: 82,
    mapPos: [0.228, 0.200],
    bunkers: [
      { t: 0.56, side: -17, rx: 7.2, rz: 4.8, rot: 0.2 },
      { t: 0.96, side: 16, rx: 6.8, rz: 4.6, rot: -0.25 },
    ],
    lakes: [],
    windRange: [4, 10],
  },
  {
    course: "C", num: 9, par: 4, gold: 476, blue: 457, white: 437, red: 411, hcp: 5,
    shapeTh: "พาร์ 4 ปิดคอร์ส 457 หลา กลับคลับเฮาส์", shapeEn: "457y Championship Mountain Closer",
    noteTh: "หลุมปิดคอร์สภูเขา 457 หลา ตีลงเนิน -4 ม. (77→73ม.) มุ่งตะวันออกเฉียงใต้กลับปากทางคลับเฮาส์",
    noteEn: "457-yard downhill ESE finisher (77→73m) sweeping back to the clubhouse entry ridge.",
    doglegM: -10, teeElevM: 4.0, midElevM: 2.0, fwWidth: 31,
    demTeeM: 77, demGreenM: 73,
    mapPos: [0.389, 0.225],
    bunkers: [
      { t: 0.54, side: 18, rx: 7.5, rz: 5.0, rot: -0.2 },
      { t: 0.94, side: -15.5, rx: 7.0, rz: 4.8, rot: 0.25 },
      { t: 0.96, side: 16, rx: 6.8, rz: 4.6, rot: -0.3 },
    ],
    lakes: [],
    windRange: [5, 12],
  },

  // --------------------------------------------------------------------------
  // COURSE A: LAKE COURSE (CHERD BUNYARATAVEJ, 1994) — Official Holes 1-9
  // Official Scorecard: Par 36 | Blue 3,663 | White 3,271 | Red 2,912
  // --------------------------------------------------------------------------
  {
    course: "A", num: 1, par: 4, blue: 368, white: 322, red: 262, hcp: 13,
    shapeTh: "พาร์ 4 เปิดคอร์สริมน้ำ (หลุม 1)", shapeEn: "Lakeside Parkland Opener (Hole 1)",
    noteTh: "แฟร์เวย์เปิดกว้างจากโซนคลับเฮาส์มุ่งลงทิศใต้สู่กรีนบังเกอร์คู่",
    noteEn: "Generous southbound parkland opener from the clubhouse spine into a twin-bunker green.",
    doglegM: 14, teeElevM: 5.0, midElevM: 1.5, fwWidth: 36,
    demTeeM: 68, demGreenM: 69,
    mapPos: [0.710, 0.395],
    bunkers: [
      { t: 0.58, side: -19, rx: 7.4, rz: 4.8, rot: 0.2 },
      { t: 0.96, side: 16, rx: 6.5, rz: 4.5, rot: -0.2 },
    ],
    lakes: [{ t: 0.72, side: 44, rx: 26, rz: 48 }],
    waterLevel: -1.4,
    windRange: [5, 11],
  },
  {
    course: "A", num: 2, par: 4, blue: 394, white: 338, red: 333, hcp: 11,
    shapeTh: "พาร์ 4 เลียบอ่างเก็บน้ำ (หลุม 2)", shapeEn: "Reservoir Edge Par 4 (Hole 2)",
    noteTh: "มุ่งลงตะวันออกเฉียงใต้เลียบบึงน้ำกลางสนาม ต้องคุมทิศไม่ให้ลูกเฟดลงน้ำ",
    noteEn: "SSE fairway skirting the central pond — guard against drifting toward water.",
    doglegM: -18, teeElevM: 2.0, midElevM: 0.8, fwWidth: 34,
    demTeeM: 69, demGreenM: 66,
    mapPos: [0.744, 0.578],
    bunkers: [
      { t: 0.52, side: -18, rx: 7.5, rz: 4.8, rot: 0.25 },
      { t: 0.96, side: -15.5, rx: 6.8, rz: 4.6, rot: 0.3 },
    ],
    lakes: [{ t: 0.68, side: 38, rx: 28, rz: 58 }],
    waterLevel: -1.35,
    windRange: [6, 12],
  },
  {
    course: "A", num: 3, par: 5, blue: 579, white: 510, red: 447, hcp: 1,
    shapeTh: "พาร์ 5 แหลมทะเลสาบ 579 หลา (หลุม 3)", shapeEn: "579-Yd SE Peninsula Par 5 (Hole 3)",
    noteTh: "หลุมยาวและยากที่สุดของ Lake Course (579 หลา · HCP 1) ตีลงใต้เลียบฝั่งตะวันตกของแหลมน้ำ",
    noteEn: "Longest & toughest test on the Lake Course (579 yds, HCP 1) driving south down the SE peninsula.",
    doglegM: 36, sCurveM: -16, teeElevM: 3.0, midElevM: 1.0, fwWidth: 35,
    demTeeM: 65, demGreenM: 68,
    mapPos: [0.801, 0.774],
    bunkers: [
      { t: 0.42, side: -19, rx: 8.2, rz: 5.0, rot: 0.2 },
      { t: 0.74, side: 19, rx: 7.8, rz: 5.0, rot: -0.25 },
      { t: 0.96, side: -16, rx: 7.2, rz: 4.8, rot: 0.3 },
    ],
    lakes: [{ t: 0.56, side: 46, rx: 32, rz: 74 }],
    waterLevel: -1.4,
    windRange: [6, 13],
  },
  {
    course: "A", num: 4, par: 3, blue: 173, white: 149, red: 133, hcp: 17,
    signature: true,
    shapeTh: "พาร์ 3 ปลายแหลมข้ามน้ำ (หลุม 4)", shapeEn: "Peninsula Tip Lake Carry Par 3 (Hole 4)",
    noteTh: "พาร์ 3 ปลายแหลมทิศใต้ ตีข้ามผืนน้ำมุ่งตะวันออกเฉียงเหนือสู่กรีนริมสระ",
    noteEn: "Southern peninsula tip Par 3 carrying ENE across reservoir water to a guarded green.",
    doglegM: 0, teeElevM: 2.8, midElevM: -2.8, fwWidth: 16,
    demTeeM: 68, demGreenM: 64,
    mapPos: [0.802, 0.872],
    bunkers: [
      { t: 1.0, side: 19.5, dz: -8.5, rx: 6.4, rz: 4.4, rot: -0.3, depth: 0.75 },
      { t: 1.0, side: -19.0, dz: -9.5, rx: 6.2, rz: 4.2, rot: 0.25, depth: 0.75 },
    ],
    lakes: [{ t: 0.48, side: 0, rx: 95, rz: 46 }],
    waterLevel: -1.25,
    windRange: [6, 14],
  },
  {
    course: "A", num: 5, par: 5, blue: 554, white: 530, red: 441, hcp: 5,
    shapeTh: "พาร์ 5 โค้งขอบตะวันออกแหลมน้ำ (หลุม 5)", shapeEn: "East Peninsula Curve Par 5 (Hole 5)",
    noteTh: "พาร์ 5 ระยะ 554 หลา ตีโค้งซ้ายขึ้นเหนือโอบสระน้ำกลางแหลมตะวันออกเฉียงใต้",
    noteEn: "554-yard sweeping dogleg-left Par 5 climbing north around the eastern peninsula lake.",
    doglegM: -38, sCurveM: 12, teeElevM: 2.5, midElevM: 0.5, fwWidth: 34,
    demTeeM: 64, demGreenM: 67,
    mapPos: [0.896, 0.808],
    bunkers: [
      { t: 0.46, side: 19, rx: 8.0, rz: 5.0, rot: -0.2 },
      { t: 0.94, side: 16, rx: 7.0, rz: 4.8, rot: -0.3 },
    ],
    lakes: [
      { t: 0.62, side: -42, rx: 32, rz: 56 },
      { t: 0.88, side: -32, rx: 24, rz: 28 },
    ],
    waterLevel: -1.4,
    windRange: [6, 13],
  },
  {
    course: "A", num: 6, par: 4, blue: 459, white: 419, red: 383, hcp: 7,
    shapeTh: "พาร์ 4 ปีกตะวันออกไกล (หลุม 6)", shapeEn: "Far-East Ridge Par 4 (Hole 6)",
    noteTh: "พาร์ 4 ยาว 459 หลา ตีเฉียงตะวันออกเฉียงเหนือออกสู่ปลายปีกตะวันออกไกลและซุ้มพักกลางทาง",
    noteEn: "Stout 459-yard NE Par 4 climbing out to the far-east peninsula ridge & halfway house.",
    doglegM: -18, teeElevM: 1.5, midElevM: 0.5, fwWidth: 33,
    demTeeM: 67, demGreenM: 63,
    mapPos: [0.926, 0.661],
    bunkers: [
      { t: 0.56, side: -18, rx: 7.4, rz: 4.8, rot: 0.25 },
      { t: 0.96, side: 16, rx: 6.8, rz: 4.6, rot: -0.25 },
    ],
    lakes: [{ t: 0.42, side: 40, rx: 26, rz: 48 }],
    waterLevel: -1.4,
    windRange: [5, 12],
  },
  {
    course: "A", num: 7, par: 3, blue: 211, white: 185, red: 165, hcp: 15,
    shapeTh: "พาร์ 3 ข้ามคุ้งน้ำตะวันออก 211 หลา (หลุม 7)", shapeEn: "211-Yd East Inlet Carry Par 3 (Hole 7)",
    noteTh: "พาร์ 3 ยาว 211 หลา ตีมุ่งตะวันตกข้ามคุ้งทะเลสาบตะวันออกเข้าสู่กรีนล้อมบังเกอร์",
    noteEn: "Testing 211-yard westbound Par 3 carrying directly over the eastern reservoir inlet.",
    doglegM: 0, teeElevM: 2.0, midElevM: -1.8, fwWidth: 18,
    demTeeM: 63, demGreenM: 64,
    mapPos: [0.896, 0.603],
    bunkers: [
      { t: 0.96, side: -19.5, rx: 7.0, rz: 4.6, rot: 0.3, depth: 0.85 },
      { t: 1.0, side: 6, dz: -19.5, rx: 7.2, rz: 4.2, rot: -0.1, depth: 0.85 },
    ],
    lakes: [{ t: 0.62, side: 28, rx: 38, rz: 36 }],
    waterLevel: -1.35,
    windRange: [6, 13],
  },
  {
    course: "A", num: 8, par: 4, blue: 441, white: 390, red: 349, hcp: 9,
    shapeTh: "พาร์ 4 เลียบขอบทะเลสาบตะวันออก (หลุม 8)", shapeEn: "East Shoreline Par 4 (Hole 8)",
    noteTh: "พาร์ 4 ยาว 441 หลา ตีขึ้นเหนือเลียบแนวฝั่งทะเลสาบใหญ่ด้านขวา",
    noteEn: "441-yard northbound lakeside Par 4 hugging the main eastern reservoir shoreline.",
    doglegM: 14, teeElevM: 0.0, midElevM: 0.5, fwWidth: 33,
    demTeeM: 64, demGreenM: 66,
    mapPos: [0.790, 0.515],
    bunkers: [
      { t: 0.54, side: 18, rx: 7.2, rz: 4.8, rot: -0.2 },
      { t: 0.96, side: -16, rx: 6.8, rz: 4.5, rot: 0.25 },
    ],
    lakes: [{ t: 0.78, side: 38, rx: 24, rz: 38 }],
    waterLevel: -1.4,
    windRange: [5, 11],
  },
  {
    course: "A", num: 9, par: 4, blue: 484, white: 428, red: 399, hcp: 3,
    shapeTh: "พาร์ 4 ปิดคอร์สเลียบทะเลสาบใหญ่ (หลุม 9)", shapeEn: "484-Yd Main Lake Closer (Hole 9)",
    noteTh: "หลุมปิดคอร์สทะเลสาบ 484 หลา ตีขึ้นเหนือเคียงข้างทะเลสาบใหญ่กลับสู่คลับเฮาส์",
    noteEn: "Demanding 484-yard northbound closer alongside the main eastern lake back to the clubhouse.",
    doglegM: -12, teeElevM: -4.5, midElevM: -2.0, fwWidth: 34,
    demTeeM: 66, demGreenM: 68,
    mapPos: [0.752, 0.335],
    bunkers: [
      { t: 0.52, side: -18, rx: 7.6, rz: 5.0, rot: 0.2 },
      { t: 0.94, side: -15.5, rx: 6.8, rz: 4.6, rot: 0.3 },
      { t: 0.96, side: 16, rx: 6.8, rz: 4.6, rot: -0.3 },
    ],
    lakes: [],
    windRange: [5, 12],
  },

  // --------------------------------------------------------------------------
  // COURSE B: VALLEY COURSE (CHERD BUNYARATAVEJ, 1994) — Official Holes 10-18
  // Official Scorecard: Par 36 | Blue 3,668 | White 3,156 | Red 2,772
  // --------------------------------------------------------------------------
  {
    course: "B", num: 1, par: 5, blue: 579, white: 530, red: 434, hcp: 2,
    shapeTh: "พาร์ 5 เปิดคอร์สหุบเขา 579 หลา (หลุม 10)", shapeEn: "579-Yd Valley Opener (Hole 10)",
    noteTh: "พาร์ 5 เปิดคอร์สหุบเขายาว 579 หลา ตีตรงลงใต้ตามแนวสันกลางเข้าสู่หุบเขา",
    noteEn: "Sweeping 579-yard southbound Par 5 descending from the clubhouse spine into the valley.",
    doglegM: 20, sCurveM: -14, teeElevM: 6.5, midElevM: 1.5, fwWidth: 33,
    demTeeM: 71, demGreenM: 73,
    mapPos: [0.662, 0.420],
    bunkers: [
      { t: 0.44, side: 18, rx: 8.0, rz: 5.0, rot: -0.2 },
      { t: 0.76, side: -18, rx: 7.6, rz: 5.0, rot: 0.3 },
      { t: 0.96, side: 16, rx: 7.0, rz: 4.8, rot: -0.25 },
    ],
    lakes: [],
    windRange: [4, 10],
  },
  {
    course: "B", num: 2, par: 4, blue: 411, white: 335, red: 328, hcp: 10,
    shapeTh: "พาร์ 4 แนวหุบเขากลาง (หลุม 11)", shapeEn: "Central Valley Corridor (Hole 11)",
    noteTh: "แฟร์เวย์ทอดลงตะวันออกเฉียงใต้เข้าสู่แอ่งหุบเขา ล้อมด้วยไม้ใหญ่และบังเกอร์",
    noteEn: "Rolling SSE valley corridor descending into the lower bowl with strategic bunkering.",
    doglegM: 22, teeElevM: 2.0, midElevM: -0.5, fwWidth: 31,
    demTeeM: 73, demGreenM: 68,
    mapPos: [0.703, 0.628],
    bunkers: [
      { t: 0.56, side: 17, rx: 7.4, rz: 4.8, rot: -0.35 },
      { t: 0.96, side: -15.5, rx: 6.6, rz: 4.6, rot: 0.25 },
    ],
    lakes: [],
    windRange: [3, 9],
  },
  {
    course: "B", num: 3, par: 3, blue: 194, white: 175, red: 130, hcp: 18,
    signature: true,
    shapeTh: "พาร์ 3 หุบเขาริมบึงกลาง (หลุม 12)", shapeEn: "Valley Pond Par 3 (Hole 12)",
    noteTh: "พาร์ 3 ระยะ 194 หลา ตีเฉียงตะวันตกเฉียงใต้เลียบบึงน้ำเข้าสู่กรีนล้อมบังเกอร์คู่",
    noteEn: "Scenic 194-yard SW valley Par 3 skirting the lower pond to a twin-bunkered green.",
    doglegM: 0, teeElevM: -5.5, midElevM: -2.5, fwWidth: 18,
    demTeeM: 68, demGreenM: 73,
    mapPos: [0.704, 0.752],
    bunkers: [
      { t: 0.90, side: -14.5, rx: 7.2, rz: 4.8, rot: 0.25 },
      { t: 0.91, side: 14.5, rx: 7.2, rz: 4.8, rot: -0.25 },
    ],
    lakes: [],
    windRange: [4, 10],
  },
  {
    course: "B", num: 4, par: 4, blue: 383, white: 337, red: 313, hcp: 12,
    shapeTh: "พาร์ 4 ขอบหุบเขาใต้ (หลุม 13)", shapeEn: "South Ridge Corridor Par 4 (Hole 13)",
    noteTh: "พาร์ 4 โค้งขวาเลียบขอบด้านใต้สุดของโครงการ มุ่งตะวันตกเข้าสู่ปีกหุบเขาตะวันตกเฉียงใต้",
    noteEn: "383-yard dogleg-right along the southern boundary heading west into the SW valley wing.",
    doglegM: 22, teeElevM: 3.5, midElevM: 0.5, fwWidth: 31,
    demTeeM: 74, demGreenM: 79,
    mapPos: [0.625, 0.856],
    bunkers: [
      { t: 0.54, side: -17, rx: 7.2, rz: 4.8, rot: 0.2 },
      { t: 0.96, side: 15.5, rx: 6.8, rz: 4.6, rot: -0.25 },
    ],
    lakes: [],
    windRange: [4, 9],
  },
  {
    course: "B", num: 5, par: 4, blue: 373, white: 318, red: 239, hcp: 14,
    shapeTh: "พาร์ 4 มุ่งสู่ทะเลสาบตะวันตกเฉียงใต้ (หลุม 14)", shapeEn: "SW Lake Approach Par 4 (Hole 14)",
    noteTh: "พาร์ 4 สั้น 373 หลา มุ่งตะวันตกเฉียงเหนือสู่ทะเลสาบใหญ่ด้านตะวันตกเฉียงใต้และซุ้มพัก",
    noteEn: "Precision 373-yard WNW Par 4 leading straight to the iconic far-SW valley reservoir.",
    doglegM: -24, teeElevM: 1.5, midElevM: -1.0, fwWidth: 29,
    demTeeM: 79, demGreenM: 81,
    mapPos: [0.458, 0.864],
    bunkers: [
      { t: 0.54, side: -16, rx: 7.4, rz: 4.8, rot: 0.3 },
      { t: 0.95, side: 15, rx: 6.6, rz: 4.5, rot: -0.25 },
    ],
    lakes: [],
    windRange: [3, 9],
  },
  {
    course: "B", num: 6, par: 5, blue: 566, white: 489, red: 459, hcp: 6,
    shapeTh: "พาร์ 5 แอ่งหุบป่าตะวันออก 566 หลา (หลุม 15)", shapeEn: "566-Yd Upper Valley Par 5 (Hole 15)",
    noteTh: "พาร์ 5 ยาว 566 หลา ตีกลับทิศตะวันออกตามแนวบนของปีกหุบเขา เลียบขอบทะเลสาบตะวันตกเฉียงใต้",
    noteEn: "566-yard eastbound Par 5 sweeping back along the upper SW valley corridor.",
    doglegM: -30, sCurveM: 12, teeElevM: 5.0, midElevM: 1.0, fwWidth: 32,
    demTeeM: 78, demGreenM: 80,
    mapPos: [0.516, 0.808],
    bunkers: [
      { t: 0.45, side: -18, rx: 7.8, rz: 5.0, rot: 0.25 },
      { t: 0.76, side: 18, rx: 7.5, rz: 4.8, rot: -0.3 },
      { t: 0.96, side: -16, rx: 7.0, rz: 4.6, rot: 0.3 },
    ],
    lakes: [{ t: 0.82, side: 42, rx: 24, rz: 32 }],
    waterLevel: -2.2,
    windRange: [4, 10],
  },
  {
    course: "B", num: 7, par: 3, blue: 233, white: 185, red: 164, hcp: 16,
    shapeTh: "พาร์ 3 ยาวที่สุด 233 หลา (หลุม 16)", shapeEn: "233-Yd Valley Return Par 3 (Hole 16)",
    noteTh: "พาร์ 3 ยาวที่สุดในสนาม 233 หลา ตีขึ้นตะวันออกเฉียงเหนือกลับสู่แนวคลับเฮาส์",
    noteEn: "Longest Par 3 on the property (233 yds) climbing NNE out of the SW valley wing.",
    doglegM: 0, teeElevM: 4.0, midElevM: -1.5, fwWidth: 19,
    demTeeM: 80, demGreenM: 75,
    mapPos: [0.657, 0.721],
    bunkers: [
      { t: 0.94, side: -16.5, rx: 7.2, rz: 4.8, rot: 0.3 },
      { t: 0.96, side: 16.5, rx: 7.2, rz: 4.8, rot: -0.3 },
    ],
    lakes: [],
    windRange: [5, 11],
  },
  {
    course: "B", num: 8, par: 4, blue: 468, white: 374, red: 360, hcp: 4,
    shapeTh: "พาร์ 4 ขึ้นเหนือเลียบสระซ้าย 468 หลา (หลุม 17)", shapeEn: "468-Yd Lakeside Climb (Hole 17)",
    noteTh: "พาร์ 4 ยาว 468 หลา (HCP 4) ตีไต่ขึ้นเหนือฝั่งซ้ายสุดผ่านบึงน้ำข้างแฟร์เวย์",
    noteEn: "Testing 468-yard uphill Par 4 (HCP 4) climbing north past the western lakeside pond.",
    doglegM: 18, teeElevM: -5.0, midElevM: -2.2, fwWidth: 32,
    demTeeM: 75, demGreenM: 81,
    mapPos: [0.624, 0.587],
    bunkers: [
      { t: 0.56, side: 18, rx: 7.4, rz: 4.8, rot: -0.25 },
      { t: 0.95, side: -16, rx: 7.0, rz: 4.6, rot: 0.25 },
    ],
    lakes: [{ t: 0.55, side: -42, rx: 22, rz: 30 }],
    waterLevel: -2.2,
    windRange: [5, 11],
  },
  {
    course: "B", num: 9, par: 4, blue: 461, white: 413, red: 345, hcp: 8,
    shapeTh: "พาร์ 4 ปิดรอบข้างคลับเฮาส์ (หลุม 18)", shapeEn: "461-Yd Clubhouse Finale (Hole 18)",
    noteTh: "หลุม 18 ปิดคอร์สหุบเขา 461 หลา ตีขึ้นเหนือเคียงข้างคลับเฮาส์ตรงสู่กรีนใหญ่หน้าอาคาร",
    noteEn: "Grand 461-yard Hole 18 Valley finisher running directly alongside the clubhouse terrace.",
    doglegM: 10, teeElevM: -6.0, midElevM: -2.5, fwWidth: 33,
    demTeeM: 81, demGreenM: 76,
    mapPos: [0.606, 0.335],
    bunkers: [
      { t: 0.54, side: -18, rx: 7.6, rz: 5.0, rot: 0.2 },
      { t: 0.94, side: -15.5, rx: 7.0, rz: 4.6, rot: 0.25 },
      { t: 0.96, side: 16, rx: 7.0, rz: 4.6, rot: -0.25 },
    ],
    lakes: [{ t: 0.72, side: -42, rx: 22, rz: 36 }],
    waterLevel: -3.2,
    windRange: [5, 11],
  },
];

export const HOLES_27 = RAW_HOLES_27.map(buildHoleSpec);

export function getHoleById(id) {
  return HOLES_27.find((h) => h.id === id) || HOLES_27[2]; // Default to Signature C3 or C1
}

export function getCourseHoles(courseCode) {
  return HOLES_27.filter((h) => h.course === courseCode);
}

export const I18N = {
  th: {
    brandSub: "แปลนจริง 27 หลุม · เพชรบุรี",
    btn27Holes: "แปลน 27 หลุม",
    btnBook: "จองสนาม",
    btnTakeShot: "TAKE SHOT · ลากตี",
    btnAimMode: "เล็งเป้าบนสนาม",
    btnDroneCam: "มุมโดรน",
    btnNextHole: "หลุมถัดไป →",
    btnScorecard: "การ์ดสกอร์ & แชร์",
    btnRetry: "ตีใหม่",
    aimTip: "ลากวงเป้าบนสนามเพื่อกำหนดจุดตก · กด TAKE SHOT เพื่อลากลูกตี",
    slingTip: "กดค้างลากลูกถอยหลัง = แรงตี · ลากซ้าย/ขวา = ดัดโค้ง · ปล่อยตอนเข็มอยู่จุดทอง!",
    puttTip: "บนกรีนแล้ว · ลากเล็งชดเชยความเอียง แล้วดึงลูกลงเพื่อพัตต์",
    perfectShot: "PERFECT SHOT!",
    greatLeft: "GREAT LEFT",
    greatRight: "GREAT RIGHT",
    goodShot: "GOOD SHOT",
    overpowerWarn: "OVERPOWER!",
    waterHazard: "ตกน้ำ! (+1 ปรับแต้ม)",
    bunkerLie: "บังเกอร์ทราย",
    onGreen: "ออนกรีน! พร้อมพัตต์",
    holeInOne: "HOLE-IN-ONE!",
    albatross: "ALBATROSS!",
    eagle: "EAGLE!",
    birdie: "BIRDIE!",
    par: "PAR",
    bogey: "BOGEY",
    doublePlus: "DOUBLE+",
    mapModalTitle: "แผนผังสนามจริง 27 หลุม — แก่งกระจาน คันทรี่ คลับ",
    mapModalSub: "อ้างอิงสกอร์การ์ดจริง (Blue/White/Red) และภูมิประเทศจริงจากภาพดาวเทียม + SRTM (54–108 ม.) · กดเลือกหลุมเพื่อเข้าเล่นทันที",
    mapNote: "หมายเหตุทางเทคนิค: ระยะหลุม, Par, HCP และแนว 3 คอร์สอ้างอิงสกอร์การ์ดจริงและภาพถ่ายดาวเทียม ส่วนลอนกรีนและบังเกอร์จำลองเชิงพาราเมตริก (รองรับอัปเดตไฟล์ CAD/LiDAR สนามจริงได้ทันที)",
    shareTitle: "การ์ดสถิติแก่งกระจาน 27 หลุม",
    shareSub: "คัดลอกผลแบบ Emoji ส่งกลุ่ม LINE ก๊วนกอล์ฟใน 1 คลิก หรือดาวน์โหลดการ์ด 1080×1350 (PNG)",
    copyEmoji: "คัดลอกผล Emoji (ส่ง LINE)",
    copiedEmoji: "คัดลอกผล Emoji แล้ว!",
    downloadPng: "ดาวน์โหลดการ์ด PNG",
    copyLink: "คัดลอกลิงก์ท้าเพื่อน",
    copiedLink: "คัดลอกลิงก์แล้ว!",
    voucherBadge: "CAMPAIGN PREVIEW · พร้อมเชื่อมต่อ LINE OA / POS สนาม",
    voucherNote: "รหัสตัวอย่างสำหรับแคมเปญการตลาด (Demo Code) — พร้อมเชื่อมระบบยืนยันสิทธิ์กับสนามจริง",
    bookTitle: "จองออกรอบ & แพ็กเกจ Stay & Play",
    callClub: "โทรจองสนาม 081-585-3499",
    openMaps: "เปิดพิกัด Google Maps",
    challengerBanner: (name, holeId, scoreStr) =>
      `คำท้าจาก ${name} (หลุม ${holeId} · ${scoreStr}) — รับคำท้าดวลสกอร์!`,
    acceptChallenge: "เล่นเลย →",
  },
  en: {
    brandSub: "Real 27-Hole Layout · Phetchaburi",
    btn27Holes: "27 Holes Map",
    btnBook: "Book",
    btnTakeShot: "TAKE SHOT · SLING",
    btnAimMode: "Adjust Target",
    btnDroneCam: "Drone",
    btnNextHole: "Next Hole →",
    btnScorecard: "Scorecard & Share",
    btnRetry: "Retry",
    aimTip: "Drag the bullseye ring onto the fairway/green · Tap TAKE SHOT to pull & release",
    slingTip: "Pull ball DOWN = Power · Drag LEFT/RIGHT = Curl · Release at GOLD center!",
    puttTip: "On the green · Read slope break dots, pull back and release cleanly",
    perfectShot: "PERFECT SHOT!",
    greatLeft: "GREAT LEFT",
    greatRight: "GREAT RIGHT",
    goodShot: "GOOD SHOT",
    overpowerWarn: "OVERPOWER!",
    waterHazard: "WATER HAZARD (+1)",
    bunkerLie: "SAND BUNKER",
    onGreen: "ON THE GREEN!",
    holeInOne: "HOLE-IN-ONE!",
    albatross: "ALBATROSS!",
    eagle: "EAGLE!",
    birdie: "BIRDIE!",
    par: "PAR",
    bogey: "BOGEY",
    doublePlus: "DOUBLE+",
    mapModalTitle: "Kaeng Krachan 27-Hole Real Estate Plan",
    mapModalSub: "Official scorecard Par/Yardages + satellite-aligned 3-course routing (SRTM 54–108m relief). Tap any hole to play immediately.",
    mapNote: "Technical transparency: Par, yardages, HCP, and 3-loop routing match official scorecards & satellite topography; micro green undulations are parametric and CAD/LiDAR-ready.",
    shareTitle: "Kaeng Krachan 27-Hole Scorecard",
    shareSub: "Copy 1-tap Wordle-style Emoji results for LINE / WhatsApp or save a 1080×1350 editorial PNG card.",
    copyEmoji: "Copy Emoji Scorecard",
    copiedEmoji: "Emoji Copied!",
    downloadPng: "Download PNG Card",
    copyLink: "Copy Challenge Link",
    copiedLink: "Link Copied!",
    voucherBadge: "CAMPAIGN PREVIEW · READY FOR CLUB POS / LINE OA",
    voucherNote: "Prototype campaign reward code (demo) — ready to bind to official club booking verification.",
    bookTitle: "Tee-Time & Stay & Play Booking",
    callClub: "Call Pro Shop 081-585-3499",
    openMaps: "Open Google Maps Directions",
    challengerBanner: (name, holeId, scoreStr) =>
      `Challenge from ${name} (Hole ${holeId} · ${scoreStr}) — Beat their score!`,
    acceptChallenge: "Play Now →",
  },
};
