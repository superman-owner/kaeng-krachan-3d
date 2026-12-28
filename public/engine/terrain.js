import * as THREE from "three";

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
function hash2(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}
function valueNoise2(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}
function fbm(x, z, octaves = 3) {
  let sum = 0, amp = 0.5, freq = 1.0;
  for (let i = 0; i < octaves; i++) {
    sum += (valueNoise2(x * freq, z * freq) - 0.5) * 2.0 * amp;
    freq *= 2.02;
    amp *= 0.5;
  }
  return sum;
}

/**
 * Closest point on multi-segment hole centerline spline (supports Par 3, Par 4, Par 5 doglegs!).
 * Returns { dist, signedDist, tNorm, width, elev, cx, cz, tx, tz }.
 */
export function closestOnSpline(waypoints, x, z) {
  let bestDistSq = Infinity;
  let bestT = 0;
  let bestW = 28;
  let bestElev = 0;
  let bestCx = 0;
  let bestCz = 0;
  let bestTx = 0;
  let bestTz = -1;
  const segCount = waypoints.length - 1;

  for (let i = 0; i < segCount; i++) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const abLenSq = abx * abx + abz * abz || 1;
    const u = clamp(((x - a.x) * abx + (z - a.z) * abz) / abLenSq, 0, 1);
    const px = a.x + abx * u;
    const pz = a.z + abz * u;
    const dSq = (x - px) * (x - px) + (z - pz) * (z - pz);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestT = (i + u) / segCount;
      bestW = a.w + (b.w - a.w) * u;
      bestElev = a.elev + (b.elev - a.elev) * u;
      bestCx = px;
      bestCz = pz;
      const abLen = Math.sqrt(abLenSq) || 1;
      bestTx = abx / abLen;
      bestTz = abz / abLen;
    }
  }
  const dist = Math.sqrt(bestDistSq);
  // Right-hand lateral perpendicular to tangent (tx, tz) is (-tz, tx)
  const signedDist = (x - bestCx) * (-bestTz) + (z - bestCz) * bestTx;
  return {
    dist,
    signedDist,
    tNorm: bestT,
    width: bestW,
    elev: bestElev,
    cx: bestCx,
    cz: bestCz,
    tx: bestTx,
    tz: bestTz,
  };
}

/**
 * Continuous 27-Hole Spline Terrain Heightfield & Surface Classifier.
 * Shared identically by the 3D terrain mesh and 120Hz golf ball physics engine.
 */
export function sampleTerrain(hole, x, z) {
  const tee = hole.tee;
  const gc = hole.greenCenter;
  const sp = closestOnSpline(hole.waypoints, x, z);

  // 1. Flat Tee Pad Mask
  const teeDx = Math.abs(x - tee.x);
  const teeDz = Math.abs(z - tee.z);
  const teeBoxDist = Math.max(teeDx - 6.0, teeDz - 4.8);
  const teeMask = 1.0 - smoothstep(0.0, 10.5, Math.max(0, teeBoxDist));
  const isTee = teeDx <= 6.2 && teeDz <= 5.0;

  // 2. Organic Kidney-Shaped Multi-Tier Green Mask
  const gx = (x - gc.x) / hole.greenRadiusX;
  const gz = (z - gc.z) / hole.greenRadiusZ;
  const ang = Math.atan2(gz, gx);
  const organic = 1.0 + 0.08 * Math.sin(ang * 2.0 + 0.7) + 0.045 * Math.cos(ang * 3.0 - 0.3);
  const gDist = Math.hypot(gx, gz) / organic;
  const greenMask = 1.0 - smoothstep(0.92, 1.55, gDist);
  const isGreen = gDist <= 1.0;
  const isFringe = !isGreen && gDist <= 1.24;

  // Undulating multi-tier green elevation (reference around y = 0m)
  const sl = hole.slopeProfile;
  const tierBlend = smoothstep(gc.z - 3.8, gc.z + 3.8, z);
  const greenH =
    (x - gc.x) * sl.tiltX +
    (z - gc.z) * sl.tiltZ -
    tierBlend * sl.tierDrop +
    0.16 * Math.sin((x - gc.x) * 0.16) * Math.cos((z - gc.z) * 0.16);

  // 3. Fairway Corridor & Surrounding Course Archetype Hills (SRTM-calibrated!)
  const halfFw = sp.width * 0.5;
  const isFairway =
    hole.par === 3
      ? sp.dist < halfFw * 0.72 && sp.tNorm > 0.72
      : sp.dist <= halfFw && sp.tNorm > 0.05 && sp.tNorm < 0.96;

  // Smooth elevation along spline + surrounding Kaeng Krachan mountains / valley walls
  let y = sp.elev;
  const edgeFactor = smoothstep(halfFw + 4.0, halfFw + 78.0, sp.dist);
  const macroNoise = fbm(x * 0.014 + hole.num * 1.7, z * 0.014 - hole.num * 0.9, 4) * 0.5 + 0.5;
  const microRoll = fbm(x * 0.042, z * 0.042, 2);

  if (hole.course === "C") {
    // Mountain Course (Jack Nicklaus): dramatic steep jungle mountain foothills flanking corridor
    y += edgeFactor * (14.0 + 54.0 * macroNoise) + microRoll * (isFairway ? 0.55 : 1.8);
    if (hole.par === 3 && sp.tNorm > 0.15 && sp.tNorm < 0.80) {
      y -= Math.sin(((sp.tNorm - 0.15) / 0.65) * Math.PI) * 9.5;
    }
  } else if (hole.course === "A") {
    // Lake Course: gentle parkland rolling banks with distant low hills
    y += edgeFactor * (6.0 + 28.0 * macroNoise) + microRoll * (isFairway ? 0.35 : 0.95);
  } else {
    // Valley Course: lush amphitheater rainforest valley ridges embracing rolling fairways
    y += edgeFactor * (10.0 + 38.0 * macroNoise) + microRoll * (isFairway ? 0.50 : 1.35);
  }

  // Carve smooth Lake / Reservoir basins defined on this hole (each with its own local lk.waterY!)
  let insideLakeWaterY = null;
  for (const lk of hole.lakes) {
    const dx = x - lk.x;
    const dz = z - lk.z;
    const c = Math.cos(lk.rot || 0), s = Math.sin(lk.rot || 0);
    const rx = (dx * c - dz * s) / lk.rx;
    const rz = (dx * s + dz * c) / lk.rz;
    const ld = Math.hypot(rx, rz);
    const wy = lk.waterY ?? hole.waterLevel;
    if (ld < 1.50) {
      // Closed watertight shoreline bank around lake perimeter so water edge never floats on sloped hills
      if (ld >= 0.85) {
        const rimFactor = Math.sin(clamp((ld - 0.85) / 0.65, 0, 1) * Math.PI);
        const minBankY = wy + 0.90;
        if (y < minBankY) {
          y = y + (minBankY - y) * smoothstep(0.0, 0.55, rimFactor);
        }
      }
      if (ld < 1.28) {
        const basin = 1.0 - smoothstep(0.60, 1.28, ld);
        const targetBed = wy - 2.6;
        y = y * (1.0 - basin) + targetBed * basin;
      }
      if (ld < 1.14) {
        insideLakeWaterY = insideLakeWaterY === null ? wy : Math.max(insideLakeWaterY, wy);
      }
    }
  }

  // Blend cleanly onto elevated Tee Pad and Plateau Green (keeps tee & green guaranteed dry!)
  const teeTargetY = hole.waypoints[0].elev;
  y = y * (1.0 - teeMask) + teeTargetY * teeMask;
  y = y * (1.0 - greenMask) + greenH * greenMask;

  // Sculpted Bunkers (clamp above water only when near an actual lake basin — never lift dry uphill bunkers!)
  let isBunker = false;
  for (const b of hole.bunkers) {
    const dx = x - b.x;
    const dz = z - b.z;
    const c = Math.cos(b.rot || 0), s = Math.sin(b.rot || 0);
    const rx = (dx * c - dz * s) / b.rx;
    const rz = (dx * s + dz * c) / b.rz;
    const bd = Math.hypot(rx, rz);
    if (bd < 1.34) {
      if (bd < 1.0) {
        const bowl = Math.cos(bd * Math.PI * 0.5);
        y -= b.depth * Math.pow(bowl, 0.72);
        if (insideLakeWaterY !== null) {
          const minDrySand = insideLakeWaterY + 0.42;
          if (y < minDrySand) y = minDrySand;
        }
        isBunker = true;
      } else {
        const lip = Math.sin(((bd - 1.0) / 0.34) * Math.PI);
        y += lip * 0.36;
      }
    }
  }

  // Final surface classification (water ONLY inside an actual lake basin — never floods dry uphill tees/valleys!)
  let surface = "rough";
  if (insideLakeWaterY !== null && y <= insideLakeWaterY + 0.04 && !isGreen && !isTee && !isBunker) {
    surface = "water";
  } else if (isBunker) {
    surface = "bunker";
  } else if (isGreen) {
    surface = "green";
  } else if (isFringe) {
    surface = "fringe";
  } else if (isTee) {
    surface = "tee";
  } else if (isFairway) {
    surface = "fairway";
  } else if (sp.dist <= halfFw + 6.5 && sp.tNorm > 0.02 && sp.tNorm < 0.98) {
    surface = "semilow"; // Semi-rough transition cut
  }

  return { y, surface, waterY: insideLakeWaterY };
}

