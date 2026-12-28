import * as THREE from "three";

// Smooth mathematical helpers for continuous C1 terrain & physics alignment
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
    freq *= 2.03;
    amp *= 0.5;
  }
  return sum;
}

/**
 * Shared Continuous Heightfield & Surface Classifier.
 * Used identically by both the 3D terrain mesh generator and the 120Hz golf physics engine.
 */
export function sampleTerrain(hole, x, z) {
  const tee = hole.tee;
  const gc = hole.greenCenter;
  const elevM = -hole.elevationFt * 0.3048; // Tee elevation relative to green (green center = 0m)

  // Normalized distance to tee box (rectangular plateau)
  const teeDx = Math.abs(x - tee.x);
  const teeDz = Math.abs(z - tee.z);
  const teeBoxDist = Math.max(teeDx - 6.0, teeDz - 4.5);
  const teeMask = 1.0 - smoothstep(0.0, 9.5, Math.max(0, teeBoxDist));
  const isTeeSurface = teeDx <= 6.2 && teeDz <= 4.7;

  // Normalized distance to undulating green ellipse
  const gx = (x - gc.x) / hole.greenRadiusX;
  const gz = (z - gc.z) / hole.greenRadiusZ;
  // Subtle organic kidney shape modulation
  const ang = Math.atan2(gz, gx);
  const organic = 1.0 + 0.08 * Math.sin(ang * 2.0 + 0.6) + 0.05 * Math.cos(ang * 3.0 - 0.4);
  const gDist = Math.hypot(gx, gz) / organic;
  const greenMask = 1.0 - smoothstep(0.92, 1.48, gDist);
  const isGreen = gDist <= 1.0;
  const isFringe = !isGreen && gDist <= 1.24;

  // Green contour elevation (true multi-tier slope readable on the putting grid!)
  const sp = hole.slopeProfile;
  const tierBlend = smoothstep(sp.tierZ - 3.6, sp.tierZ + 3.6, z);
  const greenH =
    (x - gc.x) * sp.tiltX +
    (z - gc.z) * sp.tiltZ -
    tierBlend * sp.tierDrop +
    0.18 * Math.sin((x - gc.x) * 0.16) * Math.cos((z - gc.z) * 0.16);

  // Base terrain macro elevation by course archetype
  let baseH = 0;
  let isFairway = false;

  if (hole.id === "mountain") {
    // Dramatic Jack Nicklaus canyon drop between elevated mountain tee and plateau green
    const zNorm = clamp((z - gc.z) / (tee.z - gc.z), 0, 1);
    const canyonDip = Math.sin(zNorm * Math.PI); // Deepest in middle between tee and green
    baseH = elevM * Math.pow(zNorm, 1.4) - canyonDip * 11.5;

    // Surrounding Tenasserim / Kaeng Krachan dramatic mountain ridges around bowl
    const ridgeSide = smoothstep(26, 98, Math.abs(x));
    const ridgeBack = smoothstep(-94, -172, z);
    const ridgeFront = smoothstep(92, 165, z);
    const mountainNoise = (fbm(x * 0.018 + 3.1, z * 0.018 - 1.7, 4) * 0.5 + 0.5);
    const peaks = (ridgeSide * 48 + ridgeBack * 76 + ridgeFront * 24) * (0.45 + 0.85 * mountainNoise);
    baseH += peaks + fbm(x * 0.045, z * 0.045, 2) * 1.4;

    // Sculpted fairway bailout apron along right edge & front of green
    const fwPathX = Math.sin((z - gc.z) * 0.025) * 9.0 + 4.0;
    const fwDist = Math.abs(x - fwPathX);
    if (z > gc.z - 22 && z < tee.z - 10 && fwDist < 17.5 && baseH > hole.waterLevel + 1.4) {
      isFairway = true;
    }
  } else if (hole.id === "lake") {
    // Sweeping reservoir lake between tee and peninsula green + wooden walkway corridor on right
    const lakeCenterZ = (tee.z + gc.z) * 0.5 + 2.0;
    const lakeRx = 115.0;
    const lakeRz = 54.0;
    const lx = x / lakeRx;
    const lz = (z - lakeCenterZ) / lakeRz;
    const lakeFactor = 1.0 - smoothstep(0.65, 1.08, Math.hypot(lx, lz));

    // Scenic land peninsula extending out to support the green & right cart bridge
    const penDist = Math.hypot((x - 16) / 36, (z - (gc.z - 14)) / 32);
    const penMask = 1.0 - smoothstep(0.62, 1.05, penDist);

    const zNorm = clamp((z - gc.z) / (tee.z - gc.z), 0, 1);
    baseH = elevM * smoothstep(0.55, 1.0, zNorm) - lakeFactor * (1.0 - penMask) * 4.4;

    // Distant Kaeng Krachan hills framing the lake horizon
    const farDist = smoothstep(82, 175, Math.hypot(x * 0.85, z + 20));
    const hillNoise = fbm(x * 0.016 - 2.3, z * 0.016 + 4.1, 4) * 0.5 + 0.5;
    baseH += farDist * (18 + 56 * hillNoise) + fbm(x * 0.04, z * 0.04, 2) * 0.65;

    // Fairway skirt behind/right of peninsula green
    if (penMask > 0.35 && baseH > hole.waterLevel + 0.6) isFairway = true;
  } else {
    // Valley B: Uphill rainforest amphitheater climbing +18 ft from tee to elevated green
    const zNorm = clamp((z - gc.z) / (tee.z - gc.z), 0, 1);
    baseH = elevM * smoothstep(0.08, 0.92, zNorm);
    // Amphitheater lush side ridges embracing the valley fairway
    const wallSide = smoothstep(24, 92, Math.abs(x));
    const wallBack = smoothstep(-98, -170, z);
    const valleyNoise = fbm(x * 0.02 + 5.4, z * 0.02 + 1.2, 4) * 0.5 + 0.5;
    baseH += (wallSide * 38 + wallBack * 54) * (0.45 + 0.8 * valleyNoise) + fbm(x * 0.05, z * 0.05, 2) * 0.9;

    // Sweeping center fairway ribbon climbing the valley floor
    const fwCenter = Math.sin(z * 0.022) * 6.0;
    if (z > gc.z - 22 && z < tee.z + 8 && Math.abs(x - fwCenter) < 19.5) {
      isFairway = true;
    }
  }

  // Blend smoothly into flat elevated Tee Pad and Undulating Plateau Green
  let y = baseH;
  y = y * (1.0 - teeMask) + elevM * teeMask;
  y = y * (1.0 - greenMask) + greenH * greenMask;

  // Sculpted Nicklaus Pot Bunkers (recessed sand + slight grassy lip on green side)
  let isBunker = false;
  for (const b of hole.bunkers) {
    const dx = x - b.x;
    const dz = z - b.z;
    const c = Math.cos(b.rot), s = Math.sin(b.rot);
    const rx = (dx * c - dz * s) / b.rx;
    const rz = (dx * s + dz * c) / b.rz;
    const bd = Math.hypot(rx, rz);
    if (bd < 1.38) {
      if (bd < 1.0) {
        const bowl = Math.cos(bd * Math.PI * 0.5);
        y -= b.depth * Math.pow(bowl, 0.72);
        isBunker = true;
      } else {
        // Subtle raised mound lip framing the bunker
        const lip = Math.sin(((bd - 1.0) / 0.38) * Math.PI);
        y += lip * 0.42;
      }
    }
  }

  // Determine exact physical surface classification
  let surface = "rough";
  if (y <= hole.waterLevel + 0.02 && !isGreen && !isTeeSurface) {
    surface = "water";
  } else if (isBunker) {
    surface = "bunker";
  } else if (isGreen) {
    surface = "green";
  } else if (isFringe) {
    surface = "fringe";
  } else if (isTeeSurface) {
    surface = "tee";
  } else if (isFairway) {
    surface = "fairway";
  }

  return { y, surface };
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
 * Builds the entire lush sunlit 3D Three.js environment for the selected Kaeng Krachan hole.
 * Returns { group, update(time, windRad, windMph), slopeGrid, dispose() }.
 */
export function buildCourseWorld(scene, hole, isMobile) {
  const group = new THREE.Group();
  const disposables = [];
  const track = (item) => { disposables.push(item); return item; };

  // 1. Atmospheric Tropical Golden-Hour Sky Dome
  const skyGeo = track(new THREE.SphereGeometry(420, 32, 20));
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
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.28, h));
        col = mix(col, uTop, smoothstep(0.24, 0.85, h));
        float sunAmt = max(dot(d, uSunDir), 0.0);
        col += vec3(1.0, 0.92, 0.72) * pow(sunAmt, 24.0) * 0.42;
        col += vec3(1.0, 0.98, 0.92) * pow(sunAmt, 380.0) * 1.1;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  }));
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  group.add(skyMesh);

  // Scene Fog matching golden tropical horizon haze
  scene.fog = new THREE.FogExp2(hole.palette.fogColor, hole.palette.fogDensity);

  // 2. High-Resolution Sculpted Terrain Mesh with PGA Mowed Stripes & Organic Shading
  const sizeX = 320;
  const sizeZ = 340;
  const segX = isMobile ? 128 : 168;
  const segZ = isMobile ? 136 : 180;
  const terrGeo = track(new THREE.PlaneGeometry(sizeX, sizeZ, segX, segZ));
  terrGeo.rotateX(-Math.PI * 0.5);

  const posAttr = terrGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const cTmp = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const { y, surface } = sampleTerrain(hole, x, z);
    posAttr.setY(i, y);

    // Subtle organic grain & PGA alternating mowing stripes
    const grain = (valueNoise2(x * 0.14, z * 0.14) - 0.5) * 0.055;
    const stripe = Math.sin((x * 0.65 + z * 0.35) * 0.95) > 0 ? 0.032 : -0.022;

    if (surface === "green") {
      // Fine-cut velvet championship Bermuda green with crisp mowing bands
      cTmp.setRGB(0.20 + stripe * 0.8 + grain * 0.4, 0.56 + stripe * 1.1 + grain * 0.4, 0.23 + grain * 0.3);
    } else if (surface === "fringe") {
      cTmp.setRGB(0.17 + grain * 0.5, 0.47 + grain * 0.5, 0.19 + grain * 0.3);
    } else if (surface === "tee") {
      cTmp.setRGB(0.21 + stripe * 0.6, 0.54 + stripe * 0.9, 0.22);
    } else if (surface === "fairway") {
      cTmp.setRGB(0.16 + stripe + grain * 0.6, 0.45 + stripe * 1.2 + grain * 0.6, 0.17 + grain * 0.3);
    } else if (surface === "bunker") {
      // Sculpted bright white-cream silica bunker sand
      cTmp.setRGB(0.86 + grain * 0.5, 0.81 + grain * 0.5, 0.66 + grain * 0.4);
    } else if (surface === "water") {
      // Submerged dark teal-slate reservoir bed near shore
      cTmp.setRGB(0.12, 0.22, 0.21);
    } else {
      // Deep tropical Phetchaburi rough & rocky mountain forest slopes
      const altTint = clamp((y - 12) / 55, 0, 1);
      cTmp.setRGB(
        0.10 + grain * 0.5 + altTint * 0.06,
        0.28 + grain * 0.7 - altTint * 0.04,
        0.13 + grain * 0.4 + altTint * 0.05
      );
    }
    colors[i * 3] = clamp(cTmp.r, 0, 1);
    colors[i * 3 + 1] = clamp(cTmp.g, 0, 1);
    colors[i * 3 + 2] = clamp(cTmp.b, 0, 1);
  }

  terrGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  terrGeo.computeVertexNormals();

  const terrMat = track(new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.02,
  }));
  const terrMesh = new THREE.Mesh(terrGeo, terrMat);
  terrMesh.receiveShadow = true;
  group.add(terrMesh);

  // 3. Animated Tropical Reservoir / Canyon Water Shader
  let waterUniforms = null;
  if (hole.waterLevel > -12.0) {
    const waterGeo = track(new THREE.PlaneGeometry(310, 310, 48, 48));
    waterGeo.rotateX(-Math.PI * 0.5);
    waterUniforms = {
      uTime: { value: 0 },
      uSunDir: { value: sunDir },
      uDeep: { value: new THREE.Color(0x0c3c48) },
      uShallow: { value: new THREE.Color(0x1f6c78) },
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
          vec3 p = position;
          float w = sin(p.x * 0.26 + uTime * 1.4) * 0.06 + cos(p.z * 0.22 - uTime * 1.1) * 0.05;
          p.y += w;
          vWave = w;
          vec4 wp = modelMatrix * vec4(p, 1.0);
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
            sin(vWorldPos.x * 0.45 + uTime * 1.8) * 0.09,
            1.0,
            cos(vWorldPos.z * 0.42 - uTime * 1.5) * 0.09
          ));
          float fresnel = pow(1.0 - max(dot(viewDir, n), 0.0), 3.0);
          vec3 waterCol = mix(uDeep, uShallow, 0.35 + vWave * 2.5);
          waterCol = mix(waterCol, uSky, fresnel * 0.62);
          vec3 halfV = normalize(uSunDir + viewDir);
          float spec = pow(max(dot(n, halfV), 0.0), 90.0);
          waterCol += vec3(1.0, 0.94, 0.78) * spec * 0.85;
          gl_FragColor = vec4(waterCol, 0.92);
        }
      `,
    }));
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.y = hole.waterLevel;
    group.add(waterMesh);
  }

  // 4. Instanced Lush Tropical Rain-Trees & Mountain Pines (Low Draw Calls, High Craft!)
  const treeCoords = [];
  const treeCountTarget = isMobile ? 230 : 380;
  let seed = hole.index * 9973 + 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  let tries = 0;
  while (treeCoords.length < treeCountTarget && tries < 3600) {
    tries++;
    const x = (rand() - 0.5) * 285;
    const z = (rand() - 0.5) * 305;

    // Keep clean unobstructed sightline corridor & explorer helicopter vantage clear of trees!
    const inCorridorZ = z > hole.greenCenter.z - 22 && z < hole.tee.z + 36;
    if (inCorridorZ && Math.abs(x) < 28.0) continue;

    // Keep clear of explorer aerial camera neighborhood
    if (Math.hypot(x - hole.explorerCam.pos[0], z - hole.explorerCam.pos[2]) < 24) continue;

    // Keep clear of tee box and green surroundings
    if (Math.hypot(x - hole.tee.x, z - hole.tee.z) < 17) continue;
    if (Math.hypot(x - hole.greenCenter.x, z - hole.greenCenter.z) < 26) continue;

    const { y, surface } = sampleTerrain(hole, x, z);
    if (surface !== "rough") continue;
    if (y <= hole.waterLevel + 1.1) continue;

    treeCoords.push({
      x, y, z,
      scale: 0.78 + rand() * 0.95,
      rotY: rand() * Math.PI * 2,
      shade: 0.78 + rand() * 0.42,
    });
  }

  if (treeCoords.length > 0) {
    const trunkGeo = track(new THREE.CylinderGeometry(0.24, 0.46, 4.2, 6));
    trunkGeo.translate(0, 2.1, 0);
    const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x6b523b, roughness: 0.92 }));
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
    trunks.castShadow = !isMobile;

    // Base color = 0xffffff so per-instance lush tropical green is NOT double-multiplied to black!
    const crownLowerGeo = track(new THREE.DodecahedronGeometry(2.65, 1));
    crownLowerGeo.scale(1.15, 0.76, 1.15);
    crownLowerGeo.translate(0, 4.9, 0);
    const crownLowerMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84 }));
    const crownsLower = new THREE.InstancedMesh(crownLowerGeo, crownLowerMat, treeCoords.length);
    crownsLower.castShadow = !isMobile;
    crownsLower.receiveShadow = true;

    const crownUpperGeo = track(new THREE.DodecahedronGeometry(1.95, 1));
    crownUpperGeo.scale(1.08, 0.82, 1.08);
    crownUpperGeo.translate(0.35, 6.7, -0.2);
    const crownUpperMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.80 }));
    const crownsUpper = new THREE.InstancedMesh(crownUpperGeo, crownUpperMat, treeCoords.length);
    crownsUpper.castShadow = !isMobile;
    crownsUpper.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    treeCoords.forEach((t, idx) => {
      dummy.position.set(t.x, t.y - 0.25, t.z);
      dummy.rotation.set(0, t.rotY, 0);
      dummy.scale.set(t.scale, t.scale * (0.9 + (idx % 5) * 0.06), t.scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(idx, dummy.matrix);
      crownsLower.setMatrixAt(idx, dummy.matrix);
      crownsUpper.setMatrixAt(idx, dummy.matrix);

      col.setRGB(0.14 * t.shade, 0.36 * t.shade, 0.17 * t.shade);
      crownsLower.setColorAt(idx, col);
      col.setRGB(0.22 * t.shade, 0.49 * t.shade, 0.22 * t.shade);
      crownsUpper.setColorAt(idx, col);
    });
    trunks.instanceMatrix.needsUpdate = true;
    crownsLower.instanceMatrix.needsUpdate = true;
    crownsUpper.instanceMatrix.needsUpdate = true;
    if (crownsLower.instanceColor) crownsLower.instanceColor.needsUpdate = true;
    if (crownsUpper.instanceColor) crownsUpper.instanceColor.needsUpdate = true;

    group.add(trunks, crownsLower, crownsUpper);
  }

  // 5. Championship Tee Box Details (Brushed Brass Tee Markers + Pine Stone Signboard)
  const teeY = sampleTerrain(hole, hole.tee.x, hole.tee.z).y;
  const markerGeo = track(new THREE.SphereGeometry(0.16, 12, 10));
  const markerMat = track(new THREE.MeshStandardMaterial({ color: 0xc6a463, metalness: 0.72, roughness: 0.28 }));
  const mLeft = new THREE.Mesh(markerGeo, markerMat);
  mLeft.position.set(hole.tee.x - 2.6, teeY + 0.14, hole.tee.z);
  const mRight = new THREE.Mesh(markerGeo, markerMat);
  mRight.position.set(hole.tee.x + 2.6, teeY + 0.14, hole.tee.z);
  mLeft.castShadow = mRight.castShadow = true;
  group.add(mLeft, mRight);

  // Subtle architectural tee granite pedestal on right edge of tee box
  const postGeo = track(new THREE.BoxGeometry(0.9, 1.15, 0.22));
  const postMat = track(new THREE.MeshStandardMaterial({ color: 0x16241d, roughness: 0.75 }));
  const signPost = new THREE.Mesh(postGeo, postMat);
  signPost.position.set(hole.tee.x + 4.9, teeY + 0.55, hole.tee.z - 2.4);
  signPost.rotation.y = -0.35;
  signPost.castShadow = true;
  const plaqueGeo = track(new THREE.BoxGeometry(0.76, 0.42, 0.24));
  const plaque = new THREE.Mesh(plaqueGeo, markerMat);
  plaque.position.set(0, 0.22, 0);
  signPost.add(plaque);
  group.add(signPost);

  // 6. Cup Liner + Fluttering Brass-Trim Championship Pin Flag
  const pinY = sampleTerrain(hole, hole.pin.x, hole.pin.z).y;
  const cupOuterGeo = track(new THREE.RingGeometry(0.11, 0.18, 24));
  cupOuterGeo.rotateX(-Math.PI * 0.5);
  const cupOuterMat = track(new THREE.MeshBasicMaterial({ color: 0xf4f0e6 }));
  const cupRing = new THREE.Mesh(cupOuterGeo, cupOuterMat);
  cupRing.position.set(hole.pin.x, pinY + 0.02, hole.pin.z);

  const cupHoleGeo = track(new THREE.CircleGeometry(0.115, 24));
  cupHoleGeo.rotateX(-Math.PI * 0.5);
  const cupHoleMat = track(new THREE.MeshBasicMaterial({ color: 0x090f0c }));
  const cupHole = new THREE.Mesh(cupHoleGeo, cupHoleMat);
  cupHole.position.set(hole.pin.x, pinY + 0.025, hole.pin.z);
  group.add(cupRing, cupHole);

  const poleGeo = track(new THREE.CylinderGeometry(0.032, 0.038, 3.6, 8));
  poleGeo.translate(0, 1.8, 0);
  const poleMat = track(new THREE.MeshStandardMaterial({ color: 0xf3efe6, metalness: 0.2, roughness: 0.35 }));
  const pole = new THREE.Mesh(poleGeo, poleMat);
  pole.position.set(hole.pin.x, pinY, hole.pin.z);
  pole.castShadow = true;
  group.add(pole);

  // Fluttering animated flag geometry
  const flagGeo = track(new THREE.PlaneGeometry(1.35, 0.78, 12, 4));
  flagGeo.translate(0.675, 0, 0);
  const flagBaseX = new Float32Array(flagGeo.attributes.position.count);
  for (let i = 0; i < flagBaseX.length; i++) flagBaseX[i] = flagGeo.attributes.position.getX(i);

  const flagMat = track(new THREE.MeshStandardMaterial({
    color: 0xc6a463,
    emissive: 0x3b2d12,
    emissiveIntensity: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.55,
  }));
  const flagMesh = new THREE.Mesh(flagGeo, flagMat);
  flagMesh.position.set(hole.pin.x, pinY + 3.18, hole.pin.z);
  group.add(flagMesh);

  // 7. On-Green 3D Architectural Slope Reading Grid (shown automatically when putting!)
  const slopeGrid = new THREE.Group();
  slopeGrid.visible = false;
  const gridVerts = [];
  const step = 2.0;
  const rx = hole.greenRadiusX;
  const rz = hole.greenRadiusZ;
  for (let gx = -rx; gx <= rx; gx += step) {
    for (let gz = -rz; gz <= rz; gz += step) {
      const wx = hole.greenCenter.x + gx;
      const wz = hole.greenCenter.z + gz;
      const s0 = sampleTerrain(hole, wx, wz);
      if (s0.surface !== "green") continue;

      const sX = sampleTerrain(hole, wx + step, wz);
      if (sX.surface === "green") {
        gridVerts.push(wx, s0.y + 0.045, wz, wx + step, sX.y + 0.045, wz);
      }
      const sZ = sampleTerrain(hole, wx, wz + step);
      if (sZ.surface === "green") {
        gridVerts.push(wx, s0.y + 0.045, wz, wx, sZ.y + 0.045, wz + step);
      }
    }
  }
  const gridGeo = track(new THREE.BufferGeometry());
  gridGeo.setAttribute("position", new THREE.Float32BufferAttribute(gridVerts, 3));
  const gridMat = track(new THREE.LineBasicMaterial({ color: 0xf3efe6, transparent: true, opacity: 0.34 }));
  slopeGrid.add(new THREE.LineSegments(gridGeo, gridMat));
  group.add(slopeGrid);

  scene.add(group);

  function update(time, windRad, windMph) {
    if (waterUniforms) waterUniforms.uTime.value = time;

    // Align flag mesh with live mountain wind direction & flutter proportional to wind speed
    flagMesh.rotation.y = windRad;
    const pos = flagGeo.attributes.position;
    const amp = 0.06 + clamp(windMph / 16, 0, 1) * 0.14;
    const freq = 4.2 + windMph * 0.35;
    for (let i = 0; i < pos.count; i++) {
      const lx = flagBaseX[i];
      const wave = Math.sin(lx * 3.6 - time * freq) * amp * (lx / 1.35);
      pos.setZ(i, wave);
    }
    pos.needsUpdate = true;
  }

  function dispose() {
    scene.remove(group);
    for (const d of disposables) {
      if (d && typeof d.dispose === "function") d.dispose();
    }
  }

  return { group, slopeGrid, update, dispose };
}
