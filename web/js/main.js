// CUTSCENE 메인 페이지 — 로더 · 고정 메뉴 · 히어로 · CRT 다이브 · 되돌아가기 · 소개 문장 · WHAT WE DO(3D)
import { createScene } from "./scene3d.js";
const { gsap, ScrollTrigger, ScrambleTextPlugin, Lenis } = window;
gsap.registerPlugin(ScrollTrigger, ScrambleTextPlugin);

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
const CFG = window.CUTSCENE_CONFIG || {};
const I18N = window.CUTSCENE_I18N || {};
const root = document.documentElement;
const easeIOQ = (x) => (x < 0.5 ? 8 * x ** 4 : 1 - (-2 * x + 2) ** 4 / 2);

history.scrollRestoration = "manual";
window.scrollTo(0, 0);
const setVh = () => root.style.setProperty("--vh", innerHeight * 0.01 + "px");
setVh();

// ---------- 언어 ----------
let lang = root.dataset.lang || "zh";
const t = (k) => (I18N[lang] || {})[k] ?? (I18N.zh || {})[k] ?? "";
function applyLang() {
  $$("[data-i18n]").forEach((el) => { el.innerHTML = t(el.dataset.i18n); delete el.dataset.split; el._chars = null; });
  $$("[data-set-lang]").forEach((b) => b.classList.toggle("on", b.dataset.setLang === lang));
}

// ---------- 관리 페이지에서 고친 글 ----------
// 고친 글은 글자 그대로만 넣는다 (HTML 로 해석하지 않고, 줄바꿈만 <br>). i18n.js 에 있는 키만 바꾼다.
const BASE = { zh: { ...(I18N.zh || {}) }, ko: { ...(I18N.ko || {}) } };
const escText = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]).replace(/\n/g, "<br>");
function useTexts(map) {
  ["zh", "ko"].forEach((l) => { I18N[l] = I18N[l] || {}; Object.assign(I18N[l], BASE[l]); });
  Object.entries(map || {}).forEach(([k, v]) => {
    if (!(k in BASE.zh) || typeof v?.zh !== "string" || typeof v?.ko !== "string" || !v.zh || !v.ko) return;
    I18N.zh[k] = escText(v.zh);
    I18N.ko[k] = escText(v.ko);
  });
}
// 발표된 글: 머리에서 받기 시작한 것을 최대 1.2초 기다린다
useTexts(await Promise.race([window.CUTSCENE_TEXTS || null, new Promise((r) => setTimeout(r, 1200, null))]));
applyLang();
// 관리 페이지의 미리 보기: 관리 페이지가 보낸 초안을 그대로 보인다 (그 페이지 안의 틀에서만)
if (new URLSearchParams(location.search).has("preview") && window.parent !== window) {
  const from = window.CUTSCENE_TEXTS_ORIGIN;
  addEventListener("message", (e) => {
    if (e.origin !== from || e.data?.type !== "cutscene-texts") return;
    useTexts(e.data.texts);
    applyLang();
  });
  window.parent.postMessage({ type: "cutscene-preview-ready" }, from);
}

