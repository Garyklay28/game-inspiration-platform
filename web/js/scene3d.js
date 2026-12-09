// 3D 레트로 컴퓨터: 스크롤 진행도 P 에 따라 플로피 삽입 → 로고 → 코인(크레딧) → 자동 편집 화면
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const MODEL_URL = "https://cdn.jsdelivr.net/gh/MahumSamar/crt-dive-studio-model@v1/pc.glb";
// 화면 유리: 모델 정면을 광선으로 훑어 맞춘 값. 유리 곡면은 다항식으로 근사 (평균 오차 0.2 mm)
const SCR = { cx: -0.022, cy: 0.40, w: 0.43, h: 0.252, tilt: -0.199, v0: -0.01 };
const GLASS = [0.096254, 0.0010354, -0.44887, -0.037565, -0.84282, -0.0019035, 0.57127, -0.56401, -1.504];
const glassZ = (x, y) => {
  const t = [1, x, x * x, y, y * y, x * y, x * x * y * y, x ** 4, y ** 4];
  return t.reduce((s, v, i) => s + v * GLASS[i], 0);
};
const FONT = '"Sometype Mono", ui-monospace, monospace';

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };

// 스크롤 상태 키프레임 (P = how 래퍼가 화면 위로 지나간 화면 수)
const KEYS = [
  { p: 0, ry: -0.78, rx: 0.16, y: 0, s: 0.94 },
  { p: 1, ry: -0.55, rx: 0.2, y: 0, s: 1 },
  { p: 2, ry: 0.38, rx: 0.12, y: 0, s: 1 },
  { p: 3, ry: -0.22, rx: 0.42, y: -0.02, s: 1 },
  { p: 4.6, ry: -1.05, rx: 0.18, y: 0.2, s: 0.96 },
];
function stateAt(P) {
  if (P <= KEYS[0].p) return { ...KEYS[0] };
  for (let i = 0; i < KEYS.length - 1; i++) {
    const a = KEYS[i], b = KEYS[i + 1];
    if (P <= b.p) {
      const e = smooth((P - a.p) / (b.p - a.p));
      return { ry: a.ry + (b.ry - a.ry) * e, rx: a.rx + (b.rx - a.rx) * e, y: a.y + (b.y - a.y) * e, s: a.s + (b.s - a.s) * e };
    }
  }
  return { ...KEYS[KEYS.length - 1] };
}
const floppyTarget = (P) => (P < 0.55 ? 0 : P < 1 ? 0.5 * (P - 0.55) / 0.45 : P < 1.6 ? 0.5 + 0.5 * (P - 1) / 0.6 : 1);
const coinTarget = (P) => clamp((P - 2.35) / 0.65);
const modeAt = (P) => (P < 1.55 ? "load" : P < 2.6 ? "logo" : P < 3.55 ? "coin" : "edit");

