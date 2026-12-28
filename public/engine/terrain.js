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
 * Returns { dist, tNorm, width, elev, cx, cz }.
 */
export function closestOnSpline(waypoints, x, z) {
  let bestDistSq = Infinity;
  let bestT = 0;
  let bestW = 28;
  let bestElev = 0;
  let bestCx = 0;
  let bestCz = 0;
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
    }
  }
  return {
    dist: Math.sqrt(bestDistSq),
    tNorm: bestT,
    width: bestW,
    elev: bestElev,
    cx: bestCx,
    cz: bestCz,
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
    surface = "semilow"; // Semi-rough transition cut (Golf Clash visual polish!)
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
 * Builds the lush, sunlit Golf Clash-style 3D environment for ANY of the 27 real Kaeng Krachan holes.
 */
export function buildCourseWorld(scene, hole, isMobile) {
  const group = new THREE.Group();
  const disposables = [];
  const track = (item) => { disposables.push(item); return item; };

  // Dynamic terrain bounds sized cleanly to the hole's actual length (125 yds .. 579 yds!)
  const maxAbsX = Math.max(120, Math.abs(hole.greenCenter.x) + 125);
  const sizeX = maxAbsX * 2.15;
  const sizeZ = hole.lenM + 240;
  const centerX = hole.greenCenter.x * 0.45;
  const centerZ = 0;

  // 1. Vibrant Tropical Daylight Sky Dome + Sun Halo
  const skyRadius = Math.max(540, sizeZ * 0.85);
  const skyGeo = track(new THREE.SphereGeometry(skyRadius, 32, 20));
  const sunDir = new THREE.Vector3(...hole.palette.sunPos).normalize();
  const skyMat = track(new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(hole.palette.skyTop) },
      uMid: { value: new THREE.Color(hole.palette.skyMid) },
      uHorizon: { value: new THREE.Color(hole.palette.skyHorizon) },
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
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.26, h));
        col = mix(col, uTop, smoothstep(0.22, 0.82, h));
        float sunAmt = max(dot(d, uSunDir), 0.0);
        col += vec3(1.0, 0.94, 0.78) * pow(sunAmt, 20.0) * 0.42;
        col += vec3(1.0, 0.99, 0.94) * pow(sunAmt, 360.0) * 1.1;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  }));
  group.add(new THREE.Mesh(skyGeo, skyMat));

  // Soft Floating Tropical Cumulus Clouds over Kaeng Krachan ridge
  const cloudGroup = new THREE.Group();
  const cloudGeo = track(new THREE.DodecahedronGeometry(14, 1));
  const cloudMat = track(new THREE.MeshBasicMaterial({ color: 0xfaf8f2, transparent: true, opacity: 0.72 }));
  for (let i = 0; i < 12; i++) {
    const cg = new THREE.Group();
    const ang = (i / 12) * Math.PI * 2;
    const rad = skyRadius * 0.56;
    cg.position.set(Math.cos(ang) * rad, 85 + (i % 3) * 24, Math.sin(ang) * rad);
    for (let p = 0; p < 3; p++) {
      const puff = new THREE.Mesh(cloudGeo, cloudMat);
      puff.position.set((p - 1) * 16, p === 1 ? 4 : 0, (p % 2) * 5);
      puff.scale.set(1.6, 0.52, 1.0);
      cg.add(puff);
    }
    cloudGroup.add(cg);
  }
  group.add(cloudGroup);

  scene.fog = new THREE.FogExp2(hole.palette.fogColor, hole.palette.fogDensity);

  // 2. Sculpted Multi-Surface Terrain Mesh with Vibrant Golf Clash Stripes!
  const segX = isMobile ? 120 : 156;
  const segZ = isMobile ? (hole.par === 3 ? 128 : 176) : (hole.par === 3 ? 164 : 230);
  const terrGeo = track(new THREE.PlaneGeometry(sizeX, sizeZ, segX, segZ));
  terrGeo.rotateX(-Math.PI * 0.5);
  terrGeo.translate(centerX, 0, centerZ);

  const posAttr = terrGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const { y, surface } = sampleTerrain(hole, x, z);
    posAttr.setY(i, y);

    const grain = (valueNoise2(x * 0.13, z * 0.13) - 0.5) * 0.048;
    const stripe = Math.sin((x * 0.48 + z * 0.42) * 0.85) > 0 ? 0.042 : -0.028;

    let r = 0.12, g = 0.34, b = 0.14;
    if (surface === "green") {
      // Bright fine-cut Golf Clash velvet Bermuda green with crisp mowing bands
      r = 0.24 + stripe * 0.9 + grain * 0.4;
      g = 0.68 + stripe * 1.2 + grain * 0.4;
      b = 0.24 + grain * 0.3;
    } else if (surface === "fringe") {
      r = 0.20 + grain * 0.4;
      g = 0.58 + grain * 0.4;
      b = 0.20 + grain * 0.3;
    } else if (surface === "tee") {
      r = 0.22 + stripe * 0.7;
      g = 0.62 + stripe * 1.0;
      b = 0.22;
    } else if (surface === "fairway") {
      // Vibrant sunlit striped fairway emerald
      r = 0.19 + stripe * 1.1 + grain * 0.5;
      g = 0.57 + stripe * 1.4 + grain * 0.5;
      b = 0.19 + grain * 0.3;
    } else if (surface === "semilow") {
      // Clean intermediate cut bordering the fairway
      r = 0.15 + grain * 0.5;
      g = 0.44 + grain * 0.6;
      b = 0.16 + grain * 0.3;
    } else if (surface === "bunker") {
      // Crisp bright ivory silica bunker sand
      r = 0.92 + grain * 0.4;
      g = 0.87 + grain * 0.4;
      b = 0.72 + grain * 0.3;
    } else if (surface === "water") {
      r = 0.10; g = 0.24; b = 0.28;
    } else {
      // Lush Phetchaburi forest rough & tropical mountain hillsides
      const altTint = clamp((y - 10) / 55, 0, 1);
      r = 0.12 + grain * 0.45 + altTint * 0.05;
      g = 0.34 + grain * 0.65 - altTint * 0.03;
      b = 0.14 + grain * 0.35 + altTint * 0.04;
    }

    colors[i * 3] = clamp(r, 0, 1);
    colors[i * 3 + 1] = clamp(g, 0, 1);
    colors[i * 3 + 2] = clamp(b, 0, 1);
  }

  terrGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  terrGeo.computeVertexNormals();

  const terrMat = track(new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.02,
  }));
  const terrMesh = new THREE.Mesh(terrGeo, terrMat);
  terrMesh.receiveShadow = true;
  group.add(terrMesh);

  // Exact O(1) GPU-Triangle Barycentric Height Lookup matching THREE.PlaneGeometry triangulation!
  // Guarantees ball, cup rim, tee markers, and slope grid sit 100.0% flush on rendered grass (zero sinking!).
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

  // 3. Reflective Animated Local Lake / Reservoir Surfaces (per-lake elliptical basins — zero global ocean flooding!)
  let waterUniforms = null;
  if (hole.lakes.length > 0) {
    // Subdivided unit polar disc (12 radial rings × 48 angular segments) for smooth wave motion & tucked shorelines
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
      uDeep: { value: new THREE.Color(0x0b4b68) },
      uShallow: { value: new THREE.Color(0x1f8da8) },
      uSky: { value: new THREE.Color(hole.palette.skyMid) },
    };
    const waterMat = track(new THREE.ShaderMaterial({
      transparent: true,
      uniforms: waterUniforms,
      vertexShader: `
        uniform float uTime;
        varying vec3 vWorldPos;
        varying float vWave;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          float rimFade = 1.0 - smoothstep(0.76, 1.0, length(position.xz));
          float w = (sin(wp.x * 0.24 + uTime * 1.5) * 0.05 + cos(wp.z * 0.22 - uTime * 1.2) * 0.045) * rimFade;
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
        void main() {
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          vec3 n = normalize(vec3(
            sin(vWorldPos.x * 0.42 + uTime * 1.9) * 0.08,
            1.0,
            cos(vWorldPos.z * 0.38 - uTime * 1.6) * 0.08
          ));
          float fresnel = pow(1.0 - max(dot(viewDir, n), 0.0), 3.0);
          vec3 col = mix(uDeep, uShallow, 0.38 + vWave * 2.8);
          col = mix(col, uSky, fresnel * 0.58);
          vec3 halfV = normalize(uSunDir + viewDir);
          float spec = pow(max(dot(n, halfV), 0.0), 84.0);
          col += vec3(1.0, 0.96, 0.84) * spec * 0.9;
          gl_FragColor = vec4(col, 0.92);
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

  // 4. Instanced Lush Sun-Drenched Tropical Trees Flanking the Spline Corridor!
  const treeCoords = [];
  const treeTarget = isMobile ? 280 : 460;
  let seed = (hole.num * 3571 + hole.course.charCodeAt(0) * 997) >>> 0;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  let tries = 0;
  while (treeCoords.length < treeTarget && tries < 5200) {
    tries++;
    const x = centerX + (rand() - 0.5) * (sizeX * 0.88);
    const z = centerZ + (rand() - 0.5) * (sizeZ * 0.88);
    const sp = closestOnSpline(hole.waypoints, x, z);

    // Keep clean unobstructed playing corridor + tee & green margins!
    if (sp.dist < sp.width * 0.5 + 9.5) continue;
    if (Math.hypot(x - hole.tee.x, z - hole.tee.z) < 22) continue;
    if (Math.hypot(x - hole.greenCenter.x, z - hole.greenCenter.z) < 26) continue;

    const { y, surface } = sampleTerrain(hole, x, z);
    if (surface !== "rough") continue;
    let nearLake = false;
    for (const lk of hole.lakes) {
      const ldx = x - lk.x, ldz = z - lk.z;
      const lc = Math.cos(lk.rot || 0), ls = Math.sin(lk.rot || 0);
      const lrx = (ldx * lc - ldz * ls) / lk.rx;
      const lrz = (ldx * ls + ldz * lc) / lk.rz;
      if (Math.hypot(lrx, lrz) < 1.24) { nearLake = true; break; }
    }
    if (nearLake) continue;

    treeCoords.push({
      x, y, z,
      scale: 0.82 + rand() * 1.05,
      rotY: rand() * Math.PI * 2,
      shade: 0.78 + rand() * 0.36,
    });
  }

  if (treeCoords.length > 0) {
    const trunkGeo = track(new THREE.CylinderGeometry(0.24, 0.48, 4.4, 6));
    trunkGeo.translate(0, 2.2, 0);
    const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x6c533c, roughness: 0.92 }));
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
    trunks.castShadow = !isMobile;

    // White base mat color so instanceColor is never double-multiplied dark!
    const crownLoGeo = track(new THREE.DodecahedronGeometry(2.8, 1));
    crownLoGeo.scale(1.15, 0.78, 1.15);
    crownLoGeo.translate(0, 5.1, 0);
    const crownLoMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84 }));
    const crownsLo = new THREE.InstancedMesh(crownLoGeo, crownLoMat, treeCoords.length);
    crownsLo.castShadow = !isMobile;
    crownsLo.receiveShadow = true;

    const crownHiGeo = track(new THREE.DodecahedronGeometry(2.05, 1));
    crownHiGeo.scale(1.08, 0.84, 1.08);
    crownHiGeo.translate(0.35, 7.0, -0.2);
    const crownHiMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.80 }));
    const crownsHi = new THREE.InstancedMesh(crownHiGeo, crownHiMat, treeCoords.length);
    crownsHi.castShadow = !isMobile;
    crownsHi.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const c = new THREE.Color();
    treeCoords.forEach((t, idx) => {
      dummy.position.set(t.x, t.y - 0.25, t.z);
      dummy.rotation.set(0, t.rotY, 0);
      dummy.scale.set(t.scale, t.scale * (0.9 + (idx % 5) * 0.06), t.scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(idx, dummy.matrix);
      crownsLo.setMatrixAt(idx, dummy.matrix);
      crownsHi.setMatrixAt(idx, dummy.matrix);

      c.setRGB(0.14 * t.shade, 0.39 * t.shade, 0.16 * t.shade);
      crownsLo.setColorAt(idx, c);
      c.setRGB(0.24 * t.shade, 0.54 * t.shade, 0.22 * t.shade);
      crownsHi.setColorAt(idx, c);
    });
    trunks.instanceMatrix.needsUpdate = true;
    crownsLo.instanceMatrix.needsUpdate = true;
    crownsHi.instanceMatrix.needsUpdate = true;
    if (crownsLo.instanceColor) crownsLo.instanceColor.needsUpdate = true;
    if (crownsHi.instanceColor) crownsHi.instanceColor.needsUpdate = true;
    group.add(trunks, crownsLo, crownsHi);
  }

  // 5. (Blue tee marker spheres removed for clean, unobstructed portrait mobile tee view)

  // 6. Cup Liner + Fluttering Yellow-Gold Championship Flagstick (flush on exact triangle surface + slope!)
  const pinY = getExactMeshY(hole.pin.x, hole.pin.z);
  const pinN = sampleNormal(hole, hole.pin.x, hole.pin.z);
  const cupGroup = new THREE.Group();
  cupGroup.position.set(hole.pin.x, pinY + 0.018, hole.pin.z);
  cupGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pinN);

  const cupOuterGeo = track(new THREE.RingGeometry(0.125, 0.195, 28));
  cupOuterGeo.rotateX(-Math.PI * 0.5);
  const cupOuter = new THREE.Mesh(cupOuterGeo, track(new THREE.MeshBasicMaterial({ color: 0xf7f4eb, polygonOffset: true, polygonOffsetFactor: -2 })));

  const cupInGeo = track(new THREE.CircleGeometry(0.128, 28));
  cupInGeo.rotateX(-Math.PI * 0.5);
  const cupIn = new THREE.Mesh(cupInGeo, track(new THREE.MeshBasicMaterial({ color: 0x0a110e, polygonOffset: true, polygonOffsetFactor: -3 })));
  cupIn.position.y = 0.004;
  cupGroup.add(cupOuter, cupIn);
  group.add(cupGroup);

  const poleGeo = track(new THREE.CylinderGeometry(0.035, 0.04, 3.8, 8));
  poleGeo.translate(0, 1.9, 0);
  const pole = new THREE.Mesh(poleGeo, track(new THREE.MeshStandardMaterial({ color: 0xf4cf55, metalness: 0.25, roughness: 0.3 })));
  pole.position.set(hole.pin.x, pinY, hole.pin.z);
  pole.castShadow = true;
  group.add(pole);

  const flagGeo = track(new THREE.PlaneGeometry(1.45, 0.82, 12, 4));
  flagGeo.translate(0.725, 0, 0);
  const flagBaseX = new Float32Array(flagGeo.attributes.position.count);
  for (let i = 0; i < flagBaseX.length; i++) flagBaseX[i] = flagGeo.attributes.position.getX(i);

  const flagMat = track(new THREE.MeshStandardMaterial({
    color: 0xd94132,
    emissive: 0x45110b,
    emissiveIntensity: 0.3,
    side: THREE.DoubleSide,
    roughness: 0.5,
  }));
  const flagMesh = new THREE.Mesh(flagGeo, flagMat);
  flagMesh.position.set(hole.pin.x, pinY + 3.35, hole.pin.z);
  group.add(flagMesh);

  // 7. Golf Clash 5-Ring Concentric Target Bullseye (floats smoothly over ground where you aim!)
  const bullseye = new THREE.Group();
  const ringSpecs = [
    [0.0,  0.55, 0xf2c94c], // Gold center
    [0.55, 1.15, 0xe04f3d], // Red ring
    [1.15, 1.85, 0x2f88e6], // Blue ring
    [1.85, 2.55, 0x161d24], // Slate ring
    [2.55, 3.25, 0xf7f5ef], // White outer ring
  ];
  for (const [rIn, rOut, hex] of ringSpecs) {
    const rg = track(rIn === 0 ? new THREE.CircleGeometry(rOut, 28) : new THREE.RingGeometry(rIn, rOut, 32));
    rg.rotateX(-Math.PI * 0.5);
    const rm = track(new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.84, depthWrite: false }));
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
  slopeGrid.add(new THREE.LineSegments(gridGeo, track(new THREE.LineBasicMaterial({ color: 0xf7f5ef, transparent: true, opacity: 0.36 }))));
  group.add(slopeGrid);

  scene.add(group);

  function update(time, windRad, windMph) {
    if (waterUniforms) waterUniforms.uTime.value = time;
    cloudGroup.rotation.y = time * 0.004;

    flagMesh.rotation.y = windRad;
    const pos = flagGeo.attributes.position;
    const amp = 0.06 + clamp(windMph / 16, 0, 1) * 0.16;
    const freq = 4.4 + windMph * 0.36;
    for (let i = 0; i < pos.count; i++) {
      const lx = flagBaseX[i];
      pos.setZ(i, Math.sin(lx * 3.5 - time * freq) * amp * (lx / 1.45));
    }
    pos.needsUpdate = true;
  }

  function dispose() {
    scene.remove(group);
    for (const d of disposables) {
      if (d && typeof d.dispose === "function") d.dispose();
    }
  }

  return { group, bullseye, slopeGrid, getExactMeshY, update, dispose };
}