// ---------- 글자 분해 + 0/1 해독 ----------
const HAN = "\\u2E80-\\u9FFF\\uF900-\\uFAFF\\u3000-\\u303F\\uFF00-\\uFFEF";
const TOKEN = new RegExp(`\\s+|[${HAN}]|[^\\s${HAN}]+`, "g");
function split(el) {
  if (el.dataset.split && el._chars) return el._chars;
  const chars = [];
  const walk = (node) => {
    [...node.childNodes].forEach((n) => {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        (n.textContent.match(TOKEN) || []).forEach((tok) => {
          if (/^\s+$/.test(tok)) { frag.appendChild(document.createTextNode(" ")); return; }
          const w = document.createElement("span");
          w.className = "w";
          for (const ch of tok) {
            const c = document.createElement("span");
            c.className = "c"; c.textContent = ch; c.dataset.o = ch;
            w.appendChild(c); chars.push(c);
          }
          frag.appendChild(w);
        });
        n.replaceWith(frag);
      } else if (n.nodeType === 1 && n.classList.contains("c")) {
        chars.push(n); // 안쪽 요소가 이미 분해됨 → 다시 쪼개지 않는다
      } else if (n.nodeType === 1 && !/^(svg|br|img|video|i)$/i.test(n.tagName)) walk(n);
    });
  };
  walk(el);
  el.dataset.split = "1";
  el._chars = chars;
  return chars;
}
const SCR = (rd = 0.2) => ({ text: "{original}", speed: 0, chars: "01", tweenLength: false, revealDelay: rd });
function decode(el, S = 0.03, o = {}) {
  const chars = split(el);
  if (!chars.length) return;
  gsap.killTweensOf(chars);
  chars.forEach((c) => (c.textContent = c.dataset.o));
  if (RM) { gsap.set(chars, { opacity: 1 }); return; }
  gsap.set(chars, { opacity: 0 });
  gsap.to(chars, { duration: o.duration ?? 0.3, delay: o.delay || 0, stagger: S, scrambleText: SCR(o.revealDelay ?? 0.2) });
  gsap.to(chars, { opacity: 1, duration: 0, delay: o.delay || 0, stagger: S });
}
function showNow(el) {
  const chars = split(el);
  gsap.killTweensOf(chars);
  chars.forEach((c) => (c.textContent = c.dataset.o));
  gsap.set(chars, { opacity: 1 });
}
function scrambleChar(c) {
  c.textContent = c.dataset.o;
  if (!RM) gsap.to(c, { duration: 0.3, scrambleText: SCR(0.2), overwrite: "auto" });
}
const stag = (el) => parseFloat(el.dataset.stagger) || 0.03;

// ---------- 부드러운 스크롤 ----------
const lenis = new Lenis({ duration: 1 });
gsap.ticker.add((time) => lenis.raf(time * 1000));
gsap.ticker.lagSmoothing(0);
lenis.on("scroll", ScrollTrigger.update);
lenis.stop();

// ---------- 요소 ----------
const hero = $("#hero"), loop = $("#heroLoop"), loopV = $("#loopVideo");
const diveW = $("#dive"), diveV = $("#diveVideo"), retV = $("#returnVideo"), shade = $("#diveShade");
const lines = $$(".hero-title__line"), copy = $("#heroCopy"), skip = $("#heroSkip"), rule = $("#heroRule");
const plats = $("#heroPlatforms"), click = $("#heroClick"), boot = $("#boot"), about = $("#aboutText");
const chrome = () => [copy, skip, plats, rule];

if (innerWidth < 991 && loopV.poster) loopV.poster = loopV.poster.replace("&w=1920&q=85", "&w=1080&q=80");