export function sampleNormal(hole, x, z) {
  const e = 0.25;
  const hL = sampleTerrain(hole, x - e, z).y;
  const hR = sampleTerrain(hole, x + e, z).y;
  const hD = sampleTerrain(hole, x, z - e).y;
  const hU = sampleTerrain(hole, x, z + e).y;
  return new THREE.Vector3(hL - hR, 2 * e, hD - hU).normalize();
}

/**
 * Generates subtle tileable PBR micro-turf albedo grain & bump texture on an offscreen canvas
 * so aerial drone and low tee cameras render organic grass texture instead of smooth plastic polygons.
 */
let _sharedTurfTex = null;
function getTurfTextures() {
  if (_sharedTurfTex) return _sharedTurfTex;
  const size = 256;
  const cAlb = document.createElement("canvas");
  cAlb.width = size; cAlb.height = size;
  const ctxA = cAlb.getContext("2d");
  const imgA = ctxA.createImageData(size, size);

  const cBmp = document.createElement("canvas");
  cBmp.width = size; cBmp.height = size;
  const ctxB = cBmp.getContext("2d");
  const imgB = ctxB.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Seamless periodic noise using tiled trig + micro grain
      const n1 = Math.sin(x * 0.2454 + Math.cos(y * 0.1963) * 1.4) * 0.5 + 0.5;
      const n2 = hash2(x * 1.13, y * 1.17);
      const n3 = hash2((x >> 1) * 3.1, (y >> 1) * 3.7);
      const blade = 0.88 + n1 * 0.06 + n2 * 0.08 + n3 * 0.05;
      const v = clamp(Math.round(blade * 242), 205, 255);
      const b = clamp(Math.round((n2 * 0.55 + n3 * 0.45) * 255), 0, 255);
      const idx = (y * size + x) * 4;
      imgA.data[idx] = v;
      imgA.data[idx + 1] = clamp(v + 3, 0, 255);
      imgA.data[idx + 2] = clamp(v - 4, 0, 255);
      imgA.data[idx + 3] = 255;

      imgB.data[idx] = b;
      imgB.data[idx + 1] = b;
      imgB.data[idx + 2] = b;
      imgB.data[idx + 3] = 255;
    }
  }
  ctxA.putImageData(imgA, 0, 0);
  ctxB.putImageData(imgB, 0, 0);

  const map = new THREE.CanvasTexture(cAlb);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(cBmp);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 4;

  _sharedTurfTex = { map, bumpMap };
  return _sharedTurfTex;
}

/**
 * Computes organic displaced foliage crown geometry (reads like real aerial tropical trees, never geometric spheres).
 */
