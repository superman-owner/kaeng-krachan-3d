// ============================================================================
// KAENG KRACHAN COUNTRY CLUB & RESORT — REAL 27-HOLE MASTERPLAN DATASET
// Verified Scorecards (Blue / White / Red / Gold Yardages, Par, Stroke Index)
// Satellite-Aligned Routing:
//   - Course A (Lake, East Reservoir Basin):  9H Par 36 | Blue 3,663 / White 3,271 yds
//   - Course B (Valley, South Wooded Bowl):   9H Par 36 | Blue 3,668 / White 3,156 yds
//   - Course C (Mountain, West Nicklaus Ridge): 9H Par 36 | Gold 3,264 / Blue 3,114 / White 2,945 yds
// Real SRTM Elevation Relief: 54m (East Lakes) -> 108m (West Mountain Foothills)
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
    blueTotal: 3114,
    whiteTotal: 2945,
    goldTotal: 3264,
    zoneLabelTh: "สันเขาป่าตะวันตก · สูง 82–108 ม.",
    zoneLabelEn: "West Jungle Foothills · 82–108m Elev",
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
    return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u };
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
    const c = sampleCenter(lk.t);
    return {
      x: c.x + lk.side,
      z: c.z,
      rx: lk.rx || 36,
      rz: lk.rz || 42,
      rot: lk.rot || 0,
    };
  });

  const courseMeta = COURSES_META[raw.course];
  return {
    ...raw,
    id: `${raw.course}${raw.num}`,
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
  // Official Scorecard: Par 36 | Gold 3,264 | Blue 3,114 | White 2,945 | Red 2,542
  // --------------------------------------------------------------------------
  {
    course: "C", num: 1, par: 4, gold: 389, blue: 374, white: 357, red: 327, hcp: 5,
    shapeTh: "ด็อกเลกซ้ายลงเนิน", shapeEn: "Downhill Dogleg Left",
    noteTh: "เปิดคอร์ส Jack Nicklaus ตีลงเนินกว้างสู่แฟร์เวย์สันเขา มีบังเกอร์ดักด้านขวา",
    noteEn: "Dramatic downhill opener off the Nicklaus ridge with fairway bunker guarding the right.",
    doglegM: -26, teeElevM: 11.5, midElevM: 3.5, fwWidth: 32,
    mapPos: [0.39, 0.37],
    bunkers: [
      { t: 0.54, side: 19, rx: 7.5, rz: 5.5, rot: 0.25 },
      { t: 0.96, side: -16, rx: 6.8, rz: 4.5, rot: 0.35 },
      { t: 0.99, side: 15, rx: 6.2, rz: 4.6, rot: -0.2 },
    ],
    lakes: [],
    windRange: [5, 11],
  },
  {
    course: "C", num: 2, par: 3, gold: 179, blue: 160, white: 140, red: 93, hcp: 9,
    shapeTh: "พาร์ 3 ข้ามหุบป่า", shapeEn: "Jungle Canyon Par 3",
    noteTh: "ทีออฟบนหน้าผาป่าดิบ ตีลงเนิน -36 ฟุตสู่กรีน 2 ชั้นล้อมบังเกอร์สไตล์ Nicklaus",
    noteEn: "Elevated cliff tee playing -36 ft downhill across jungle ravine to a two-tiered Nicklaus green.",
    doglegM: 0, teeElevM: 11.0, midElevM: -6.0, fwWidth: 16,
    mapPos: [0.31, 0.34],
    bunkers: [
      { t: 0.94, side: -16.5, rx: 7.2, rz: 4.8, rot: 0.3, depth: 1.35 },
      { t: 0.97, side: 16.5, rx: 6.6, rz: 5.0, rot: -0.25, depth: 1.3 },
      { t: 1.05, side: -2, rx: 8.0, rz: 4.0, rot: 0.05, depth: 1.2 },
    ],
    lakes: [{ t: 0.50, side: 0, rx: 72, rz: 24 }],
    waterLevel: -7.5,
    windRange: [6, 13],
  },
  {
    course: "C", num: 3, par: 5, gold: 507, blue: 492, white: 472, red: 434, hcp: 1,
    signature: true,
    shapeTh: "ซิกเนเจอร์ พาร์ 5 โค้งซ้ายสันเขา", shapeEn: "Signature Sweeping Left Par 5",
    noteTh: "หลุมซิกเนเจอร์อันดับ 1 (HCP 1) ออกแบบโดย Jack Nicklaus โค้งซ้ายเลาะแนวป่าแก่งกระจานพร้อมบังเกอร์ดักและกรีน 2 ชั้น",
    noteEn: "Signature Hole #1 (HCP 1) by Jack Nicklaus — sweeps left through dense forest ridges to a defended two-tier green.",
    doglegM: -46, sCurveM: -12, teeElevM: 13.5, midElevM: 4.0, fwWidth: 31,
    mapPos: [0.22, 0.32],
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
    course: "C", num: 4, par: 4, gold: 407, blue: 382, white: 361, red: 331, hcp: 4,
    shapeTh: "พาร์ 4 แนวสันเขาแคบ", shapeEn: "Ridge Corridor Par 4",
    noteTh: "แฟร์เวย์แคบขนาบป่าสองข้าง ต้องวางทีช็อตแม่นยำก่อนขึ้นกรีนยกสูง",
    noteEn: "Tight forest-lined corridor requiring an accurate tee shot into an elevated plateau green.",
    doglegM: 22, teeElevM: 6.0, midElevM: -2.0, fwWidth: 28,
    mapPos: [0.24, 0.40],
    bunkers: [
      { t: 0.58, side: 17, rx: 7.4, rz: 4.6, rot: -0.3 },
      { t: 0.96, side: -15.5, rx: 6.8, rz: 4.6, rot: 0.2 },
    ],
    lakes: [],
    windRange: [5, 11],
  },
  {
    course: "C", num: 5, par: 5, gold: 465, blue: 445, white: 430, red: 354, hcp: 2,
    shapeTh: "พาร์ 5 สันเขาฝั่งตะวันตก", shapeEn: "West Crest Risk-Reward Par 5",
    noteTh: "พาร์ 5 ระยะลุ้น 2 ออนตามแนวสันเขาตะวันตก แต่บังเกอร์หน้ากรีนและเหวป่าด้านซ้ายพร้อมลงโทษ",
    noteEn: "Reachable western-ridge Par 5 offering high risk-reward eagle attempts over deep guardian bunkers.",
    doglegM: -32, sCurveM: 18, teeElevM: 9.5, midElevM: 2.0, fwWidth: 30,
    mapPos: [0.19, 0.54],
    bunkers: [
      { t: 0.48, side: 18, rx: 8.0, rz: 5.0, rot: 0.2 },
      { t: 0.88, side: -15, rx: 7.6, rz: 5.0, rot: 0.35 },
      { t: 0.94, side: 15.5, rx: 7.0, rz: 4.6, rot: -0.3 },
    ],
    lakes: [],
    windRange: [6, 12],
  },
  {
    course: "C", num: 6, par: 4, gold: 355, blue: 351, white: 330, red: 210, hcp: 6,
    shapeTh: "พาร์ 4 โค้งขวาขึ้นเนิน", shapeEn: "Uphill Dogleg Right Par 4",
    noteTh: "พาร์ 4 สั้นด็อกเลกขวา สามารถตัดโค้งด้วยไดรเวอร์หรือวางเหล็กปลอดภัยหน้าโค้ง",
    noteEn: "Strategic short dogleg right — cut the forest corner with Driver or lay up cleanly to the bend.",
    doglegM: 34, teeElevM: -5.5, midElevM: -2.0, fwWidth: 29,
    mapPos: [0.27, 0.62],
    bunkers: [
      { t: 0.52, side: 16, rx: 7.5, rz: 4.8, rot: -0.4 },
      { t: 0.95, side: -15, rx: 6.5, rz: 4.5, rot: 0.2 },
    ],
    lakes: [],
    windRange: [4, 10],
  },
  {
    course: "C", num: 7, par: 3, gold: 142, blue: 125, white: 105, red: 92, hcp: 8,
    shapeTh: "พาร์ 3 กรีนเกาะเนิน", shapeEn: "Short Plateau Par 3",
    noteTh: "พาร์ 3 สั้น 125 หลาที่ต้องควบคุมเวดจ์และสปินให้หยุดบนกรีนลาดเอียง",
    noteEn: "Precision 125-yard wedge Par 3 demanding clean backspin on a sloped elevated green.",
    doglegM: 0, teeElevM: 5.5, midElevM: -3.0, fwWidth: 16,
    mapPos: [0.36, 0.51],
    bunkers: [
      { t: 0.95, side: -15, rx: 6.5, rz: 4.6, rot: 0.35 },
      { t: 0.95, side: 15.5, rx: 6.5, rz: 4.6, rot: -0.35 },
    ],
    lakes: [{ t: 0.58, side: -28, rx: 28, rz: 30 }],
    waterLevel: -3.5,
    windRange: [5, 11],
  },
  {
    course: "C", num: 8, par: 4, gold: 385, blue: 367, white: 350, red: 325, hcp: 7,
    shapeTh: "พาร์ 4 แฟร์เวย์เล่นระดับ", shapeEn: "Terraced Mountain Par 4",
    noteTh: "แฟร์เวย์เล่นระดับสองชั้นมุ่งหน้ากลับสู่เนินคลับเฮาส์",
    noteEn: "Undulating two-step fairway winding back across the hillside toward the central ridge.",
    doglegM: -20, teeElevM: 4.5, midElevM: -1.5, fwWidth: 30,
    mapPos: [0.39, 0.45],
    bunkers: [
      { t: 0.56, side: -17, rx: 7.2, rz: 4.8, rot: 0.2 },
      { t: 0.96, side: 16, rx: 6.8, rz: 4.6, rot: -0.25 },
    ],
    lakes: [],
    windRange: [4, 10],
  },
  {
    course: "C", num: 9, par: 4, gold: 435, blue: 418, white: 400, red: 376, hcp: 3,
    shapeTh: "พาร์ 4 ปิดคอร์สขึ้นเนิน", shapeEn: "Championship Uphill Closer",
    noteTh: "หลุมปิดคอร์สภูเขา 418 หลา ตีขึ้นเนินสู่กรีนหน้าคลับเฮาส์ที่บังเกอร์ขนาบสองด้าน",
    noteEn: "Demanding 418-yard uphill finisher climbing back to the clubhouse green flanked by deep bunkers.",
    doglegM: 18, teeElevM: -7.5, midElevM: -3.5, fwWidth: 31,
    mapPos: [0.47, 0.38],
    bunkers: [
      { t: 0.54, side: 18, rx: 7.5, rz: 5.0, rot: -0.2 },
      { t: 0.94, side: -15.5, rx: 7.0, rz: 4.8, rot: 0.25 },
      { t: 0.96, side: 16, rx: 6.8, rz: 4.6, rot: -0.3 },
    ],
    lakes: [],
    windRange: [5, 12],
  },

  // --------------------------------------------------------------------------
  // COURSE A: LAKE COURSE (CHERD BUNYARATAVEJ, 1994) — East Reservoir Basin
  // Official Scorecard: Par 36 | Blue 3,663 | White 3,271 | Red 2,912
  // --------------------------------------------------------------------------
  {
    course: "A", num: 1, par: 4, blue: 368, white: 322, red: 262, hcp: 13,
    shapeTh: "พาร์ 4 เปิดคอร์สริมน้ำ", shapeEn: "Lakeside Parkland Opener",
    noteTh: "แฟร์เวย์เปิดกว้างจากเนินคลับเฮาส์สู่โซนทะเลสาบด้านตะวันออก",
    noteEn: "Generous parkland opener descending from the clubhouse spine toward the eastern lakes.",
    doglegM: 14, teeElevM: 5.0, midElevM: 1.5, fwWidth: 36,
    mapPos: [0.58, 0.42],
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
    shapeTh: "พาร์ 4 เลียบอ่างเก็บน้ำ", shapeEn: "Reservoir Edge Par 4",
    noteTh: "น้ำขนาบด้านขวาตลอดช่วงแอพโพรช ต้องคุมทิศไม่ให้ลูกเฟดลงน้ำ",
    noteEn: "Water flanks the right side through the approach — guard against fading shots.",
    doglegM: -18, teeElevM: 2.0, midElevM: 0.8, fwWidth: 34,
    mapPos: [0.64, 0.46],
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
    shapeTh: "พาร์ 5 มาราธอน 579 หลา", shapeEn: "579-Yard Lakeside Monster Par 5",
    noteTh: "หลุมยาวและยากที่สุดของ Lake Course (579 หลา · HCP 1) เลียบแนวอ่างเก็บน้ำตะวันออก",
    noteEn: "Longest & toughest test on the Lake Course (579 yds, HCP 1) curving beside the eastern reservoir.",
    doglegM: 36, sCurveM: -16, teeElevM: 3.0, midElevM: 1.0, fwWidth: 35,
    mapPos: [0.67, 0.56],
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
    shapeTh: "พาร์ 3 ข้ามทะเลสาบ", shapeEn: "Signature Lake Carry Par 3",
    noteTh: "ตีข้ามผืนน้ำกว้างสู่กรีนริมทะเลสาบ ลมเย็นพัดขวางเปลี่ยนระยะเหล็กทุกช็อต",
    noteEn: "Full carry over shimmering reservoir water to a guarded lakeside peninsula green.",
    doglegM: 0, teeElevM: 2.8, midElevM: -2.8, fwWidth: 16,
    mapPos: [0.76, 0.57],
    bunkers: [
      { t: 1.02, side: 16.5, rx: 6.4, rz: 4.4, rot: -0.3, depth: 0.75 },
      { t: 1.04, side: -15.5, rx: 6.2, rz: 4.2, rot: 0.25, depth: 0.75 },
    ],
    lakes: [{ t: 0.48, side: 0, rx: 95, rz: 46 }],
    waterLevel: -1.25,
    windRange: [6, 14],
  },
  {
    course: "A", num: 5, par: 5, blue: 554, white: 530, red: 441, hcp: 5,
    shapeTh: "พาร์ 5 โค้งอ่าวตะวันออกเฉียงใต้", shapeEn: "Southeast Bay Par 5",
    noteTh: "พาร์ 5 ระยะ 554 หลา โค้งซ้ายตามแนวสระน้ำด้านใต้ ต้องวางเลย์อัปข้ามแนวน้ำเข้าสู่กรีน",
    noteEn: "554-yard sweeping left Par 5 wrapping around the southern water hazard toward a protected green.",
    doglegM: -38, sCurveM: 12, teeElevM: 2.5, midElevM: 0.5, fwWidth: 34,
    mapPos: [0.78, 0.68],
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
    shapeTh: "พาร์ 4 ยาวข้ามลำน้ำ", shapeEn: "Long Water-Guard Par 4",
    noteTh: "พาร์ 4 ยาว 459 หลา ตีผ่านช่องลมริมสระน้ำเข้าสู่กรีนที่เปิดรับด้านหน้า",
    noteEn: "Stout 459-yard Par 4 skirting a lateral pond with an inviting front-apron approach.",
    doglegM: 16, teeElevM: 1.5, midElevM: 0.5, fwWidth: 33,
    mapPos: [0.71, 0.76],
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
    shapeTh: "พาร์ 3 ยาว 211 หลา", shapeEn: "Championship 211-Yd Par 3",
    noteTh: "พาร์ 3 ยาวต้องใช้ไฮบริดหรือเหล็กยาวข้ามแนวน้ำหน้ากรีน",
    noteEn: "Testing 211-yard long-iron Par 3 requiring a bold carry over front-right water.",
    doglegM: 0, teeElevM: 2.0, midElevM: -1.8, fwWidth: 18,
    mapPos: [0.69, 0.67],
    bunkers: [
      { t: 0.96, side: -16, rx: 7.0, rz: 4.6, rot: 0.3, depth: 0.85 },
      { t: 1.03, side: 6, rx: 7.2, rz: 4.2, rot: -0.1, depth: 0.85 },
    ],
    lakes: [{ t: 0.62, side: 28, rx: 38, rz: 36 }],
    waterLevel: -1.35,
    windRange: [6, 13],
  },
  {
    course: "A", num: 8, par: 4, blue: 441, white: 390, red: 349, hcp: 9,
    shapeTh: "พาร์ 4 ริมบึงคู่", shapeEn: "Twin-Pond Par 4",
    noteTh: "แฟร์เวย์ตรงยาว 441 หลา ขนาบด้วยแนวต้นไม้และบึงน้ำฝั่งขวา",
    noteEn: "Classic 441-yard straightaway Par 4 framed by mature parkland trees and right-side water.",
    doglegM: -14, teeElevM: 0.0, midElevM: 0.5, fwWidth: 33,
    mapPos: [0.62, 0.63],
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
    shapeTh: "พาร์ 4 ปิดคอร์ส 484 หลา", shapeEn: "484-Yd Clubhouse Return Par 4",
    noteTh: "หลุมปิดคอร์สทะเลสาบระยะแชมเปียนชิพ 484 หลา ไต่เนินกลับสู่คลับเฮาส์",
    noteEn: "Demanding 484-yard finishing Par 4 climbing gently back to the central clubhouse.",
    doglegM: 12, teeElevM: -4.5, midElevM: -2.0, fwWidth: 34,
    mapPos: [0.56, 0.53],
    bunkers: [
      { t: 0.52, side: -18, rx: 7.6, rz: 5.0, rot: 0.2 },
      { t: 0.94, side: -15.5, rx: 6.8, rz: 4.6, rot: 0.3 },
      { t: 0.96, side: 16, rx: 6.8, rz: 4.6, rot: -0.3 },
    ],
    lakes: [],
    windRange: [5, 12],
  },

  // --------------------------------------------------------------------------
  // COURSE B: VALLEY COURSE (CHERD BUNYARATAVEJ, 1994) — South Wooded Bowl
  // Official Scorecard: Par 36 | Blue 3,668 | White 3,156 | Red 2,772
  // --------------------------------------------------------------------------
  {
    course: "B", num: 1, par: 5, blue: 579, white: 530, red: 434, hcp: 2,
    shapeTh: "พาร์ 5 หุบเขายาว 579 หลา", shapeEn: "579-Yd Valley Floor Par 5",
    noteTh: "พาร์ 5 เปิดคอร์สหุบเขายาว 579 หลา ตีลงสู่หุบป่าทิศใต้ที่แฟร์เวย์เป็นลอนคลื่น",
    noteEn: "Sweeping 579-yard Par 5 descending into the wooded southern valley bowl.",
    doglegM: 28, sCurveM: -18, teeElevM: 6.5, midElevM: 1.5, fwWidth: 33,
    mapPos: [0.54, 0.68],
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
    shapeTh: "พาร์ 4 โค้งขวาแนวไผ่", shapeEn: "Bamboo Grove Dogleg Right",
    noteTh: "แฟร์เวย์โค้งขวาล้อมด้วยป่าไผ่และไม้ใหญ่ ระวังบังเกอร์ดักในโค้ง",
    noteEn: "Rolling dogleg right framed by dense native valley trees and inside corner bunkering.",
    doglegM: 28, teeElevM: 2.0, midElevM: -0.5, fwWidth: 31,
    mapPos: [0.60, 0.77],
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
    shapeTh: "พาร์ 3 หุบเขาแอมฟิเธียเตอร์", shapeEn: "Valley Amphitheater Par 3",
    noteTh: "พาร์ 3 ระยะ 194 หลา ตีขึ้นเนิน +18 ฟุตผ่านหุบเขาเขียวขจีเข้าสู่กรีนล้อมบังเกอร์คู่",
    noteEn: "Scenic 194-yard uphill amphitheater Par 3 (+18 ft) defended by twin front-side bunkers.",
    doglegM: 0, teeElevM: -5.5, midElevM: -2.5, fwWidth: 18,
    mapPos: [0.68, 0.84],
    bunkers: [
      { t: 0.90, side: -14.5, rx: 7.2, rz: 4.8, rot: 0.25 },
      { t: 0.91, side: 14.5, rx: 7.2, rz: 4.8, rot: -0.25 },
    ],
    lakes: [],
    windRange: [4, 10],
  },
  {
    course: "B", num: 4, par: 4, blue: 383, white: 337, red: 313, hcp: 12,
    shapeTh: "พาร์ 4 หุบเขาตะวันออก-ตก", shapeEn: "South Ridge Corridor Par 4",
    noteTh: "พาร์ 4 ระยะกลางพาดแนวตะวันออก-ตกบริเวณขอบล่างสุดของโครงการ",
    noteEn: "Mid-length East-West valley Par 4 running along the scenic southern ridge perimeter.",
    doglegM: -22, teeElevM: 3.5, midElevM: 0.5, fwWidth: 31,
    mapPos: [0.55, 0.85],
    bunkers: [
      { t: 0.54, side: -17, rx: 7.2, rz: 4.8, rot: 0.2 },
      { t: 0.96, side: 15.5, rx: 6.8, rz: 4.6, rot: -0.25 },
    ],
    lakes: [],
    windRange: [4, 9],
  },
  {
    course: "B", num: 5, par: 4, blue: 373, white: 318, red: 239, hcp: 14,
    shapeTh: "พาร์ 4 หักศอกซ้าย", shapeEn: "Tight Valley Dogleg Left",
    noteTh: "พาร์ 4 สั้น 373 หลา เน้นการวางเหล็กหรือไม้ 3 ที่แม่นยำมากกว่าความแรง",
    noteEn: "Precision 373-yard dogleg left rewarding smart placement over brute driver power.",
    doglegM: -30, teeElevM: 1.5, midElevM: -1.0, fwWidth: 29,
    mapPos: [0.43, 0.84],
    bunkers: [
      { t: 0.54, side: -16, rx: 7.4, rz: 4.8, rot: 0.3 },
      { t: 0.95, side: 15, rx: 6.6, rz: 4.5, rot: -0.25 },
    ],
    lakes: [],
    windRange: [3, 9],
  },
  {
    course: "B", num: 6, par: 5, blue: 566, white: 489, red: 459, hcp: 6,
    shapeTh: "พาร์ 5 แอ่งหุบป่า 566 หลา", shapeEn: "566-Yd Rainforest Bowl Par 5",
    noteTh: "พาร์ 5 ยาว 566 หลา โอบล้อมด้วยเนินป่าหุบเขา สปินคอนโทรลช็อตที่ 3 สำคัญมาก",
    noteEn: "566-yard Par 5 carving through the deep rainforest bowl where third-shot wedge spin shines.",
    doglegM: 34, sCurveM: -14, teeElevM: 5.0, midElevM: 1.0, fwWidth: 32,
    mapPos: [0.48, 0.77],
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
    shapeTh: "พาร์ 3 ยาวที่สุด 233 หลา", shapeEn: "233-Yd Championship Long Par 3",
    noteTh: "พาร์ 3 ยาวที่สุดในสนาม 233 หลา (หมุดน้ำเงิน) ต้องใช้ 3 Wood หรือเหล็กยาวตีแม่นกลางกรีน",
    noteEn: "Longest Par 3 on the property (233 yds from Blue) demanding a confident wood or long-iron strike.",
    doglegM: 0, teeElevM: 4.0, midElevM: -1.5, fwWidth: 19,
    mapPos: [0.56, 0.72],
    bunkers: [
      { t: 0.94, side: -16.5, rx: 7.2, rz: 4.8, rot: 0.3 },
      { t: 0.96, side: 16.5, rx: 7.2, rz: 4.8, rot: -0.3 },
    ],
    lakes: [],
    windRange: [5, 11],
  },
  {
    course: "B", num: 8, par: 4, blue: 468, white: 374, red: 360, hcp: 4,
    shapeTh: "พาร์ 4 ขึ้นสันกลาง 468 หลา", shapeEn: "468-Yd Central Spine Climb",
    noteTh: "พาร์ 4 ยาว 468 หลา (HCP 4) ตีไต่แนวสันกลางขึ้นทิศเหนือมุ่งสู่คลับเฮาส์",
    noteEn: "Testing 468-yard uphill Par 4 (HCP 4) climbing north along the central clubhouse ridge.",
    doglegM: -16, teeElevM: -5.0, midElevM: -2.2, fwWidth: 32,
    mapPos: [0.53, 0.61],
    bunkers: [
      { t: 0.56, side: 18, rx: 7.4, rz: 4.8, rot: -0.25 },
      { t: 0.95, side: -16, rx: 7.0, rz: 4.6, rot: 0.25 },
    ],
    lakes: [],
    windRange: [5, 11],
  },
  {
    course: "B", num: 9, par: 4, blue: 461, white: 413, red: 345, hcp: 8,
    shapeTh: "พาร์ 4 ปิดรอบหน้าคลับเฮาส์", shapeEn: "461-Yd Valley Finale",
    noteTh: "หลุมปิดคอร์สหุบเขา 461 หลา ลัดเลาะแนวต้นไม้ขึ้นสู่กรีนใหญ่หน้าคลับเฮาส์",
    noteEn: "Grand 461-yard Valley finisher framed by tall trees leading straight to the clubhouse terrace.",
    doglegM: 14, teeElevM: -6.0, midElevM: -2.5, fwWidth: 33,
    mapPos: [0.51, 0.50],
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