// ---------- CRT 위 부팅 문구 ----------
function placeBoot() {
  const vw = innerWidth, vh = innerHeight, s = Math.max(vw / 1920, vh / 1080);
  const ox = (vw - 1920 * s) / 2, oy = (vh - 1080 * s) / 2;
  boot.style.left = ox + (790 + 30) * s + "px";
  boot.style.top = oy + (368 + 40) * s + "px";
  boot.style.fontSize = Math.max(7, 19 * s) + "px";
}
placeBoot();
const BOOT_LINES = ["> scanning trends...", "> dissecting hits...", "> ready."];
let bootGen = 0;
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const renderBoot = (txt) => { boot.innerHTML = esc(txt).replace(/^&gt;/gm, '<span class="p">&gt;</span>') + '<span class="cur">_</span>'; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function startBoot() {
  const gen = ++bootGen;
  if (RM) { renderBoot(BOOT_LINES.join("\n")); return; }
  let txt = "";
  renderBoot(txt);
  for (let i = 0; i < BOOT_LINES.length; i++) {
    for (const ch of BOOT_LINES[i]) {
      if (gen !== bootGen) return;
      txt += ch; renderBoot(txt);
      await wait(34);
    }
    await wait(260);
    if (gen !== bootGen) return;
    if (i < BOOT_LINES.length - 1) { txt += "\n"; renderBoot(txt); }
  }
}

// ---------- 커서 말풍선 ----------
const bubble = $("#bubble"), bubbleText = $("#bubbleText");
let mx = innerWidth / 2, my = innerHeight / 2, bx = mx, by = my, bubbleOn = null, bubbleSpeed = 0.15, bubbleLock = false;
addEventListener("mousemove", (e) => {
  mx = e.clientX; my = e.clientY;
  if (bubbleLock) return;
  const el = e.target.closest ? e.target.closest("[data-cursor-bubble-text]") : null;
  setBubble(el && (state === "idle" || !hero.contains(el)) ? el.dataset.cursorBubbleText : null);
});
gsap.ticker.add(() => {
  const dt = 1 - Math.pow(1 - bubbleSpeed, gsap.ticker.deltaRatio());
  bx += (mx - bx) * dt; by += (my - by) * dt;
  bubble.style.transform = `translate3d(${bx + 18}px, ${by + 18}px, 0)`;
});
function setBubble(text, out = false) {
  if (text === bubbleOn) return;
  bubbleOn = text;
  bubble.classList.toggle("on", !!text);
  bubble.classList.toggle("out", !text && out);
  if (text) {
    bubbleText.textContent = "";
    gsap.to(bubbleText, { duration: 0.8, delay: 0.4, scrambleText: { text, speed: 0.8, chars: "01" }, overwrite: true });
  }
}

// ---------- 준비 중 안내 ----------
const toast = document.createElement("div");
toast.className = "toast";
document.body.appendChild(toast);
function showToast(msg) {
  toast.textContent = msg;
  gsap.killTweensOf(toast);
  gsap.timeline().to(toast, { opacity: 1, duration: 0.25 }).to(toast, { opacity: 0, duration: 0.4, delay: 1.4 });
}
$$("[data-platform]").forEach((a) => {
  const url = CFG[a.dataset.platform + "Url"];
  if (url) { a.href = url; return; }
  a.addEventListener("click", (e) => { e.preventDefault(); closeMenu(); showToast(`${a.dataset.platform.toUpperCase()} — ${t("soon")}`); });
});

// ---------- 메뉴 ----------
const menu = $("#menu"), tab = $("#menuTab");
let menuGen = 0;
function openMenu() {
  if (menu.classList.contains("open")) return;
  menu.classList.add("open");
  tab.setAttribute("aria-expanded", "true");
  const gen = ++menuGen;
  const chars = $$(".menu__row > span", menu).flatMap((s) => split(s));
  gsap.killTweensOf(chars);
  gsap.set(chars, { opacity: 0 });
  setTimeout(() => chars.forEach((c, i) => setTimeout(() => {
    if (gen !== menuGen) return;
    gsap.set(c, { opacity: 1 }); scrambleChar(c);
  }, 20 * i)), RM ? 0 : 400);
}
function closeMenu() {
  if (!menu.classList.contains("open")) return;
  menuGen++;
  menu.classList.remove("open");
  tab.setAttribute("aria-expanded", "false");
}
menu.addEventListener("mouseenter", () => matchMedia("(hover: hover)").matches && openMenu());
menu.addEventListener("mouseleave", closeMenu);
tab.addEventListener("click", () => (menu.classList.contains("open") ? closeMenu() : openMenu()));
addEventListener("keydown", (e) => { if (e.key === "Escape") closeMenu(); });

// 마우스를 올리면 다시 해독
$$("[data-hover-scramble]").forEach((el) => el.addEventListener("mouseenter", () => {
  if (state === "loading") return;
  split(el).forEach((c, i) => setTimeout(() => scrambleChar(c), 20 * i));
}));

// ---------- 언어 전환 ----------
$$("[data-set-lang]").forEach((b) => b.addEventListener("click", () => {
  if (b.dataset.setLang === lang) return;
  lang = b.dataset.setLang;
  localStorage.setItem("cutscene-lang", lang);
  root.dataset.lang = lang;
  root.lang = lang === "ko" ? "ko" : "zh-CN";
  applyLang();
  $$("[data-i18n]").forEach((el) => decode(el, stag(el) || 0.0125));
}));

// ---------- 히어로 상태 ----------
// loading → idle(히어로) → diving → done(아래 페이지) → returning → idle ...
let state = "loading", doneAt = 0, timers = [], autoTimer = null;
const later = (s, fn) => { const d = gsap.delayedCall(s, fn); timers.push(d); return d; };
const clearTimers = () => { timers.forEach((d) => d.kill()); timers = []; };
const vdur = (v) => (isFinite(v.duration) && v.duration > 0 ? v.duration : 6.16);
const heroOff = () => { gsap.set(hero, { autoAlpha: 0 }); hero.style.pointerEvents = "none"; };
const loadReturn = () => { if (!retV.getAttribute("src")) { retV.src = retV.dataset.src; retV.preload = "auto"; retV.load(); } };

function afterDive() {
  state = "done";
  doneAt = performance.now();
  lenis.start();
  loadReturn();
}

function enter() {
  if (state !== "idle") return;
  state = "diving";
  clearTimers(); autoTimer?.kill();
  click.style.display = "none";
  setBubble(null, true);
  gsap.set(split(about), { opacity: 0 });
  if (RM) {
    gsap.to(hero, { autoAlpha: 0, duration: 0.6, onComplete: heroOff });
    later(0.6, () => { showNow(about); afterDive(); });
    return;
  }
  diveV.style.visibility = "visible";
  retV.style.visibility = "hidden";
  gsap.set(shade, { opacity: 1 });
  diveV.currentTime = 0;
  diveV.play().catch(() => {});
  gsap.to(diveW, { opacity: 1, duration: 0.45, ease: "sine.inOut",
    onComplete: () => later(0.6, () => { gsap.set(loop, { autoAlpha: 0 }); loopV.pause(); }) });
  gsap.to(shade, { opacity: 0, duration: 1.8, delay: 0.35, ease: "sine.inOut" });
  gsap.to(boot, { opacity: 0, duration: 0.35 });
  gsap.to(lines[0], { xPercent: -100, duration: 1.5, ease: "power4.in" });
  gsap.to(lines[1], { xPercent: 100, duration: 1.5, ease: "power4.in" });
  gsap.to(chrome(), { autoAlpha: 0, duration: 1.5, ease: "power4.in" });
  later(vdur(diveV) - 1.0, () => {
    decode(about, 0.015, { duration: 0.15, revealDelay: 0.15 });
    gsap.to(hero, { opacity: 0, duration: 2, ease: "none", delay: 0.5, onComplete: heroOff });
    later(1.5, afterDive);
  });
}

// 다이브 중 스크롤하면 빨리 감기 (영상 3.2초 이후)
function fastForward() {
  if (state !== "diving" || diveV.currentTime < 3.2) return;
  clearTimers();
  showNow(about);
  gsap.killTweensOf(hero);
  gsap.to(hero, { autoAlpha: 0, duration: 0.8, ease: "power2.inOut", onComplete: heroOff });
  afterDive();
}

function skipIntro(e) {
  e?.preventDefault();
  if (state !== "idle") return;
  clearTimers(); autoTimer?.kill();
  click.style.display = "none";
  setBubble(null, true);
  bootGen++;
  gsap.to([loop, ...lines, ...chrome(), boot], { autoAlpha: 0, duration: 1, ease: "power4.inOut" });
  showNow(about);
  gsap.fromTo(about, { opacity: 0 }, { opacity: 1, duration: 1, ease: "power4.inOut" });
  later(1, () => { heroOff(); loopV.pause(); });
  afterDive();
}

// 맨 위에서 위로 → 화면 밖으로 빠져나오며 히어로로 돌아간다
const canGoBack = () => state === "done" && performance.now() - doneAt > 700 && lenis.scroll <= 1;
function goBack() {
  if (!canGoBack()) return;
  state = "returning";
  clearTimers();
  lenis.stop();
  lenis.scrollTo(0, { immediate: true, force: true });
  closeMenu();
  gsap.killTweensOf([hero, diveW, shade, loop, boot, about, ...lines, ...chrome()]);
  hero.style.pointerEvents = "";
  gsap.set(hero, { visibility: "visible" });
  gsap.fromTo(hero, { opacity: 0 }, { opacity: 1, duration: RM ? 0.6 : 0.5, ease: "sine.inOut" });
  gsap.set(loop, { autoAlpha: 1 });
  loopV.pause(); loopV.currentTime = 0;
  gsap.set(lines, { autoAlpha: 1 });
  gsap.set(lines[0], { xPercent: -100 });
  gsap.set(lines[1], { xPercent: 100 });
  gsap.set([...chrome(), boot], { autoAlpha: 0 });
  bootGen++; boot.innerHTML = "";
  if (RM) { gsap.set(lines, { xPercent: 0 }); land(); return; }
  loadReturn();
  gsap.set(diveW, { opacity: 1 });
  diveV.style.visibility = "hidden";
  retV.style.visibility = "visible";
  gsap.set(shade, { opacity: 0 });
  const go = () => {
    retV.currentTime = 1.0;
    retV.playbackRate = 1.4;
    retV.play().catch(() => {});
    const rd = (vdur(retV) - 1.0) / 1.4;
    later(Math.max(0, rd - 1.7), () => gsap.to(shade, { opacity: 1, duration: 1.6, ease: "sine.inOut" }));
    later(Math.max(0, rd - 0.55), land);
    later(Math.max(0, rd - 0.45), () => gsap.to(diveW, { opacity: 0, duration: 0.45, ease: "sine.inOut" }));
  };
  if (retV.readyState >= 1) go(); else retV.addEventListener("loadedmetadata", go, { once: true });
}
function land() {
  loopV.play().catch(() => {});
  gsap.to(lines, { xPercent: 0, duration: 1.5, ease: "power4.out" });
  gsap.to(chrome(), { autoAlpha: 1, duration: 0.8 });
  decode(copy, stag(copy));
  gsap.to(boot, { autoAlpha: 1, duration: 0.4 });
  startBoot();
  click.style.display = "";
  state = "idle";
}

click.addEventListener("click", enter);
skip.addEventListener("click", skipIntro);
addEventListener("wheel", (e) => {
  if (state === "idle" && e.deltaY > 4) enter();
  else if (state === "diving" && e.deltaY > 0) fastForward();
  else if (e.deltaY < -4 && canGoBack()) goBack();
}, { passive: true });
let touchY = null;
addEventListener("touchstart", (e) => { touchY = e.touches[0].clientY; }, { passive: true });
addEventListener("touchmove", (e) => {
  if (touchY == null) return;
  const dy = touchY - e.touches[0].clientY;
  if (dy > 30) {
    if (state === "idle") { enter(); touchY = null; }
    else if (state === "diving") { fastForward(); touchY = null; }
  } else if (dy < -30 && canGoBack()) { goBack(); touchY = null; }
}, { passive: true });
addEventListener("keydown", (e) => {
  if (["ArrowUp", "PageUp", "Home"].includes(e.key) && canGoBack()) goBack();
  else if (["ArrowDown", "PageDown"].includes(e.key) && state === "idle") enter();
});

// ---------- 앵커 (로고·메뉴·EXPLORE) ----------
function anchorTo(name) {
  closeMenu();
  if (state === "loading" || state === "returning") return;
  if (name === "top") {
    if (state === "done") lenis.scrollTo(0, { duration: 1, easing: easeIOQ, force: true, onComplete: () => setTimeout(goBack, 50) });
    return;
  }
  if (state === "idle") skipIntro();
  else if (state === "diving") { if (diveV.currentTime < 3.2) diveV.currentTime = 3.3; fastForward(); }
  const el = document.getElementById(name);
  if (el) lenis.scrollTo(el, { offset: name === "offer" ? innerHeight : 0, duration: 1, easing: easeIOQ, force: true });
}
$$("[data-anchor]").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); anchorTo(a.dataset.anchor); }));