function createOrganicCanopyGeo(radius, detail, seedOffset) {
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
    const len = Math.hypot(vx, vy, vz) || 1;
    const nx = vx / len, ny = vy / len, nz = vz / len;
    const lobe =
      0.84 +
      0.16 * Math.sin(nx * 4.2 + seedOffset) * Math.cos(nz * 4.2 - seedOffset * 0.7) +
      0.11 * Math.sin(ny * 5.5 + nx * 3.1 + nz * 2.8);
    // Slightly flatten undersides and broaden lush tropical crown
    const yScale = ny < 0 ? 0.62 : 0.86;
    pos.setXYZ(i, vx * lobe * 1.18, vy * lobe * yScale, vz * lobe * 1.18);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Computes real tactical shot strategy nodes along the hole spline for AR Broadcast Overlays.
 */
function buildTacticalNodes(hole, getExactMeshY) {
  const segs = hole.waypoints.length - 1;
  const sampleW = (t) => {
    const f = clamp(t, 0, 1) * segs;
    const i = Math.min(segs - 1, Math.floor(f));
    const u = f - i;
    const a = hole.waypoints[i], b = hole.waypoints[i + 1];
    const x = a.x + (b.x - a.x) * u;
    const z = a.z + (b.z - a.z) * u;
    return { x, z, y: getExactMeshY(x, z) };
  };

  const nodes = [];
  const teePt = { x: hole.tee.x, z: hole.tee.z, y: getExactMeshY(hole.tee.x, hole.tee.z), kind: "tee" };
  const pinPt = { x: hole.pin.x, z: hole.pin.z, y: getExactMeshY(hole.pin.x, hole.pin.z), kind: "pin" };

  nodes.push(teePt);
  if (hole.par === 4) {
    const driveT = clamp(232 / Math.max(240, hole.lenM), 0.54, 0.72);
    const p1 = sampleW(driveT);
    nodes.push({ ...p1, kind: "landing", shotNum: 1 });
  } else if (hole.par >= 5) {
    const t1 = clamp(236 / Math.max(380, hole.lenM), 0.42, 0.52);
    const t2 = clamp(405 / Math.max(430, hole.lenM), 0.74, 0.84);
    nodes.push({ ...sampleW(t1), kind: "landing", shotNum: 1 });
    nodes.push({ ...sampleW(t2), kind: "landing", shotNum: 2 });
  }
  nodes.push(pinPt);
  return nodes;
}

/**
 * Builds the photorealistic aerial 3D broadcast environment + in-world AR tactical vectors
 * for ANY of the 27 real Kaeng Krachan holes.
 */
export function buildCourseWorld(scene, hole, isMobile) {
  const group = new THREE.Group();
  const disposables = [];
  const track = (item) => { disposables.push(item); return item; };

  // Dynamic terrain bounds sized cleanly to the hole's actual length (125 yds .. 579 yds!)
  const maxAbsX = Math.max(135, Math.abs(hole.greenCenter.x) + 145);
  const sizeX = maxAbsX * 2.25;
  const sizeZ = hole.lenM + 260;
  const centerX = hole.greenCenter.x * 0.45;
  const centerZ = 0;

  // 1. Photorealistic Late-Afternoon Tropical Sky Dome + Atmospheric Horizon Mist
  const skyRadius = Math.max(580, sizeZ * 0.9);
  const skyGeo = track(new THREE.SphereGeometry(skyRadius, 32, 20));
  const sunDir = new THREE.Vector3(...hole.palette.sunPos).normalize();
  const skyMat = track(new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(0x16416c) },
      uMid: { value: new THREE.Color(0x4c87b0) },
      uHorizon: { value: new THREE.Color(0xc8d8cc) },
      uSunDir: { value: sunDir },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uSunDir;
      varying vec3 vWorldPos;
      void main() {
        vec3 d = normalize(vWorldPos);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.24, h));
        col = mix(col, uTop, smoothstep(0.20, 0.85, h));
        float sunAmt = max(dot(d, uSunDir), 0.0);
        col += vec3(1.0, 0.92, 0.72) * pow(sunAmt, 16.0) * 0.36;
        col += vec3(1.0, 0.98, 0.92) * pow(sunAmt, 320.0) * 0.95;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  }));
  group.add(new THREE.Mesh(skyGeo, skyMat));

  // Subtle high tropical mist clouds (low opacity so aerial view stays crisp)
  const cloudGroup = new THREE.Group();
  const cloudGeo = track(new THREE.DodecahedronGeometry(16, 1));
  const cloudMat = track(new THREE.MeshBasicMaterial({ color: 0xf0f4f2, transparent: true, opacity: 0.36 }));
  for (let i = 0; i < 10; i++) {
    const cg = new THREE.Group();
    const ang = (i / 10) * Math.PI * 2;
    const rad = skyRadius * 0.62;
    cg.position.set(Math.cos(ang) * rad, 115 + (i % 3) * 26, Math.sin(ang) * rad);
    for (let p = 0; p < 3; p++) {
      const puff = new THREE.Mesh(cloudGeo, cloudMat);
      puff.position.set((p - 1) * 18, p === 1 ? 4 : 0, (p % 2) * 5);
      puff.scale.set(1.8, 0.44, 1.1);
      cg.add(puff);
    }
    cloudGroup.add(cg);
  }
  group.add(cloudGroup);

  scene.fog = new THREE.FogExp2(0x132617, 0.00125);

  // Seamless Outer Forested Horizon Skirt (eliminates any square terrain cut-off from high aerial drone view!)
  const skirtGeo = track(new THREE.RingGeometry(Math.min(sizeX, sizeZ) * 0.42, 1450, 48));
  skirtGeo.rotateX(-Math.PI * 0.5);
  const skirtMat = track(new THREE.MeshStandardMaterial({
    color: 0x163118,
    roughness: 0.96,
    metalness: 0.0,
  }));
  const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
  skirtMesh.position.set(centerX, Math.min(-14, (hole.teeElevM || 0) - 8), centerZ);
  group.add(skirtMesh);

  // 2. Sculpted Photorealistic PBR Terrain Mesh with Spline-Aligned Pro Mowing Stripes & Cart Path!
  const segX = isMobile ? 128 : 172;
  const segZ = isMobile ? (hole.par === 3 ? 136 : 184) : (hole.par === 3 ? 176 : 244);
  const terrGeo = track(new THREE.PlaneGeometry(sizeX, sizeZ, segX, segZ));
  terrGeo.rotateX(-Math.PI * 0.5);
  terrGeo.translate(centerX, 0, centerZ);

  // Scale UVs cleanly for world-space micro-turf texture tiling
  const uvAttr = terrGeo.attributes.uv;
  const repX = sizeX / 20;
  const repZ = sizeZ / 20;
  for (let i = 0; i < uvAttr.count; i++) {
    uvAttr.setXY(i, uvAttr.getX(i) * repX, uvAttr.getY(i) * repZ);
  }

  const posAttr = terrGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  // Put cart path on the side opposite to the primary lateral lake
  const cartSide = hole.lakes.length > 0 && hole.lakes[0].x > 0 ? -1 : 1;

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const { y, surface } = sampleTerrain(hole, x, z);
    posAttr.setY(i, y);

    const sp = closestOnSpline(hole.waypoints, x, z);
    const grain = (valueNoise2(x * 0.14, z * 0.14) - 0.5) * 0.042;
    const macroPatch = (valueNoise2(x * 0.035, z * 0.035) - 0.5) * 0.055;
    // Authentic PGA fairway perpendicular mowing stripes aligned along hole progress!
    const mowWave = Math.sin(sp.tNorm * hole.lenM * 0.62);
    const stripe = smoothstep(-0.25, 0.25, mowWave) * 0.058 - 0.026;
    const greenStripe = smoothstep(-0.2, 0.2, Math.sin((x * 0.55 + z * 0.55) * 1.15)) * 0.048 - 0.022;

    // Natural pale sandy-limestone shoreline transition right around lake edges (aerial resort polish!)
    let shoreBlend = 0;
    for (const lk of hole.lakes) {
      const ldx = x - lk.x, ldz = z - lk.z;
      const lc = Math.cos(lk.rot || 0), ls = Math.sin(lk.rot || 0);
      const ld = Math.hypot((ldx * lc - ldz * ls) / lk.rx, (ldx * ls + ldz * lc) / lk.rz);
      if (ld >= 0.88 && ld <= 1.16) {
        const s = Math.sin(((ld - 0.88) / 0.28) * Math.PI);
        if (s > shoreBlend) shoreBlend = s;
      }
    }

    let r = 0.09, g = 0.22, b = 0.08;
    if (surface === "green") {
      // Sunlit championship velvet Bermuda putting green
      r = 0.26 + greenStripe * 0.88 + grain * 0.35;
      g = 0.56 + greenStripe * 1.18 + grain * 0.35;
      b = 0.16 + grain * 0.22;
    } else if (surface === "fringe") {
      r = 0.21 + grain * 0.35;
      g = 0.47 + grain * 0.35;
      b = 0.13 + grain * 0.2;
    } else if (surface === "tee") {
      r = 0.24 + stripe * 0.7;
      g = 0.51 + stripe * 1.0;
      b = 0.15;
    } else if (surface === "fairway") {
      // Deep sunlit emerald mowed fairway (matching aerial broadcast photography!)
      r = 0.20 + stripe * 0.98 + grain * 0.42 + macroPatch * 0.3;
      g = 0.46 + stripe * 1.28 + grain * 0.45 + macroPatch * 0.45;
      b = 0.12 + grain * 0.22;
    } else if (surface === "semilow") {
      // Rich first-cut rough framing the fairway edge
      r = 0.13 + grain * 0.42 + macroPatch * 0.3;
      g = 0.34 + grain * 0.52 + macroPatch * 0.42;
      b = 0.10 + grain * 0.22;
    } else if (surface === "bunker") {
      // Warm natural ivory-quartz resort silica sand
      r = 0.88 + grain * 0.32;
      g = 0.83 + grain * 0.32;
      b = 0.69 + grain * 0.25;
    } else if (surface === "water") {
      // Rich slate-teal lake bed
      r = 0.05; g = 0.16; b = 0.22;
    } else {
      // Calm sculpted elevation & forest-canopy color shading (replaces dizzying dense trees, zero jagged bands!)
      const altTint = clamp((y - 2) / 48, 0, 1);
      const distOut = smoothstep(sp.width * 0.5 + 7, sp.width * 0.5 + 105, sp.dist);
      const woodBand = smoothstep(-0.44, 0.48, fbm(x * 0.012 + hole.num * 0.7, z * 0.012 - hole.num * 0.5, 3));
      const shadePatch = smoothstep(-0.35, 0.42, fbm(x * 0.028 - hole.num * 0.3, z * 0.028 + hole.num * 0.9, 2));
      const reliefWave = Math.sin(y * 0.38) * 0.007;
      r = 0.045 + (1 - distOut) * 0.055 + (1 - woodBand) * 0.032 + (1 - shadePatch) * 0.016 - altTint * 0.012 + grain * 0.16 + reliefWave;
      g = 0.144 + (1 - distOut) * 0.122 + (1 - woodBand) * 0.064 + (1 - shadePatch) * 0.032 - altTint * 0.026 + grain * 0.22 + reliefWave * 1.4;
      b = 0.054 + (1 - distOut) * 0.022 + (1 - woodBand) * 0.012 + altTint * 0.018 + grain * 0.12 + reliefWave;
      if (shoreBlend > 0.05) {
        const sb = shoreBlend * 0.62;
        r = r * (1 - sb) + 0.68 * sb;
        g = g * (1 - sb) + 0.63 * sb;
        b = b * (1 - sb) + 0.49 * sb;
      }
    }

    colors[i * 3] = clamp(r, 0, 1);
    colors[i * 3 + 1] = clamp(g, 0, 1);
    colors[i * 3 + 2] = clamp(b, 0, 1);
  }

  terrGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  terrGeo.computeVertexNormals();

  const { map: turfMap, bumpMap: turfBump } = getTurfTextures();
  const terrMat = track(new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: turfMap,
    bumpMap: turfBump,
    bumpScale: 0.14,
    roughness: 0.90,
    metalness: 0.01,
  }));
  const terrMesh = new THREE.Mesh(terrGeo, terrMat);
  terrMesh.receiveShadow = true;
  group.add(terrMesh);

  // Exact O(1) GPU-Triangle Barycentric Height Lookup matching THREE.PlaneGeometry triangulation!
  const minXGrid = centerX - sizeX * 0.5;
  const minZGrid = centerZ - sizeZ * 0.5;
  const cols = segX + 1;
  function getExactMeshY(x, z) {
    const gx = clamp(((x - minXGrid) / sizeX) * segX, 0, segX - 0.0001);
    const gz = clamp(((z - minZGrid) / sizeZ) * segZ, 0, segZ - 0.0001);
    const ix = Math.floor(gx);
    const iz = Math.floor(gz);
    const fx = gx - ix;
    const fz = gz - iz;

    const iA = iz * cols + ix;
    const iB = (iz + 1) * cols + ix;
    const iC = (iz + 1) * cols + (ix + 1);
    const iD = iz * cols + (ix + 1);

    const yA = posAttr.getY(iA);
    const yB = posAttr.getY(iB);
    const yC = posAttr.getY(iC);
    const yD = posAttr.getY(iD);

    if (fx + fz <= 1.0) {
      return yA + (yD - yA) * fx + (yB - yA) * fz;
    }
    return yC + (yB - yC) * (1.0 - fx) + (yD - yC) * (1.0 - fz);
  }

  // Exact GPU-Triangle Unit Normal (matches rendered triangle face 100% so contact shadow never tilts into ball!)
  const cellW = sizeX / segX;
  const cellD = sizeZ / segZ;
  const _triN = new THREE.Vector3(0, 1, 0);
  function getExactMeshNormal(x, z) {
    const gx = clamp(((x - minXGrid) / sizeX) * segX, 0, segX - 0.0001);
    const gz = clamp(((z - minZGrid) / sizeZ) * segZ, 0, segZ - 0.0001);
    const ix = Math.floor(gx);
    const iz = Math.floor(gz);
    const fx = gx - ix;
    const fz = gz - iz;

    const iA = iz * cols + ix;
    const iB = (iz + 1) * cols + ix;
    const iC = (iz + 1) * cols + (ix + 1);
    const iD = iz * cols + (ix + 1);

    const yA = posAttr.getY(iA);
    const yB = posAttr.getY(iB);
    const yC = posAttr.getY(iC);
    const yD = posAttr.getY(iD);

    let dydx, dydz;
    if (fx + fz <= 1.0) {
      dydx = (yD - yA) / cellW;
      dydz = (yB - yA) / cellD;
    } else {
      dydx = (yC - yB) / cellW;
      dydz = (yC - yD) / cellD;
    }
    return _triN.set(-dydx, 1.0, -dydz).normalize();
  }

  // Mathematically non-penetrating sphere center Y over discrete triangles, slopes & seams (ZERO ball clipping!)
  function getBallSupportY(x, z, radius) {
    const y0 = getExactMeshY(x, z);
    const n = getExactMeshNormal(x, z);
    // Exact sphere-on-sloped-plane center lift: y0 + R / cos(theta)
    let minCenterY = y0 + radius / Math.max(0.55, n.y);
    // Also check 8 radial footprint samples across the sphere's base so concave seams/bunker lips NEVER slice the ball
    const rings = [0.62, 0.90];
    for (let ri = 0; ri < rings.length; ri++) {
      const frac = rings[ri];
      const d = radius * frac;
      const hOff = Math.sqrt(Math.max(0, radius * radius - d * d));
      for (let a = 0; a < 8; a++) {
        const th = (a / 8) * Math.PI * 2;
        const py = getExactMeshY(x + Math.cos(th) * d, z + Math.sin(th) * d);
        if (py + hOff > minCenterY) minCenterY = py + hOff;
      }
    }
    return minCenterY + 0.010;
  }

  // Smooth Continuous Concrete Resort Cart Path Ribbon (flush via polygonOffset so balls never sink into it!)
  if (hole.par >= 4) {
    const cpCurve = new THREE.CatmullRomCurve3(hole.waypoints.map((w) => new THREE.Vector3(w.x, 0, w.z)));
    const cpSteps = 56;
    const cpPos = [];
    const cpIdx = [];
    const pathHalfW = 1.45;
    for (let i = 0; i <= cpSteps; i++) {
      const t = 0.02 + (i / cpSteps) * 0.96;
      const pt = cpCurve.getPoint(t);
      const tan = cpCurve.getTangent(t).normalize();
      const rx = -tan.z, rz = tan.x;
      const sp = closestOnSpline(hole.waypoints, pt.x, pt.z);
      const off = (sp.width * 0.5 + 12.2) * cartSide;
      const cx = pt.x + rx * off;
      const cz = pt.z + rz * off;
      const lx = cx - rx * pathHalfW, lz = cz - rz * pathHalfW;
      const rrx = cx + rx * pathHalfW, rrz = cz + rz * pathHalfW;
      cpPos.push(lx, getExactMeshY(lx, lz) + 0.016, lz);
      cpPos.push(rrx, getExactMeshY(rrx, rrz) + 0.016, rrz);
      if (i < cpSteps) {
        const b = i * 2;
        cpIdx.push(b, b + 1, b + 3, b, b + 3, b + 2);
      }
    }
    const cpGeo = track(new THREE.BufferGeometry());
    cpGeo.setAttribute("position", new THREE.Float32BufferAttribute(cpPos, 3));
    cpGeo.setIndex(cpIdx);
    cpGeo.computeVertexNormals();
    const cpMat = track(new THREE.MeshStandardMaterial({
      color: 0x8e938a,
      roughness: 0.92,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }));
    const cpMesh = new THREE.Mesh(cpGeo, cpMat);
    cpMesh.receiveShadow = true;
    group.add(cpMesh);
  }

  // 3. Reflective Deep Aerial Reservoir / Lake Surfaces (per-lake watertight polar discs)
  let waterUniforms = null;
  if (hole.lakes.length > 0) {
    const angSegs = 48;
    const ringSegs = 12;
    const verts = [0, 0, 0];
    const indices = [];
    for (let r = 1; r <= ringSegs; r++) {
      const rad = r / ringSegs;
      for (let a = 0; a < angSegs; a++) {
        const th = (a / angSegs) * Math.PI * 2;
        verts.push(Math.cos(th) * rad, 0, Math.sin(th) * rad);
      }
    }
    for (let a = 0; a < angSegs; a++) {
      const next = (a + 1) % angSegs;
      indices.push(0, 1 + next, 1 + a);
    }
    for (let r = 1; r < ringSegs; r++) {
      const rowA = 1 + (r - 1) * angSegs;
      const rowB = 1 + r * angSegs;
      for (let a = 0; a < angSegs; a++) {
        const next = (a + 1) % angSegs;
        indices.push(rowA + a, rowA + next, rowB + next);
        indices.push(rowA + a, rowB + next, rowB + a);
      }
    }
    const unitDiscGeo = track(new THREE.BufferGeometry());
    unitDiscGeo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    unitDiscGeo.setIndex(indices);
    unitDiscGeo.computeVertexNormals();

    waterUniforms = {
      uTime: { value: 0 },
      uSunDir: { value: sunDir },
      uDeep: { value: new THREE.Color(0x0c2f44) },
      uShallow: { value: new THREE.Color(0x1f627a) },
      uSky: { value: new THREE.Color(0x73abc7) },
    };
    const waterMat = track(new THREE.ShaderMaterial({
      transparent: true,
      uniforms: waterUniforms,
      vertexShader: `
        uniform float uTime;
        varying vec3 vWorldPos;
        varying float vWave;
        varying float vRadial;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vRadial = length(position.xz);
          float rimFade = 1.0 - smoothstep(0.76, 1.0, vRadial);
          float w = (sin(wp.x * 0.24 + uTime * 1.4) * 0.045 + cos(wp.z * 0.22 - uTime * 1.15) * 0.04) * rimFade;
          wp.y += w;
          vWave = w;
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uDeep;
        uniform vec3 uShallow;
        uniform vec3 uSky;
        varying vec3 vWorldPos;
        varying float vWave;
        varying float vRadial;
        void main() {
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          vec3 n = normalize(vec3(
            sin(vWorldPos.x * 0.45 + uTime * 1.6) * 0.065,
            1.0,
            cos(vWorldPos.z * 0.41 - uTime * 1.35) * 0.065
          ));
          float fresnel = pow(1.0 - max(dot(viewDir, n), 0.0), 3.2);
          float shore = smoothstep(0.68, 0.96, vRadial);
          vec3 col = mix(uDeep, uShallow, 0.30 + shore * 0.55 + vWave * 2.4);
          col = mix(col, uSky, fresnel * 0.52);
          vec3 halfV = normalize(uSunDir + viewDir);
          float spec = pow(max(dot(n, halfV), 0.0), 110.0);
          col += vec3(1.0, 0.96, 0.84) * spec * 0.85;
          gl_FragColor = vec4(col, 0.94);
        }
      `,
    }));

    for (const lk of hole.lakes) {
      const waterMesh = new THREE.Mesh(unitDiscGeo, waterMat);
      waterMesh.position.set(lk.x, lk.waterY ?? hole.waterLevel, lk.z);
      waterMesh.rotation.y = lk.rot || 0;
      waterMesh.scale.set(lk.rx * 1.14, 1, lk.rz * 1.14);
      group.add(waterMesh);
    }
  }

  // 4. Calm Curated Strategic Trees (sparse architectural framing + 100% REAL 3D physics colliders!)
  const treeCoords = [];
  const treeTarget = isMobile ? 44 : 68;
  let seed = (hole.num * 3571 + hole.course.charCodeAt(0) * 997) >>> 0;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  let tries = 0;
  while (treeCoords.length < treeTarget && tries < 6500) {
    tries++;
    const x = centerX + (rand() - 0.5) * (sizeX * 0.88);
    const z = centerZ + (rand() - 0.5) * (sizeZ * 0.88);
    const sp = closestOnSpline(hole.waypoints, x, z);

    // Keep clean unobstructed playing corridor + tee & green sightlines while letting strategic flank trees frame doglegs
    if (sp.dist < sp.width * 0.5 + 12.5) continue;
    if (Math.hypot(x - hole.tee.x, z - hole.tee.z) < 28) continue;
    if (Math.hypot(x - hole.greenCenter.x, z - hole.greenCenter.z) < 28) continue;

    const { y, surface } = sampleTerrain(hole, x, z);
    if (surface !== "rough") continue;
    let nearLake = false;
    for (const lk of hole.lakes) {
      const ldx = x - lk.x, ldz = z - lk.z;
      const lc = Math.cos(lk.rot || 0), ls = Math.sin(lk.rot || 0);
      const lrx = (ldx * lc - ldz * ls) / lk.rx;
      const lrz = (ldx * ls + ldz * lc) / lk.rz;
      if (Math.hypot(lrx, lrz) < 1.28) { nearLake = true; break; }
    }
    if (nearLake) continue;

    // Wide calm minimum spacing (>= 28m) so trees never feel cluttered or dizzying!
    let tooClose = false;
    for (let k = 0; k < treeCoords.length; k++) {
      const dx = x - treeCoords[k].x, dz = z - treeCoords[k].z;
      if (dx * dx + dz * dz < 28 * 28) { tooClose = true; break; }
    }
    if (tooClose) continue;

    treeCoords.push({
      x, y, z,
      scale: 0.92 + rand() * 0.88,
      rotY: rand() * Math.PI * 2,
      shade: 0.72 + rand() * 0.36,
      warmth: rand(),
    });
  }

  // Export exact 3D Trunk + Canopy colliders onto hole so golf balls NEVER pass through trees!
  const treeColliders = treeCoords.map((t, idx) => {
    const sy = t.scale * (0.86 + (idx % 5) * 0.07);
    const baseY = t.y - 0.3;
    return {
      x: t.x,
      z: t.z,
      baseY,
      trunkR: 0.48 * t.scale,
      trunkTopY: baseY + 4.5 * sy,
      canopyY: baseY + 5.7 * sy,
      canopyRx: 3.7 * t.scale,
      canopyRy: 2.95 * sy,
    };
  });
  hole.treeColliders = treeColliders;

  if (treeCoords.length > 0) {
    const trunkGeo = track(new THREE.CylinderGeometry(0.22, 0.46, 4.6, 6));
    trunkGeo.translate(0, 2.3, 0);
    const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x3b2f23, roughness: 0.95 }));
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
    trunks.castShadow = !isMobile;

    const crownLoGeo = track(createOrganicCanopyGeo(3.6, 2, 1.3));
    crownLoGeo.translate(0, 5.2, 0);
    const crownLoMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0.0 }));
    const crownsLo = new THREE.InstancedMesh(crownLoGeo, crownLoMat, treeCoords.length);
    crownsLo.castShadow = true;
    crownsLo.receiveShadow = true;

    const crownHiGeo = track(createOrganicCanopyGeo(2.65, 2, 3.7));
    crownHiGeo.translate(0.75, 7.2, -0.45);
    const crownHiMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0.0 }));
    const crownsHi = new THREE.InstancedMesh(crownHiGeo, crownHiMat, treeCoords.length);
    crownsHi.castShadow = !isMobile;
    crownsHi.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const c = new THREE.Color();
    treeCoords.forEach((t, idx) => {
      dummy.position.set(t.x, t.y - 0.3, t.z);
      dummy.rotation.set(0, t.rotY, 0);
      dummy.scale.set(t.scale, t.scale * (0.86 + (idx % 5) * 0.07), t.scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(idx, dummy.matrix);
      crownsLo.setMatrixAt(idx, dummy.matrix);
      crownsHi.setMatrixAt(idx, dummy.matrix);

      // Deep realistic tropical rainforest pine-olive palette (matches aerial photography!)
      c.setRGB(
        (0.08 + t.warmth * 0.04) * t.shade,
        (0.22 + t.warmth * 0.07) * t.shade,
        (0.07 + t.warmth * 0.02) * t.shade
      );
      crownsLo.setColorAt(idx, c);
      c.setRGB(
        (0.14 + t.warmth * 0.07) * t.shade,
        (0.32 + t.warmth * 0.10) * t.shade,
        (0.09 + t.warmth * 0.03) * t.shade
      );
      crownsHi.setColorAt(idx, c);
    });
    trunks.instanceMatrix.needsUpdate = true;
    crownsLo.instanceMatrix.needsUpdate = true;
    crownsHi.instanceMatrix.needsUpdate = true;
    if (crownsLo.instanceColor) crownsLo.instanceColor.needsUpdate = true;
    if (crownsHi.instanceColor) crownsHi.instanceColor.needsUpdate = true;
    group.add(trunks, crownsLo, crownsHi);
  }

  // 5. Cup Liner + Sleek Broadcast Volt-Yellow Flagstick
  const pinY = getExactMeshY(hole.pin.x, hole.pin.z);
  const pinN = sampleNormal(hole, hole.pin.x, hole.pin.z);
  const cupGroup = new THREE.Group();
  cupGroup.position.set(hole.pin.x, pinY + 0.018, hole.pin.z);
  cupGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pinN);

  const cupOuterGeo = track(new THREE.RingGeometry(0.125, 0.21, 28));
  cupOuterGeo.rotateX(-Math.PI * 0.5);
  const cupOuter = new THREE.Mesh(cupOuterGeo, track(new THREE.MeshBasicMaterial({ color: 0xf7f8f5, polygonOffset: true, polygonOffsetFactor: -2 })));

  const cupInGeo = track(new THREE.CircleGeometry(0.128, 28));
  cupInGeo.rotateX(-Math.PI * 0.5);
  const cupIn = new THREE.Mesh(cupInGeo, track(new THREE.MeshBasicMaterial({ color: 0x060c08, polygonOffset: true, polygonOffsetFactor: -3 })));
  cupIn.position.y = 0.004;
  cupGroup.add(cupOuter, cupIn);
  group.add(cupGroup);

  const poleGeo = track(new THREE.CylinderGeometry(0.035, 0.04, 4.0, 8));
  poleGeo.translate(0, 2.0, 0);
  const pole = new THREE.Mesh(poleGeo, track(new THREE.MeshStandardMaterial({ color: 0xe8f5cf, metalness: 0.35, roughness: 0.28 })));
  pole.position.set(hole.pin.x, pinY, hole.pin.z);
  pole.castShadow = true;
  group.add(pole);

  const flagGeo = track(new THREE.PlaneGeometry(1.5, 0.84, 12, 4));
  flagGeo.translate(0.75, 0, 0);
  const flagBaseX = new Float32Array(flagGeo.attributes.position.count);
  for (let i = 0; i < flagBaseX.length; i++) flagBaseX[i] = flagGeo.attributes.position.getX(i);

  const flagMat = track(new THREE.MeshStandardMaterial({
    color: 0xd2fa28,
    emissive: 0x3b4d08,
    emissiveIntensity: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.45,
  }));
  const flagMesh = new THREE.Mesh(flagGeo, flagMat);
  flagMesh.position.set(hole.pin.x, pinY + 3.52, hole.pin.z);
  group.add(flagMesh);

  // 6. IN-WORLD 3D AR TACTICAL VECTOR OVERLAY (White Fairway Contour + Green Outline + Dotted Shot Plan!)
  const arOverlay = new THREE.Group();
  const contourMat = track(new THREE.LineBasicMaterial({ color: 0xf4faf4, transparent: true, opacity: 0.68 }));
  const innerLineMat = track(new THREE.LineBasicMaterial({ color: 0xd2fa28, transparent: true, opacity: 0.52 }));

  // 6a. Organic Kidney Green Vector Contour
  const greenLoopPts = [];
  const gSteps = 48;
  for (let i = 0; i <= gSteps; i++) {
    const a = (i / gSteps) * Math.PI * 2;
    const org = 1.0 + 0.08 * Math.sin(a * 2.0 + 0.7) + 0.045 * Math.cos(a * 3.0 - 0.3);
    const gx = hole.greenCenter.x + Math.cos(a) * hole.greenRadiusX * org * 1.06;
    const gz = hole.greenCenter.z + Math.sin(a) * hole.greenRadiusZ * org * 1.06;
    greenLoopPts.push(new THREE.Vector3(gx, getExactMeshY(gx, gz) + 0.22, gz));
  }
  const greenLoopGeo = track(new THREE.BufferGeometry().setFromPoints(greenLoopPts));
  arOverlay.add(new THREE.Line(greenLoopGeo, contourMat));

  // 6b. Fairway Left & Right Perimeter Hairline Contours (for Par 4 & Par 5)
  if (hole.par >= 4) {
    const curvePts = hole.waypoints.map((w) => new THREE.Vector3(w.x, 0, w.z));
    const curve = new THREE.CatmullRomCurve3(curvePts);
    const fSteps = 44;
    const leftPts = [];
    const rightPts = [];
    for (let i = 0; i <= fSteps; i++) {
      const t = 0.04 + (i / fSteps) * 0.91;
      const pt = curve.getPoint(t);
      const tan = curve.getTangent(t).normalize();
      const rx = -tan.z;
      const rz = tan.x;
      const sp = closestOnSpline(hole.waypoints, pt.x, pt.z);
      const hw = sp.width * 0.5 + 1.4;
      const lx = pt.x - rx * hw, lz = pt.z - rz * hw;
      const rrx = pt.x + rx * hw, rrz = pt.z + rz * hw;
      leftPts.push(new THREE.Vector3(lx, getExactMeshY(lx, lz) + 0.22, lz));
      rightPts.push(new THREE.Vector3(rrx, getExactMeshY(rrx, rrz) + 0.22, rrz));
    }
    arOverlay.add(new THREE.Line(track(new THREE.BufferGeometry().setFromPoints(leftPts)), contourMat));
    arOverlay.add(new THREE.Line(track(new THREE.BufferGeometry().setFromPoints(rightPts)), contourMat));
  }

  // 6c. Tactical Shot Strategy Nodes + Dotted AR Trajectory Path
  const tacticalNodes = buildTacticalNodes(hole, getExactMeshY);
  const pathPts = [];
  for (let i = 0; i < tacticalNodes.length - 1; i++) {
    const a = tacticalNodes[i], b = tacticalNodes[i + 1];
    for (let s = 0; s <= 18; s++) {
      const u = s / 18;
      const px = a.x + (b.x - a.x) * u;
      const pz = a.z + (b.z - a.z) * u;
      const arcLift = Math.sin(u * Math.PI) * 1.8;
      pathPts.push(new THREE.Vector3(px, getExactMeshY(px, pz) + 0.42 + arcLift, pz));
    }
  }
  const dashGeo = track(new THREE.BufferGeometry().setFromPoints(pathPts));
  const dashMat = track(new THREE.LineDashedMaterial({
    color: 0xf4faf4,
    dashSize: 3.2,
    gapSize: 2.6,
    transparent: true,
    opacity: 0.78,
  }));
  const dashLine = new THREE.Line(dashGeo, dashMat);
  dashLine.computeLineDistances();
  arOverlay.add(dashLine);

  // Node ground markers (Volt ring on Tee & Pin, clean crisp white dot + dark ring on Landing Waypoints)
  const voltMat = track(new THREE.MeshBasicMaterial({ color: 0xd2fa28, transparent: true, opacity: 0.94, depthWrite: false }));
  const darkNodeMat = track(new THREE.MeshBasicMaterial({ color: 0x0b150e, transparent: true, opacity: 0.85, depthWrite: false }));
  const whiteNodeMat = track(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.94, depthWrite: false }));

  tacticalNodes.forEach((nd) => {
    const ng = new THREE.Group();
    ng.position.set(nd.x, nd.y + 0.28, nd.z);
    if (nd.kind === "tee" || nd.kind === "pin") {
      const outerR = track(new THREE.RingGeometry(2.6, 3.6, 32));
      outerR.rotateX(-Math.PI * 0.5);
      const innerC = track(new THREE.CircleGeometry(1.7, 24));
      innerC.rotateX(-Math.PI * 0.5);
      ng.add(new THREE.Mesh(outerR, innerLineMat), new THREE.Mesh(innerC, voltMat));
    } else {
      const outerC = track(new THREE.CircleGeometry(2.1, 24));
      outerC.rotateX(-Math.PI * 0.5);
      const coreC = track(new THREE.CircleGeometry(1.15, 20));
      coreC.rotateX(-Math.PI * 0.5);
      coreC.translate(0, 0.02, 0);
      ng.add(new THREE.Mesh(outerC, whiteNodeMat), new THREE.Mesh(coreC, darkNodeMat));
    }
    arOverlay.add(ng);
  });

  // 6d. Subtle Sleek White Broadcast Telemetry Drone Orbiting Perimeter (visible in Drone Tactics view!)
  const droneGroup = new THREE.Group();
  const droneBodyMat = track(new THREE.MeshStandardMaterial({ color: 0xf2f6f2, roughness: 0.35, metalness: 0.15 }));
  const droneDarkMat = track(new THREE.MeshStandardMaterial({ color: 0x16221a, roughness: 0.5, metalness: 0.4 }));
  const droneLedMat = track(new THREE.MeshBasicMaterial({ color: 0xd2fa28 }));
  const dBody = new THREE.Mesh(track(new THREE.BoxGeometry(2.2, 0.72, 3.2)), droneBodyMat);
  droneGroup.add(dBody);
  const armOffsets = [[-2.0, 0.1, -1.9], [2.0, 0.1, -1.9], [-2.0, 0.1, 1.9], [2.0, 0.1, 1.9]];
  const armGeo = track(new THREE.BoxGeometry(2.4, 0.22, 0.28));
  const rotorGeo = track(new THREE.RingGeometry(0.4, 1.25, 16));
  rotorGeo.rotateX(-Math.PI * 0.5);
  const rotorMat = track(new THREE.MeshBasicMaterial({ color: 0xdde8dd, transparent: true, opacity: 0.52, side: THREE.DoubleSide }));
  const rotors = [];
  armOffsets.forEach(([ax, ay, az]) => {
    const arm = new THREE.Mesh(armGeo, droneBodyMat);
    arm.position.set(ax * 0.55, ay, az * 0.55);
    arm.rotation.y = Math.atan2(az, ax);
    droneGroup.add(arm);
    const pod = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 0.28, 0.5, 8)), droneDarkMat);
    pod.position.set(ax, ay + 0.15, az);
    droneGroup.add(pod);
    const rot = new THREE.Mesh(rotorGeo, rotorMat);
    rot.position.set(ax, ay + 0.46, az);
    droneGroup.add(rot);
    rotors.push(rot);
  });
  const dLed = new THREE.Mesh(track(new THREE.SphereGeometry(0.22, 8, 8)), droneLedMat);
  dLed.position.set(0, -0.45, -1.1);
  droneGroup.add(dLed);
  arOverlay.add(droneGroup);

  group.add(arOverlay);

  // 7. Spatial Volt Telemetry Bullseye Ring (replaces cartoon 5-color rings!)
  const bullseye = new THREE.Group();
  const ringSpecs = [
    [0.0,  0.52, 0xd2fa28, 0.95], // Volt center dot
    [0.52, 1.25, 0x0b150e, 0.56], // Dark frosted halo
    [1.25, 1.48, 0xf4f8f4, 0.88], // Crisp white precision ring
    [1.48, 2.65, 0x0b150e, 0.34], // Outer dark glass aura
    [2.65, 2.95, 0xd2fa28, 0.78], // Outer Volt tactical ring
  ];
  for (const [rIn, rOut, hex, op] of ringSpecs) {
    const rg = track(rIn === 0 ? new THREE.CircleGeometry(rOut, 28) : new THREE.RingGeometry(rIn, rOut, 36));
    rg.rotateX(-Math.PI * 0.5);
    const rm = track(new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: op, depthWrite: false }));
    bullseye.add(new THREE.Mesh(rg, rm));
  }
  group.add(bullseye);

  // 8. Animated Green Slope-Reading Grid (only visible when putting on the green!)
  const slopeGrid = new THREE.Group();
  slopeGrid.visible = false;
  const gVerts = [];
  const step = 2.0;
  for (let gx = -hole.greenRadiusX; gx <= hole.greenRadiusX; gx += step) {
    for (let gz = -hole.greenRadiusZ; gz <= hole.greenRadiusZ; gz += step) {
      const wx = hole.greenCenter.x + gx;
      const wz = hole.greenCenter.z + gz;
      const s0 = sampleTerrain(hole, wx, wz);
      if (s0.surface !== "green") continue;
      const y0 = getExactMeshY(wx, wz) + 0.03;
      const sX = sampleTerrain(hole, wx + step, wz);
      if (sX.surface === "green") gVerts.push(wx, y0, wz, wx + step, getExactMeshY(wx + step, wz) + 0.03, wz);
      const sZ = sampleTerrain(hole, wx, wz + step);
      if (sZ.surface === "green") gVerts.push(wx, y0, wz, wx, getExactMeshY(wx, wz + step) + 0.03, wz + step);
    }
  }
  const gridGeo = track(new THREE.BufferGeometry());
  gridGeo.setAttribute("position", new THREE.Float32BufferAttribute(gVerts, 3));
  slopeGrid.add(new THREE.LineSegments(gridGeo, track(new THREE.LineBasicMaterial({ color: 0xd2fa28, transparent: true, opacity: 0.38 }))));
  group.add(slopeGrid);

  scene.add(group);

  function update(time, windRad, windMph) {
    if (waterUniforms) waterUniforms.uTime.value = time;
    cloudGroup.rotation.y = time * 0.003;

    // Gentle aerial broadcast drone hover on upper-right flank
    const dAng = time * 0.22;
    const baseDx = hole.greenCenter.x * 0.5 + 48;
    const baseDz = hole.greenCenter.z * 0.35 - 12;
    droneGroup.position.set(
      baseDx + Math.cos(dAng) * 16,
      Math.max(getExactMeshY(baseDx, baseDz), 0) + 34 + Math.sin(time * 1.4) * 1.4,
      baseDz + Math.sin(dAng) * 22
    );
    droneGroup.rotation.y = -dAng + Math.PI * 0.5;
    for (const r of rotors) r.rotation.y += 0.45;

    flagMesh.rotation.y = windRad;
    const pos = flagGeo.attributes.position;
    const amp = 0.06 + clamp(windMph / 16, 0, 1) * 0.16;
    const freq = 4.4 + windMph * 0.36;
    for (let i = 0; i < pos.count; i++) {
      const lx = flagBaseX[i];
      pos.setZ(i, Math.sin(lx * 3.5 - time * freq) * amp * (lx / 1.5));
    }
    pos.needsUpdate = true;
  }

  function dispose() {
    scene.remove(group);
    for (const d of disposables) {
      if (d && typeof d.dispose === "function") d.dispose();
    }
  }

  return { group, bullseye, slopeGrid, arOverlay, tacticalNodes, treeColliders, getExactMeshY, getExactMeshNormal, getBallSupportY, update, dispose };
}