// ---------- 화면 캔버스 ----------
function makeScreen() {
  const cv = document.createElement("canvas");
  cv.width = 640; cv.height = 400;
  const g = cv.getContext("2d");
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  let mode = "load", glitch = 0, last = -1;

  const COIN = (() => { // 14×13 픽셀 코인, 가운데 "C"
    const m = [];
    for (let j = 0; j < 13; j++) for (let i = 0; i < 14; i++) {
      const dx = (i - 6.5) / 6.9, dy = (j - 6) / 6.4, r = dx * dx + dy * dy;
      if (r > 1) continue;
      let c = r > 0.62 ? "#c2500e" : "#ffb347";
      if (r <= 0.62 && dx < -0.25 && dy < -0.25) c = "#fff0c9";
      const C = (j >= 3 && j <= 9 && i === 5) || ((j === 3 || j === 9) && i >= 6 && i <= 8) || ((j === 4 || j === 8) && i === 9);
      if (C) c = "#c2500e";
      m.push([i, j, c]);
    }
    return m;
  })();

  function text(s, x, y, size, weight = 700, align = "left", alpha = 1) {
    g.globalAlpha = alpha;
    g.font = `${weight} ${size}px ${FONT}`;
    g.textAlign = align; g.textBaseline = "alphabetic";
    g.fillText(s, x, y);
    g.globalAlpha = 1;
  }

  function draw(t) {
    g.save();
    g.clearRect(0, 0, 640, 400);
    g.beginPath(); g.roundRect(6, 6, 628, 388, 46); g.clip();
    const bg = g.createRadialGradient(320, 200, 10, 320, 200, 380);
    bg.addColorStop(0, "#4a1a06"); bg.addColorStop(1, "#120400");
    g.fillStyle = bg; g.fillRect(0, 0, 640, 400);
    g.fillStyle = "#ffb36b"; g.shadowColor = "#ff5a10"; g.shadowBlur = 14;

    if (mode === "load") {
      text("> LOAD TRENDS", 104, 140, 42);
      text("> READY", 104, 200, 42);
      if (Math.floor(t * 2) % 2 === 0) g.fillRect(106, 228, 24, 8);
      text("DSK TREND_01  BILI+YT OK", 106, 318, 20, 500, "left", 0.7);
    } else if (mode === "logo") {
      text("CUTSCENE", 320, 205, 82, 700, "center");
      text("GAME VIDEO INSPIRATION  v1.0", 320, 252, 22, 500, "center", 0.75);
      for (let k = 0; k < 4; k++) {
        g.save(); g.translate(320 - 51 + k * 34, 300); g.transform(1, 0, -0.5, 1, 0, 0);
        g.fillRect(-11, -13, 22, 26); g.restore();
      }
    } else if (mode === "coin") {
      g.shadowBlur = 0;
      for (let i = 0; i < 22; i++) { // 픽셀 불꽃
        const d = (i - 10.5) / 10.5;
        const hgt = Math.max(0, Math.round((1 - d * d) * (9 + 3 * Math.sin(9 * t + 1.7 * i) + 2 * Math.sin(13.3 * t + 0.6 * i))));
        for (let k = 0; k < hgt; k++) {
          const band = k / Math.max(1, hgt);
          g.fillStyle = band < 0.34 ? "#ffd27a" : band < 0.67 ? "#ff8a3d" : "#d8380c";
          g.fillRect(320 - 11 * 13 + i * 13, 318 - (k + 1) * 13, 12, 12);
        }
      }
      const bob = Math.round(Math.sin(t * 4) * 2);
      COIN.forEach(([i, j, c]) => { g.fillStyle = c; g.fillRect(320 - 84 + i * 12, 96 + bob + j * 12, 11, 11); });
      g.fillStyle = "#ffb36b"; g.shadowColor = "#ff5a10"; g.shadowBlur = 14;
      text("INSERT CREDIT  01", 320, 352, 26, 700, "center");
    } else { // edit: 자동 편집 타임라인
      text("> AUTO CUT", 104, 112, 38);
      g.shadowBlur = 0;
      const clips = [[0, 70, 140, 110, 90], [40, 120, 60, 150], [10, 200, 90, 80]];
      const cols = ["#ff8a3d", "#d8380c", "#ffd27a"];
      clips.forEach((row, r) => {
        let x = 104;
        row.forEach((w, k) => { g.globalAlpha = 0.85; g.fillStyle = cols[(r + k) % 3]; if (k || r) g.fillRect(x, 150 + r * 44, Math.max(0, w - 6), 30); x += w; });
      });
      g.globalAlpha = 1;
      const ph = 104 + ((t * 90) % 432);
      g.fillStyle = "#fff0c9"; g.fillRect(ph, 140, 3, 140);
      g.fillStyle = "#ffb36b"; g.shadowBlur = 14;
      text("RENDER 100%  EXPORT OK", 106, 330, 20, 500, "left", 0.7);
    }

    g.shadowBlur = 0;
    g.fillStyle = "rgba(0,0,0,.35)"; // 주사선
    const off = (t * 30) % 4;
    for (let y = -4 + off; y < 400; y += 4) g.fillRect(0, y, 640, 1.6);
    const vg = g.createRadialGradient(320, 200, 120, 320, 200, 400);
    vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,.6)");
    g.fillStyle = vg; g.fillRect(0, 0, 640, 400);
    if (glitch > 0.02) {
      for (let k = 0; k < 10; k++) {
        g.globalAlpha = glitch * (0.3 + Math.random() * 0.5);
        g.fillStyle = Math.random() < 0.5 ? "#ff8a3d" : "#ffd27a";
        g.fillRect(Math.random() * 200 - 100, Math.random() * 400, 640, 2 + Math.random() * 10);
      }
      g.globalAlpha = 1;
      glitch *= 0.9;
    }
    g.restore();
    tex.needsUpdate = true;
  }

  return {
    tex,
    get glitch() { return glitch; },
    setMode(m) { if (m !== mode) { mode = m; glitch = 1; } },
    update(t) { if (t - last >= 1 / 24 || glitch > 0.02) { last = t; draw(t); } },
  };
}