// ---------- 2. WHAT WE DO: 고정 무대 + 3D + 패널 ----------
const how = $("#offer"), hold = $(".how__hold"), aboutBox = $("#about");
const sceneBox = $("#scene"), track = $("#track"), trackInner = $("#trackInner");
const panels = $$(".panel", how);
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const smoothstep = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const getP = () => -how.getBoundingClientRect().top / innerHeight;
const isMobile = () => innerWidth < 991;
const decodedPanel = new Set();
function decodePanel(i) {
  if (decodedPanel.has(i) || !panels[i]) return;
  decodedPanel.add(i);
  $$("[data-decode]", panels[i]).forEach((el) => decode(el, stag(el)));
}

createScene({ canvas: $("#sceneCanvas"), getP, isMobile, reduced: RM });

const mm = gsap.matchMedia();
const entry = (from) => gsap.timeline({
  scrollTrigger: { trigger: how, start: "0% 0%", end: "0% -100%", scrub: 0, onUpdate: (st) => st.progress > 0.45 && decodePanel(0) },
});
mm.add("(min-width: 991px)", () => {
  const tl = entry();
  tl.fromTo(panels[0], { xPercent: 110 }, { xPercent: 0, ease: "power1.out", duration: 1 }, 0)
    .fromTo(aboutBox, { autoAlpha: 1, filter: "blur(0em)", scale: 1 }, { autoAlpha: 0, filter: "blur(0.5em)", scale: 0.8, ease: "none", duration: 0.75 }, 0)
    .fromTo(sceneBox, { xPercent: -100 }, { xPercent: 0, ease: "power1.out", duration: 1 }, 0);
  // 2~4번 패널: 아래에서 올라올 때 해독
  panels.slice(1).forEach((pn, k) => ScrollTrigger.create({ trigger: pn, start: "0% 90%", once: true, onEnter: () => decodePanel(k + 1) }));
});
mm.add("(max-width: 990px)", () => {
  panels.forEach((pn) => trackInner.appendChild(pn));
  ScrollTrigger.refresh();
  const tl = entry();
  tl.fromTo(track, { yPercent: 100 }, { yPercent: 0, ease: "power1.out", duration: 1 }, 0)
    .fromTo(aboutBox, { autoAlpha: 1, filter: "blur(0em)", scale: 1 }, { autoAlpha: 0, filter: "blur(0.5em)", scale: 0.8, ease: "none", duration: 0.75 }, 0)
    .fromTo(sceneBox, { xPercent: -100 }, { xPercent: 0, ease: "power1.out", duration: 1 }, 0);
  // 화면 하나 스크롤할 때마다 패널 하나씩 옆으로 (각 패널에서 잠깐 멈춘다)
  let cur = 0;
  const tick = (time, dtMs) => {
    const P = getP();
    let target = 0;
    if (P >= 1) { const seg = Math.floor(P - 1), f = P - 1 - seg; target = seg + smoothstep((f - 0.18) / 0.64); }
    target = Math.max(0, Math.min(3, target));
    cur += (target - cur) * (1 - Math.pow(0.88, dtMs / 16.7));
    trackInner.style.transform = `translate3d(${-cur * 100}%, 0, 0)`;
    if (P > 0.45) decodePanel(Math.round(cur));
  };
  gsap.ticker.add(tick);
  return () => {
    gsap.ticker.remove(tick);
    trackInner.style.transform = "";
    how.append(panels[0], hold, ...panels.slice(1));
    ScrollTrigger.refresh();
  };
});

