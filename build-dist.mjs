import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const DIST = path.join(ROOT, "dist");

function rmrf(p) {
  if (fs.existsSync(p)) fs.rmSync(p, { recursive: true, force: true });
}

function copyDir(src, dst, filter = null) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (filter && !filter(s, entry)) continue;
    if (entry.isDirectory()) copyDir(s, d, filter);
    else fs.copyFileSync(s, d);
  }
}

rmrf(DIST);
fs.mkdirSync(DIST, { recursive: true });

// 1. Copy public/ -> dist/
copyDir(path.join(ROOT, "public"), DIST);

// 2. Copy minimal vendor assets (Three.js + self-hosted Latin/Thai/Mono webfonts only)
const vSrc = path.join(ROOT, "vendor");
const vDst = path.join(DIST, "vendor");

copyDir(path.join(vSrc, "three", "build"), path.join(vDst, "three", "build"));
copyDir(
  path.join(vSrc, "three", "examples", "jsm", "controls"),
  path.join(vDst, "three", "examples", "jsm", "controls")
);

// Keep only needed font subsets (latin + thai woff2 + index/400/500/600 css) to stay featherlight
const fontKeep = (full, entry) => {
  if (entry.isDirectory()) return entry.name === "files";
  const n = entry.name;
  if (n.endsWith(".css")) {
    return n === "index.css" || n === "400.css" || n === "500.css" || n === "600.css";
  }
  if (n.endsWith(".woff2")) {
    return (
      n.includes("latin-wght-normal") ||
      n.includes("thai-wght-normal") ||
      n.includes("latin-400-normal") ||
      n.includes("latin-500-normal") ||
      n.includes("latin-600-normal")
    );
  }
  return false;
};

copyDir(path.join(vSrc, "@fontsource-variable", "inter"), path.join(vDst, "@fontsource-variable", "inter"), fontKeep);
copyDir(path.join(vSrc, "@fontsource-variable", "anuphan"), path.join(vDst, "@fontsource-variable", "anuphan"), fontKeep);
copyDir(path.join(vSrc, "@fontsource", "ibm-plex-mono"), path.join(vDst, "@fontsource", "ibm-plex-mono"), fontKeep);

const MUST_EXIST = [
  "index.html",
  "styles.css",
  "app.js",
  "data/courses.js",
  "engine/terrain.js",
  "engine/physics.js",
  "engine/sharecard.js",
  "vendor/three/build/three.module.js",
  "vendor/three/examples/jsm/controls/OrbitControls.js",
  "vendor/@fontsource-variable/inter/index.css",
  "vendor/@fontsource-variable/anuphan/index.css",
  "vendor/@fontsource/ibm-plex-mono/500.css",
];

let missing = 0;
for (const rel of MUST_EXIST) {
  if (!fs.existsSync(path.join(DIST, rel))) {
    console.error("[build-dist] MISSING:", rel);
    missing++;
  }
}
if (missing > 0) process.exit(1);

let totalFiles = 0;
let totalBytes = 0;
function tally(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) tally(p);
    else {
      totalFiles++;
      totalBytes += fs.statSync(p).size;
    }
  }
}
tally(DIST);
console.log(`[build-dist] SUCCESS -> dist/ ready (${totalFiles} files, ${(totalBytes / 1024 / 1024).toFixed(2)} MB)`);
console.log(`[build-dist] Verified ${MUST_EXIST.length}/${MUST_EXIST.length} critical routes & assets.`);