// 플로피 라벨 (윗면, 셔터가 슬롯 쪽으로 가도록 180° 회전)
function floppyLabel() {
  const cv = document.createElement("canvas");
  cv.width = 256; cv.height = 264;
  const g = cv.getContext("2d");
  g.translate(256, 264); g.rotate(Math.PI);
  g.fillStyle = "#1c1a19"; g.fillRect(0, 0, 256, 264);
  g.fillStyle = "#8f8a84"; g.fillRect(70, 0, 116, 70); // 금속 셔터
  g.fillStyle = "#5d5853"; g.fillRect(150, 10, 22, 46);
  g.fillStyle = "#ff8a3d"; g.fillRect(24, 96, 208, 150);
  g.fillStyle = "#f2ede6"; g.fillRect(24, 96, 208, 34);
  g.fillStyle = "#101010"; g.font = `700 22px ${FONT}`; g.textBaseline = "middle"; g.fillText("CUTSCENE", 36, 114);
  g.font = `700 26px ${FONT}`; g.fillText("TRENDS_01", 36, 170);
  g.font = `500 18px ${FONT}`; g.fillText("BILI + YT", 36, 214);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createScene({ canvas, getP, isMobile, reduced = false }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;

  const key = new THREE.DirectionalLight(0xffe1c4, 2.4); key.position.set(-1.6, 2.4, 2.2);
  const rim = new THREE.DirectionalLight(0xff8a3d, 2.2); rim.position.set(2.2, 1.2, -1.8);
  const fill = new THREE.DirectionalLight(0xff9d5c, 0.6); fill.position.set(1.5, -0.4, 2);
  scene.add(key, rim, fill, new THREE.AmbientLight(0x6b3a20, 0.6));

  const camera = new THREE.PerspectiveCamera(26, 1, 0.01, 50);
  const pc = new THREE.Group(); pc.rotation.order = "YXZ"; scene.add(pc);
  const raw = new THREE.Group(); raw.position.set(0.004, -0.2985, -0.045); pc.add(raw);

  // 살아 있는 화면 (유리 돔을 따라 휜 평면)
  const screen = makeScreen();
  const sg = new THREE.PlaneGeometry(SCR.w, SCR.h, 24, 16);
  const sp = sg.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const u = sp.getX(i), v = sp.getY(i);
    sp.setXYZ(i, u, v + SCR.v0, glassZ(u, v + SCR.v0) + 0.0022); // 유리 바로 앞 2 mm
  }
  sg.computeVertexNormals();
  const screenMesh = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ map: screen.tex, transparent: true, toneMapped: false }));
  screenMesh.position.set(SCR.cx, SCR.cy, 0);
  screenMesh.rotation.x = SCR.tilt;
  raw.add(screenMesh);
  const glow = new THREE.PointLight(0xff6a1a, 0.45, 1.4, 1.6);
  glow.position.set(SCR.cx, SCR.cy - 0.05, 0.35);
  raw.add(glow);

  // 플로피
  const dark = new THREE.MeshStandardMaterial({ color: 0x1c1a19, roughness: 0.55 });
  const floppy = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.0045, 0.116),
    [dark, dark, new THREE.MeshStandardMaterial({ map: floppyLabel(), roughness: 0.55 }), dark, dark, dark]);
  raw.add(floppy);

  // 코인과 슬롯
  const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.008, 48),
    new THREE.MeshStandardMaterial({ color: 0xffb347, metalness: 1, roughness: 0.28, emissive: 0x3a1200 }));
  const coinHolder = new THREE.Group(); coinHolder.add(coin); coin.rotation.x = Math.PI / 2;
  coinHolder.visible = false;
  raw.add(coinHolder);
  let top = 0.597;

  let model = null;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  loader.load(MODEL_URL, (gltf) => {
    model = gltf.scene;
    raw.add(model);
    model.updateMatrixWorld(true);
    const rc = new THREE.Raycaster(new THREE.Vector3(-0.02, 2, -0.12), new THREE.Vector3(0, -1, 0));
    const hit = rc.intersectObject(model, true)[0];
    if (hit) top = hit.point.y;
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.004, 0.03), new THREE.MeshStandardMaterial({ color: 0x8d877f, roughness: 0.5 }));
    bezel.position.set(-0.02, top + 0.001, -0.12);
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.005, 0.011), new THREE.MeshBasicMaterial({ color: 0x050505 }));
    slot.position.set(-0.02, top + 0.0012, -0.12);
    raw.add(bezel, slot);
    onReady && onReady();
  }, undefined, (err) => console.warn("[scene3d] 모델을 불러오지 못했다", err));
  let onReady = null;

  // ---------- 크기·카메라 ----------
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    const aspect = w / h, mob = isMobile();
    camera.aspect = aspect;
    const dist = mob ? (aspect >= 1 ? 2.75 : 3.0) : (aspect < 0.75 ? 3.45 : 3.05);
    camera.position.set(0, 0.34 * dist, dist);
    camera.lookAt(0, mob ? -0.02 : -0.03, 0);
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  // ---------- 상태 추적 ----------
  const cur = { ...stateAt(0), f: 0, c: 0 };
  let visible = true, lastT = performance.now();
  new IntersectionObserver((es) => { visible = es[0].isIntersecting; }).observe(canvas.parentElement);

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(64, now - lastT); lastT = now;
    if (!visible) return;
    const t = now / 1000, P = getP();
    const tgt = stateAt(P);
    const k = 1 - Math.pow(1 - 0.085, dt / 16.7), k2 = Math.min(1, k * 1.3);
    for (const p of ["ry", "rx", "y", "s"]) cur[p] += (tgt[p] - cur[p]) * k;
    cur.f += (floppyTarget(P) - cur.f) * k2;
    cur.c += (coinTarget(P) - cur.c) * k2;

    const idle = reduced ? 0 : 1;
    pc.rotation.set(cur.rx, cur.ry, 0.012 * Math.sin(0.9 * t) * idle);
    pc.position.y = cur.y + 0.012 * Math.sin(1.4 * t) * idle;
    pc.scale.setScalar(cur.s);

    // 플로피: 떠 있다가 앞 오른쪽 슬롯으로
    const h = 1 - clamp(2 * cur.f), ins = clamp(2 * (cur.f - 0.5));
    floppy.visible = cur.f < 0.985;
    floppy.position.set(0.205, 0.054 + 0.13 * h + 0.008 * Math.sin(2 * t) * h * idle, 0.43 + 0.058 + 0.16 * h - 0.136 * ins);
    floppy.rotation.set(0.55 * h, -0.35 * h, 0.12 * h);

    // 코인: 위 슬롯으로 떨어진다
    const c = cur.c;
    coinHolder.visible = c > 0.003 && c < 0.97;
    coinHolder.position.set(-0.02, top + 0.03 + 0.30 * (1 - c * c) - 0.06 * c, -0.12);
    coinHolder.rotation.y = 6 * (1 - c);

    screen.setMode(modeAt(P));
    screen.update(t);
    glow.intensity = 0.45 + 0.1 * Math.sin(7 * t) + screen.glitch * 0.8;
    renderer.render(scene, camera);
  }
  requestAnimationFrame(frame);

  return { resize, set onReady(fn) { onReady = fn; if (model) fn(); } };
}