// SCROLL DOWN: 다음 패널이 맨 위에 오는 지점으로 (4번은 다음 섹션으로)
$$("[data-down]").forEach((b) => b.addEventListener("click", () => {
  const n = +b.dataset.down;
  if (n >= 4) lenis.scrollTo("#platforms", { duration: 1, easing: easeIOQ, force: true });
  else lenis.scrollTo(how, { offset: (n + 1) * innerHeight, duration: 1, easing: easeIOQ, force: true });
}));

// 스크롤로 해독할 글자는 처음엔 숨겨 둔다
$$("[data-decode]").forEach((el) => el !== about && gsap.set(split(el), { opacity: 0 }));

// ---------- 3. 플랫폼 선택: 제목 · 게임 이름 띠 · 카드 회전 목마 ----------
const onView = (el, fn, start = "0% 90%") => ScrollTrigger.create({ trigger: el, start, once: true, onEnter: fn });
$$(".choose__title, .faq__title, .foot__word").forEach((el) => onView(el, () => decode(el, stag(el))));

// 게임 이름 띠: 내용을 한 번 복제해 끝없이 흐르고, 스크롤 방향이 바뀌면 흐르는 방향도 바뀐다
const mq = $("#marquee"), mqStrip = $(".marquee__strip", mq);
mqStrip.appendChild($(".marquee__block", mq).cloneNode(true)).setAttribute("aria-hidden", "true");
const mqBlocks = $$(".marquee__block", mq);
let mqTween = null, mqIn = false, mqDir = 1;
function buildMarquee() {
  if (mqTween) mqTween.kill();
  gsap.set(mqBlocks, { xPercent: 0 });
  let d = (22 * mqBlocks[0].offsetWidth) / innerWidth;
  if (innerWidth <= 540) d *= 0.25; else if (innerWidth <= 1024) d *= 0.5;
  mqTween = gsap.to(mqBlocks, { xPercent: -100, repeat: -1, duration: d, ease: "none", paused: true }).totalProgress(0.5).timeScale(mqDir);
  if (mqIn && !RM) mqTween.play();
}
buildMarquee();
ScrollTrigger.create({ trigger: mq, start: "top bottom", end: "bottom top",
  onToggle: (st) => { mqIn = st.isActive; if (RM) return; mqIn ? mqTween.play() : mqTween.pause(); } });
lenis.on("scroll", (l) => { if (l.direction && l.direction !== mqDir) { mqDir = l.direction; mqTween.timeScale(mqDir); } });
gsap.fromTo(mqStrip, { x: () => innerWidth * 0.1 }, { x: () => -innerWidth * 0.1, ease: "none",
  scrollTrigger: { trigger: mq, start: "top bottom", end: "bottom top", scrub: 0, invalidateOnRefresh: true } });

// 실시간 순위: /api/marquee(Vercel 함수, CDN 1시간 캐시)가 B站·Roblox 인기 순위에서 우리가 다룰 수 있는 게임만 골라 준다.
// 받지 못하면(로컬 미리보기, 오류) HTML 에 적힌 기본 목록을 그대로 쓴다.
fetch("api/marquee")
  .then((r) => (r.ok ? r.json() : null))
  .then((d) => {
    const items = (d && Array.isArray(d.items) ? d.items : []).filter((i) => i && typeof i.name === "string");
    if (items.length < 6) return;
    mqBlocks.forEach((block) => {
      block.replaceChildren(...items.flatMap((i) => {
        const item = document.createElement("span"), slash = document.createElement("span");
        item.className = "marquee__item";
        item.textContent = ((i.platform === "roblox" ? "ROBLOX · " : "") + i.name).toUpperCase();
        slash.className = "marquee__slash";
        slash.textContent = "/";
        return [item, slash];
      }));
    });
    buildMarquee();
  })
  .catch(() => {});

// 카드 회전 목마 (Flickity 대신 직접): 가운데에서 멀수록 scale 1→0.5, rotateY 0→±45°
const car = $("#carousel"), cells = $$(".cell", car), cards = $$(".card", car);
const CARD_NAME = ["BILIBILI", "YOUTUBE"];
const lastCell = cells.length - 1;
// 두 카드가 나란히 마주 보는 중립 상태(0.5)로 시작. 990px 이하에서는 CSS 가 세로로 쌓는다
const stacked = () => innerWidth < 991;
let carPos = 0.5, carTarget = carPos, carSel = null;
let carDrag = null, carSuppress = false, carDirty = true;
const carStep = () => cells[0].offsetWidth + innerWidth * 0.028;
function renderCarousel() {
  const step = carStep(), W = innerWidth;
  cells.forEach((c, i) => {
    const x = (i - carPos) * step, k = Math.max(-1, Math.min(1, x / W));
    c.style.transform = `translate3d(${x.toFixed(2)}px,0,0)`;
    c.firstElementChild.style.transform = `scale(${1 - 0.5 * Math.abs(k)}) perspective(${W}px) rotateY(${(45 * k).toFixed(3)}deg)`;
  });
}
function selectCard(i) {
  carSel = Math.max(0, Math.min(lastCell, i));
  carTarget = carSel;
  cells.forEach((c, k) => {
    c.classList.toggle("is-on", k === carSel);
    cards[k].dataset.cursorBubbleText = k === carSel ? `ENTER ${CARD_NAME[k]}` : "SELECT";
  });
  bubbleOn = undefined; // 말풍선 글자 갱신
}
cells.forEach((c) => c.classList.add("is-on"));
gsap.ticker.add(() => {
  if (!carDrag || !carDrag.active) {
    const d = carTarget - carPos;
    if (Math.abs(d) > 0.0005) { carPos += d * (1 - Math.pow(1 - 0.11, gsap.ticker.deltaRatio())); carDirty = true; }
    else if (d) { carPos = carTarget; carDirty = true; }
  }
  if (carDirty) { carDirty = false; renderCarousel(); }
});
car.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || stacked()) return;
  carSuppress = false;
  carDrag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, p0: carPos, last: e.clientX, t: performance.now(), v: 0, active: false };
});
addEventListener("pointermove", (e) => {
  const d = carDrag;
  if (!d || e.pointerId !== d.id) return;
  const dx = e.clientX - d.x0;
  if (!d.active) {
    if (Math.abs(dx) < 10) return; // dragThreshold 10
    if (Math.abs(e.clientY - d.y0) > Math.abs(dx)) { carDrag = null; return; } // 세로면 페이지 스크롤
    d.active = true;
    car.classList.add("is-drag");
    bubbleSpeed = 0.75; bubbleLock = true; setBubble("DRAG");
  }
  const now = performance.now();
  d.v = (e.clientX - d.last) / Math.max(1, now - d.t); d.last = e.clientX; d.t = now;
  let p = d.p0 - dx / carStep();
  if (p < 0) p *= 0.35; else if (p > lastCell) p = lastCell + (p - lastCell) * 0.35; // 끝에서는 고무줄처럼
  carPos = carTarget = p; carDirty = true;
});
function endCarDrag(e) {
  const d = carDrag;
  if (!d || (e && e.pointerId !== d.id)) return;
  carDrag = null;
  if (!d.active) return;
  carSuppress = true; // 드래그 뒤 따라오는 클릭은 무시
  car.classList.remove("is-drag");
  bubbleSpeed = 0.15; bubbleLock = false; setBubble(null);
  selectCard(Math.round(carPos - (d.v * 180) / carStep())); // 빠르게 튕기면 그쪽으로
}
addEventListener("pointerup", endCarDrag);
addEventListener("pointercancel", endCarDrag);
car.addEventListener("click", (e) => { if (carSuppress) { carSuppress = false; e.preventDefault(); e.stopPropagation(); } }, true);
cards.forEach((card, i) => {
  const go = () => (carSel === i || stacked() ? $(".card__enter", card).click() : selectCard(i));
  card.addEventListener("click", (e) => { if (!e.target.closest(".card__enter")) go(); });
  card.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); }
    else if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); selectCard((carSel ?? (e.key === "ArrowRight" ? 0 : 1)) + (e.key === "ArrowRight" ? 1 : -1)); cards[carSel].focus({ preventScroll: true }); }
  });
});
addEventListener("resize", () => { carDirty = true; buildMarquee(); });
// 카드 글자는 회전 목마가 보일 때 해독
const cardTexts = $$(".card__top span, .card__name span, .card__copy, .card__enter span, .cell__meta span", car);
cardTexts.forEach((el) => gsap.set(split(el), { opacity: 0 }));
onView(car, () => cardTexts.forEach((el) => decode(el, el.classList.contains("card__copy") ? 0.008 : 0.03)), "0% 85%");

// ---------- 4. 자주 묻는 질문 ----------
$$(".faq__q").forEach((q) => q.addEventListener("click", () => {
  const open = q.getAttribute("aria-expanded") !== "true", a = q.nextElementSibling;
  q.setAttribute("aria-expanded", String(open));
  gsap.to(a, { height: open ? "auto" : 0, duration: RM ? 0 : 0.5, ease: "power3.inOut", onComplete: () => ScrollTrigger.refresh() });
  if (open) decode($("p", a), 0.004);
}));

// ---------- 로더 → 페이지 시작 ----------
function pageEnter() {
  lenis.scrollTo(0, { immediate: true, force: true });
  state = "idle";
  gsap.delayedCall(RM ? 0 : 0.5, () => {
    $$("[data-transition-scramble]").forEach((el) => decode(el, stag(el)));
    gsap.delayedCall(RM ? 0 : 0.7, startBoot);
  });
  // 4.3초 동안 아무것도 안 하면 자동으로 화면 안으로 (플랫폼 버튼 위에 마우스가 있으면 기다린다)
  autoTimer = gsap.delayedCall(4.3, function auto() {
    if (state !== "idle") return;
    if (plats.matches(":hover") || menu.classList.contains("open")) { autoTimer = gsap.delayedCall(1, auto); return; }
    enter();
  });
}

function runLoader() {
  const loader = $("#loader"), vis = $(".loader__visual"), num = $("#loaderNum"), word = $("#loaderWord"), bar = $("#loaderBar");
  for (let i = 0; i < 25; i++) bar.appendChild(document.createElement("i"));
  const segs = $$("i", bar);
  if (RM) {
    gsap.set(vis, { opacity: 1 });
    gsap.delayedCall(0.2, () => { gsap.set(loader, { autoAlpha: 0 }); loader.remove(); pageEnter(); });
    return;
  }
  const n = { v: 0 };
  gsap.timeline()
    .to(vis, { opacity: 1, duration: 0.5 }, 0)
    .to(n, { v: 100, duration: 2.2, onUpdate: () => (num.textContent = Math.round(n.v) + "%") }, 0.3)
    .set(segs, { opacity: 1, stagger: 0.075 }, 0.6)
    .to(word, { duration: 0.8, scrambleText: { text: "Booting trend scanner ...", speed: 0.8 } }, 1.6)
    .to(vis, { scale: 0.5, duration: 1.4, ease: "power4.in" }, 2.6)
    .to(loader, { autoAlpha: 0, duration: 0.8, ease: "power2.inOut", onComplete: () => loader.remove() }, 3.0)
    .call(pageEnter, null, 3.0);
}

addEventListener("resize", () => { setVh(); placeBoot(); });
document.fonts.ready.then(runLoader);
