"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { EditSegment, PlanChoice } from "@/lib/db";
import { T } from "@/components/T";

// 12/15: 자동 제작 결과를 여는 편집 화면. 프리미어의 배치(왼쪽 클립 목록, 가운데
// 프로그램 모니터, 오른쪽 속성, 아래 타임라인)를 따랐다.
//
// 미리보기는 렌더된 영상이 아니라 "원본 녹화"를 타임라인대로 건너뛰며 재생하고 자막을
// 겹쳐 보여주는 방식이다. 그래서 고치는 즉시 보이고, 실제 파일은 "내보내기"를 눌렀을
// 때만 워커(youtube/auto/worker.py)가 같은 값으로 다시 렌더한다.

type Seg = EditSegment & { id: string };

const MIN_LEN = 0.3; // 원본 기준 최소 구간 길이(초)
const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];

const outLen = (s: EditSegment) => (s.out - s.in) / s.speed; // 결과 영상에서의 길이
const round2 = (n: number) => Math.round(n * 100) / 100;
const fmt = (t: number) => {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${String(m).padStart(2, "0")}:${s.toFixed(2).padStart(5, "0")}`;
};
let nextId = 0;
const withId = (s: EditSegment): Seg => ({ ...s, id: `s${nextId++}` });

export default function Editor(props: {
  requestId: string;
  email: string;
  game: string;
  title: string;
  initialTimeline: EditSegment[];
  initialChoice: PlanChoice;
  sourceUrl: string;
  finalUrl: string | null;
  exporting: boolean;
  backHref: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [tl, setTl] = useState<Seg[]>(() => props.initialTimeline.map(withId));
  const [sel, setSel] = useState(0);
  const [cur, setCur] = useState(0); // 지금 재생 중인 구간
  const [playing, setPlaying] = useState(false);
  const [t, setT] = useState(0); // 결과 영상 기준 현재 시각
  const [srcDur, setSrcDur] = useState(0);
  const [pps, setPps] = useState(48); // 타임라인 확대: 1초당 픽셀
  const [choice, setChoice] = useState(props.initialChoice);
  // 타임라인에서 클립 양 끝을 끌어 원본 범위 안에서 늘리거나 줄이는 중인지(프리미어의 트림).
  const drag = useRef<{ i: number; edge: "in" | "out"; x: number; seg: EditSegment } | null>(null);
  const [trimming, setTrimming] = useState<{ i: number; edge: "in" | "out" } | null>(null);
  const [dirty, setDirty] = useState(false);
  const [exportState, setExportState] = useState<"idle" | "sending" | "queued" | "error">(
    props.exporting ? "queued" : "idle",
  );
  const [exportMsg, setExportMsg] = useState<"" | "bad_length" | "failed">("");

  const starts = useMemo(() => {
    const out: number[] = [];
    let acc = 0;
    for (const s of tl) {
      out.push(acc);
      acc += outLen(s);
    }
    return out;
  }, [tl]);
  const total = tl.reduce((sum, s) => sum + outLen(s), 0);

  // 재생 루프가 최신 값을 읽도록 ref 에 담아 둔다.
  const tlRef = useRef(tl);
  const curRef = useRef(cur);
  const startsRef = useRef(starts);
  useLayoutEffect(() => {
    tlRef.current = tl;
    curRef.current = cur;
    startsRef.current = starts;
  }, [tl, cur, starts]);

  const applySeg = useCallback((s: EditSegment) => {
    const v = videoRef.current;
    if (!v) return;
    v.playbackRate = s.speed;
    // 브라우저 video 는 원래 크기(0dB)보다 키울 수 없어, 미리보기는 0dB 까지만 반영한다.
    v.volume = s.gain_db <= -60 ? 0 : Math.min(1, Math.pow(10, s.gain_db / 20));
  }, []);

  const seek = useCallback(
    (time: number) => {
      const v = videoRef.current;
      const list = tlRef.current;
      if (!v || list.length === 0) return;
      const st = startsRef.current;
      const clamped = Math.max(0, Math.min(time, st[st.length - 1] + outLen(list[list.length - 1]) - 0.01));
      let i = list.length - 1;
      while (i > 0 && st[i] > clamped) i--;
      const s = list[i];
      setCur(i);
      curRef.current = i;
      applySeg(s);
      v.currentTime = s.in + (clamped - st[i]) * s.speed;
      setT(clamped);
    },
    [applySeg],
  );

  // 재생 중에는 프레임마다 현재 구간의 끝을 넘었는지 보고 다음 구간으로 건너뛴다.
  useEffect(() => {
    if (!playing) return;
    const v = videoRef.current;
    if (!v) return;
    let raf = 0;
    const tick = () => {
      const list = tlRef.current;
      const i = curRef.current;
      const s = list[i];
      if (!s) return;
      if (v.currentTime >= s.out - 0.02 || v.currentTime < s.in - 0.25) {
        const n = i + 1;
        if (v.currentTime >= s.out - 0.02 && n >= list.length) {
          v.pause();
          setPlaying(false);
          seek(0);
          return;
        }
        const target = v.currentTime >= s.out - 0.02 ? n : i;
        setCur(target);
        curRef.current = target;
        applySeg(list[target]);
        v.currentTime = list[target].in;
      } else {
        setT(startsRef.current[i] + (v.currentTime - s.in) / s.speed);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, seek, applySeg]);

  // 영상 정보가 화면이 준비되기 전에 이미 읽혔으면 onLoadedMetadata 를 놓치므로 한 번 더 본다.
  useEffect(() => {
    const v = videoRef.current;
    if (v && v.readyState >= 1 && v.duration) setSrcDur(v.duration);
  }, []);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      applySeg(tlRef.current[curRef.current]);
      v.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    } else {
      v.pause();
      setPlaying(false);
    }
  }, [applySeg]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.code === "Space" && tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT") {
        e.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [togglePlay]);

  // ── 편집 동작 ──
  const change = (next: Seg[], keepTime = true) => {
    setTl(next);
    setDirty(true);
    tlRef.current = next;
    if (keepTime) {
      // starts 가 바뀌므로 다음 렌더에서 현재 구간의 시작으로 맞춘다.
      const i = Math.min(curRef.current, next.length - 1);
      setCur(i);
      curRef.current = i;
    }
  };

  const patch = (i: number, p: Partial<EditSegment>) => {
    const s = { ...tl[i], ...p };
    const max = srcDur || 36000;
    s.in = round2(Math.max(0, Math.min(s.in, max - MIN_LEN)));
    s.out = round2(Math.max(s.in + MIN_LEN, Math.min(s.out, max)));
    s.speed = Math.max(0.25, Math.min(4, s.speed));
    s.gain_db = Math.max(-60, Math.min(12, s.gain_db));
    s.crop_x = Math.max(0, Math.min(1, s.crop_x));
    s.bright = Math.max(0.5, Math.min(1.5, s.bright));
    s.contrast = Math.max(0.5, Math.min(1.5, s.contrast));
    s.sat = Math.max(0, Math.min(2, s.sat));
    const next = tl.slice();
    next[i] = s;
    change(next);
    if (i === curRef.current) applySeg(s);
  };

  const selected = tl[sel];
  const srcNow = () => videoRef.current?.currentTime ?? 0;

  // ── 트림: 클립의 앞·뒤 끝을 끌어 원본에 있던 앞뒤 장면을 되살리거나 잘라 낸다 ──
  const patchRef = useRef(patch);
  useLayoutEffect(() => {
    patchRef.current = patch;
  });
  const ppsRef = useRef(pps);
  useLayoutEffect(() => {
    ppsRef.current = pps;
  }, [pps]);
  const startTrim = (e: React.PointerEvent, i: number, edge: "in" | "out") => {
    e.stopPropagation();
    e.preventDefault();
    videoRef.current?.pause();
    setPlaying(false);
    setSel(i);
    drag.current = { i, edge, x: e.clientX, seg: { ...tl[i] } };
    setTrimming({ i, edge });
    const onMove = (ev: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      const deltaSrc = ((ev.clientX - d.x) / ppsRef.current) * d.seg.speed; // 끈 거리 → 원본 시간
      const v = videoRef.current;
      if (d.edge === "in") {
        const a = round2(Math.min(d.seg.out - MIN_LEN, Math.max(0, d.seg.in + deltaSrc)));
        patchRef.current(d.i, { in: a });
        if (v) v.currentTime = a; // 끄는 동안 그 지점의 화면을 보여 준다
      } else {
        const b = round2(Math.max(d.seg.in + MIN_LEN, d.seg.out + deltaSrc));
        patchRef.current(d.i, { out: b });
        if (v) v.currentTime = Math.max(0, Math.min(b, v.duration || b) - 0.03);
      }
      setCur(d.i);
      curRef.current = d.i;
    };
    const onUp = () => {
      drag.current = null;
      setTrimming(null);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };
  const nudge = (edge: "in" | "out", d: number) => patch(sel, edge === "in" ? { in: selected.in + d } : { out: selected.out + d });
  const colorAll = () => {
    const { bright, contrast, sat } = tl[sel];
    change(tl.map((s) => ({ ...s, bright, contrast, sat })));
  };
  const barFormat = choice.format !== "crop";

  const split = () => {
    const s = tl[sel];
    const at = round2(srcNow());
    if (sel !== cur || at < s.in + MIN_LEN || at > s.out - MIN_LEN) return;
    const next = tl.slice();
    next.splice(sel, 1, { ...s, out: at }, withId({ ...s, in: at }));
    change(next);
  };
  const remove = () => {
    if (tl.length <= 1) return;
    const next = tl.filter((_, i) => i !== sel);
    change(next);
    setSel(Math.min(sel, next.length - 1));
  };
  const duplicate = () => {
    const next = tl.slice();
    next.splice(sel + 1, 0, withId({ ...tl[sel] }));
    change(next);
  };
  const move = (dir: -1 | 1) => {
    const j = sel + dir;
    if (j < 0 || j >= tl.length) return;
    const next = tl.slice();
    [next[sel], next[j]] = [next[j], next[sel]];
    change(next);
    setSel(j);
  };

  const exportEdit = async () => {
    setExportState("sending");
    setExportMsg("");
    try {
      const res = await fetch("/api/edits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: props.requestId,
          email: props.email,
          title: props.title,
          timeline: tl.map((s) => ({
            in: s.in,
            out: s.out,
            crop_x: s.crop_x,
            caption: s.caption,
            speed: s.speed,
            gain_db: s.gain_db,
            bright: s.bright,
            contrast: s.contrast,
            sat: s.sat,
          })),
          choice,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { status?: string };
      if (res.ok) {
        setExportState("queued");
        setDirty(false);
      } else {
        setExportState(data.status === "busy" ? "queued" : "error");
        setExportMsg(
          data.status === "bad_length" ? "bad_length" : data.status === "busy" ? "" : "failed",
        );
      }
    } catch {
      setExportState("error");
      setExportMsg("failed");
    }
  };

  const curSeg = tl[cur] ?? tl[0];
  const width = Math.max(total * pps + 200, 600);
  const label = "block text-[.65rem] text-dim mb-1 normal-case";
  const input = "w-full rounded-md border border-line bg-background px-2 py-1 text-xs normal-case";
  const btn = "rounded-md border border-line px-2.5 py-1 text-xs normal-case hover:text-accent hover:border-accent disabled:opacity-40";

  return (
    <div className="flex flex-col h-screen min-h-[680px] pt-[68px] text-sm normal-case select-none">
      {/* 위 막대 */}
      <header className="flex items-center gap-3 border-b border-line px-4 py-2 bg-panel">
        <a href={props.backHref} className="text-xs text-dim hover:text-accent">
          ← MY SHORTS
        </a>
        <span className="text-xs text-dim">/</span>
        <span className="font-semibold truncate">{props.title || props.game}</span>
        <span className="text-xs text-dim">{dirty ? <T ko="수정됨(저장 전)" en="Edited (not exported)" /> : ""}</span>
        <div className="ml-auto flex items-center gap-2">
          <a href={`/youtube/plan?id=${props.requestId}&email=${encodeURIComponent(props.email)}`} className={btn}>
            <T ko="기획안" en="Plan" />
          </a>
          {props.finalUrl && (
            <a href={props.finalUrl} target="_blank" rel="noreferrer" className={btn}>
              <T ko="그대로 다운로드" en="Download as is" />
            </a>
          )}
          <button
            onClick={exportEdit}
            disabled={exportState === "sending" || exportState === "queued"}
            className="rounded-md bg-accent text-white px-3 py-1 text-xs font-bold disabled:opacity-50"
          >
            {exportState === "sending" ? <T ko="요청 중…" en="Sending…" /> : exportState === "queued" ? <T ko="내보내는 중…" en="Exporting…" /> : <T ko="내보내기" en="Export" />}
          </button>
        </div>
      </header>
      {(exportState === "queued" || exportMsg) && (
        <p className={`px-4 py-1.5 text-xs border-b border-line ${exportState === "error" ? "text-red-400" : "text-accent"}`}>
          {exportState === "queued" ? (
            <T
              ko="수정본을 다시 만드는 중입니다. 몇 분 뒤 MY SHORTS 에서 새 영상을 받을 수 있습니다. 끝나기 전에는 다시 내보낼 수 없습니다."
              en="Rendering your edit. The new video will be in MY SHORTS in a few minutes. You can't export again until it finishes."
            />
          ) : exportMsg === "bad_length" ? (
            <T ko="전체 길이는 3초에서 180초 사이여야 합니다." en="Total length must be between 3 and 180 seconds." />
          ) : (
            <T ko="내보내기 요청에 실패했습니다. 다시 시도해주세요." en="The export request failed. Please try again." />
          )}
        </p>
      )}

      {/* 가운데: 클립 목록 · 모니터 · 속성 */}
      <div className="flex flex-1 min-h-0">
        <aside className="w-56 shrink-0 border-r border-line overflow-y-auto p-3">
          <p className="text-[.65rem] tracking-[.1em] text-dim mb-2">
            <T ko={`클립 ${tl.length}개`} en={`${tl.length} clips`} />
          </p>
          {tl.map((s, i) => (
            <button
              key={s.id}
              onClick={() => {
                setSel(i);
                seek(starts[i]);
              }}
              className={`block w-full text-left border px-2 py-1.5 mb-1.5 ${i === sel ? "border-accent" : "border-line"}`}
            >
              <span className="block text-xs truncate">{i + 1}. {s.caption || <T ko="(자막 없음)" en="(no caption)" />}</span>
              <span className="block text-[.65rem] text-dim">
                {outLen(s).toFixed(1)}s · {s.speed}x · {s.gain_db <= -60 ? "MUTE" : `${s.gain_db > 0 ? "+" : ""}${s.gain_db}dB`}
              </span>
            </button>
          ))}
        </aside>

        <section className="flex-1 min-w-0 flex flex-col items-center justify-center bg-black/40 p-3">
          <div
            className="relative h-full max-h-[52vh] aspect-[9/16] overflow-hidden border border-line"
            style={{ background: choice.format === "bar_white" ? "#fff" : choice.format === "blur" ? "#26323a" : "#000" }}
          >
            <video
              ref={videoRef}
              src={props.sourceUrl}
              playsInline
              preload="auto"
              onLoadedMetadata={(e) => {
                setSrcDur(e.currentTarget.duration || 0);
                seek(0);
              }}
              onClick={togglePlay}
              className={`absolute inset-0 w-full h-full ${barFormat ? "object-contain" : "object-cover"}`}
              style={{
                objectPosition: `${(curSeg?.crop_x ?? 0.5) * 100}% 50%`,
                filter: `brightness(${curSeg?.bright ?? 1}) contrast(${curSeg?.contrast ?? 1}) saturate(${curSeg?.sat ?? 1})`,
              }}
            />
            {curSeg?.caption && (
              <p
                className="absolute left-[5%] right-[5%] text-center font-bold whitespace-pre-line pointer-events-none"
                style={{
                  bottom: barFormat && choice.format !== "blur" ? "13%" : "22%",
                  fontSize: "clamp(11px, 2.1vh, 20px)",
                  lineHeight: 1.25,
                  color: choice.caption_style === "yellow" ? "#ffe500" : choice.format === "bar_white" && choice.caption_style === "outline" ? "#101010" : "#fff",
                  textShadow:
                    choice.caption_style === "box" || (choice.format === "bar_white" && choice.caption_style === "outline")
                      ? "none"
                      : "0 0 3px #000, 0 0 3px #000, 1px 1px 2px #000, -1px -1px 2px #000",
                }}
              >
                <span style={choice.caption_style === "box" ? { background: "rgba(0,0,0,.68)", padding: "2px 8px", boxDecorationBreak: "clone", WebkitBoxDecorationBreak: "clone" } : undefined}>
                  {curSeg.caption}
                </span>
              </p>
            )}
          </div>
          <div className="flex items-center gap-3 mt-2 text-xs">
            <button onClick={togglePlay} className={btn}>
              {playing ? <T ko="일시정지" en="Pause" /> : <T ko="재생" en="Play" />}
            </button>
            <span className="text-accent tabular-nums">{fmt(t)}</span>
            <span className="text-dim tabular-nums">/ {fmt(total)}</span>
            <span className="text-dim">
              <T ko="스페이스: 재생·정지" en="Space: play / pause" />
            </span>
          </div>
        </section>

        <aside className="w-72 shrink-0 border-l border-line overflow-y-auto p-3 space-y-3">
          <p className="text-[.65rem] tracking-[.1em] text-dim">
            <T ko={`선택한 클립 ${sel + 1}`} en={`Selected clip ${sel + 1}`} />
          </p>
          {selected && (
            <>
              <div>
                <label className={label}>
                  <T ko="자막" en="Caption" />
                </label>
                <textarea
                  rows={2}
                  value={selected.caption}
                  onChange={(e) => patch(sel, { caption: e.target.value })}
                  className={input}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={label}>
                    <T ko="시작(원본, 초)" en="In (source, s)" />
                  </label>
                  <input
                    type="number"
                    step={0.1}
                    value={selected.in}
                    onChange={(e) => patch(sel, { in: Number(e.target.value) })}
                    className={input}
                  />
                </div>
                <div>
                  <label className={label}>
                    <T ko="끝(원본, 초)" en="Out (source, s)" />
                  </label>
                  <input
                    type="number"
                    step={0.1}
                    value={selected.out}
                    onChange={(e) => patch(sel, { out: Number(e.target.value) })}
                    className={input}
                  />
                </div>
              </div>
              <div className="flex gap-2">
                <button onClick={() => patch(sel, { in: round2(srcNow()) })} disabled={sel !== cur} className={btn}>
                  <T ko="지금 위치를 시작으로" en="Set in here" />
                </button>
                <button onClick={() => patch(sel, { out: round2(srcNow()) })} disabled={sel !== cur} className={btn}>
                  <T ko="지금 위치를 끝으로" en="Set out here" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="flex gap-1">
                  <button onClick={() => nudge("in", -0.5)} disabled={selected.in <= 0} className={btn} title="앞 장면 0.5초 더 넣기">
                    <T ko="◀ 앞 +0.5" en="◀ +0.5" />
                  </button>
                  <button onClick={() => nudge("in", 0.5)} className={btn} title="앞을 0.5초 잘라 내기">
                    <T ko="−0.5" en="−0.5" />
                  </button>
                </div>
                <div className="flex gap-1 justify-end">
                  <button onClick={() => nudge("out", -0.5)} className={btn} title="뒤를 0.5초 잘라 내기">
                    <T ko="−0.5" en="−0.5" />
                  </button>
                  <button onClick={() => nudge("out", 0.5)} disabled={!!srcDur && selected.out >= srcDur} className={btn} title="뒤 장면 0.5초 더 넣기">
                    <T ko="뒤 +0.5 ▶" en="+0.5 ▶" />
                  </button>
                </div>
              </div>
              <p className="text-[.65rem] text-dim">
                <T
                  ko={`원본에 남은 장면: 앞 ${selected.in.toFixed(1)}초, 뒤 ${Math.max(0, (srcDur || selected.out) - selected.out).toFixed(1)}초. 타임라인에서 클립 양 끝을 끌어도 됩니다.`}
                  en={`Unused source: ${selected.in.toFixed(1)}s before, ${Math.max(0, (srcDur || selected.out) - selected.out).toFixed(1)}s after. You can also drag the clip edges in the timeline.`}
                />
              </p>

              <div>
                <label className={label}>
                  <T ko={`속도 ${selected.speed}x (결과 길이 ${outLen(selected).toFixed(1)}초)`} en={`Speed ${selected.speed}x (output ${outLen(selected).toFixed(1)}s)`} />
                </label>
                <div className="flex flex-wrap gap-1">
                  {SPEEDS.map((sp) => (
                    <button
                      key={sp}
                      onClick={() => patch(sel, { speed: sp })}
                      className={`px-1.5 py-0.5 text-[.65rem] border ${selected.speed === sp ? "border-accent text-accent" : "border-line"}`}
                    >
                      {sp}x
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className={label}>
                  <T ko="소리 크기" en="Volume" /> {selected.gain_db <= -60 ? <T ko="음소거" en="Muted" /> : `${selected.gain_db > 0 ? "+" : ""}${selected.gain_db} dB`}
                </label>
                <input
                  type="range"
                  min={-30}
                  max={12}
                  step={1}
                  value={Math.max(-30, selected.gain_db)}
                  onChange={(e) => patch(sel, { gain_db: Number(e.target.value) })}
                  className="w-full"
                />
                <div className="flex items-center justify-between text-[.65rem] text-dim">
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={selected.gain_db <= -60}
                      onChange={(e) => patch(sel, { gain_db: e.target.checked ? -60 : 0 })}
                    />
                    <T ko="음소거" en="Mute" />
                  </label>
                  <span>
                    <T ko="0dB보다 키운 소리는 내보낸 파일에만 반영" en="Boost above 0 dB applies only to the export" />
                  </span>
                </div>
              </div>

              <div>
                <label className={label}>
                  <T ko="화면 위치(왼쪽 ↔ 오른쪽)" en="Frame position (left ↔ right)" />
                </label>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={selected.crop_x}
                  onChange={(e) => patch(sel, { crop_x: Number(e.target.value) })}
                  className="w-full"
                />
              </div>

              <div className="pt-2 border-t border-line space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[.65rem] tracking-[.1em] text-dim">
                    <T ko="색 보정" en="Colour" />
                  </span>
                  <span className="flex gap-1">
                    <button onClick={() => patch(sel, { bright: 1, contrast: 1, sat: 1 })} className={btn}>
                      <T ko="원래대로" en="Reset" />
                    </button>
                    <button onClick={colorAll} className={btn}>
                      <T ko="모든 클립에" en="All clips" />
                    </button>
                  </span>
                </div>
                {(
                  [
                    ["bright", "밝기(명도)", "Brightness", 0.5, 1.5],
                    ["contrast", "대비", "Contrast", 0.5, 1.5],
                    ["sat", "채도", "Saturation", 0, 2],
                  ] as const
                ).map(([key, ko, en, lo, hi]) => (
                  <div key={key}>
                    <label className={label}>
                      <T ko={ko} en={en} /> {Math.round(selected[key] * 100)}%
                    </label>
                    <input
                      type="range"
                      min={lo}
                      max={hi}
                      step={0.01}
                      value={selected[key]}
                      onChange={(e) => patch(sel, { [key]: Number(e.target.value) })}
                      onDoubleClick={() => patch(sel, { [key]: 1 })}
                      className="w-full"
                    />
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-line space-y-2">
                <span className="text-[.65rem] tracking-[.1em] text-dim">
                  <T ko="영상 전체" en="Whole video" />
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className={label}>
                      <T ko="화면 형식" en="Format" />
                    </label>
                    <select
                      value={choice.format}
                      onChange={(e) => {
                        setChoice({ ...choice, format: e.target.value as PlanChoice["format"] });
                        setDirty(true);
                      }}
                      className={input}
                    >
                      <option value="crop">꽉 채우기</option>
                      <option value="bar_black">검정 띠</option>
                      <option value="bar_white">하양 띠</option>
                      <option value="blur">흐린 배경</option>
                    </select>
                  </div>
                  <div>
                    <label className={label}>
                      <T ko="자막 스타일" en="Captions" />
                    </label>
                    <select
                      value={choice.caption_style}
                      onChange={(e) => {
                        setChoice({ ...choice, caption_style: e.target.value as PlanChoice["caption_style"] });
                        setDirty(true);
                      }}
                      className={input}
                    >
                      <option value="outline">흰 글자 + 외곽선</option>
                      <option value="yellow">노란 굵은 글자</option>
                      <option value="box">검은 박스</option>
                    </select>
                  </div>
                </div>
                {choice.bgm && (
                  <p className="text-[.65rem] text-dim">
                    <T ko={`고른 음악: ${choice.bgm}`} en={`Music pick: ${choice.bgm}`} />
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5 pt-2 border-t border-line">
                <button onClick={split} disabled={sel !== cur} className={btn}>
                  <T ko="지금 위치에서 자르기" en="Split here" />
                </button>
                <button onClick={duplicate} className={btn}>
                  <T ko="복제" en="Duplicate" />
                </button>
                <button onClick={() => move(-1)} disabled={sel === 0} className={btn}>
                  <T ko="← 앞으로" en="← Earlier" />
                </button>
                <button onClick={() => move(1)} disabled={sel === tl.length - 1} className={btn}>
                  <T ko="뒤로 →" en="Later →" />
                </button>
                <button onClick={remove} disabled={tl.length <= 1} className={`${btn} text-red-400`}>
                  <T ko="삭제" en="Delete" />
                </button>
              </div>
            </>
          )}
        </aside>
      </div>

      {/* 타임라인 */}
      <footer className="h-56 shrink-0 border-t border-line bg-panel flex flex-col">
        <div className="flex items-center gap-3 px-3 py-1 border-b border-line text-[.65rem] text-dim">
          <span className="text-accent tabular-nums">{fmt(t)}</span>
          <span>
            <T ko="확대" en="Zoom" />
          </span>
          <input type="range" min={16} max={160} value={pps} onChange={(e) => setPps(Number(e.target.value))} />
          <span>
            <T ko="원본 길이" en="Source length" /> {srcDur ? fmt(srcDur) : "…"}
          </span>
          <span className="ml-auto">
            <T ko="클립 양 끝의 손잡이를 끌면 원본 범위 안에서 늘리거나 줄일 수 있습니다" en="Drag a clip's edge handles to extend or shorten it within the source" />
          </span>
        </div>
        <div className="flex flex-1 min-h-0">
          <div className="w-14 shrink-0 border-r border-line text-[.65rem] text-dim">
            <div className="h-5" />
            <div className="h-9 flex items-center px-2">
              <T ko="자막" en="CC" />
            </div>
            <div className="h-14 flex items-center px-2">V1</div>
            <div className="h-9 flex items-center px-2">A1</div>
          </div>
          <div className="flex-1 overflow-x-auto overflow-y-hidden">
            <div
              className="relative h-full"
              style={{ width }}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                seek((e.clientX - rect.left) / pps);
              }}
            >
              {/* 눈금 */}
              <div className="h-5 relative border-b border-line">
                {Array.from({ length: Math.ceil(width / pps) + 1 }, (_, s) => (
                  <span
                    key={s}
                    className="absolute top-0 h-full border-l border-line text-[.6rem] text-dim pl-1"
                    style={{ left: s * pps, opacity: s % (pps < 30 ? 5 : 1) === 0 ? 1 : 0.35 }}
                  >
                    {s % (pps < 30 ? 5 : pps < 60 ? 2 : 1) === 0 ? fmt(s).slice(0, 5) : ""}
                  </span>
                ))}
              </div>
              {tl.map((s, i) => {
                const left = starts[i] * pps;
                const w = Math.max(outLen(s) * pps - 2, 6);
                const ring = i === sel ? "outline outline-2 outline-white" : "";
                const pick = (e: React.MouseEvent) => {
                  e.stopPropagation();
                  setSel(i);
                  const rect = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect();
                  seek((e.clientX - rect.left) / pps);
                };
                return (
                  <div key={s.id}>
                    <div
                      onClick={pick}
                      className={`absolute h-7 px-1 text-[.6rem] leading-7 truncate cursor-pointer ${ring}`}
                      style={{ left, width: w, top: 24, background: "#6f3a96" }}
                      title={s.caption}
                    >
                      {s.caption}
                    </div>
                    <div
                      onClick={pick}
                      className={`absolute h-12 text-[.6rem] cursor-pointer overflow-hidden ${ring}`}
                      style={{ left, width: w, top: 60, background: "#23627f" }}
                    >
                      {/* 원본 전체에서 이 클립이 쓰는 범위 */}
                      {srcDur > 0 && (
                        <span className="absolute left-0 right-0 bottom-0 h-[3px] bg-black/40">
                          <span
                            className="absolute top-0 bottom-0 bg-white/70"
                            style={{ left: `${(s.in / srcDur) * 100}%`, width: `${((s.out - s.in) / srcDur) * 100}%` }}
                          />
                        </span>
                      )}
                      <span className="block truncate px-2.5">
                        <T ko="클립" en="Clip" /> {i + 1}
                      </span>
                      <span className="block truncate opacity-80 px-2.5">
                        {s.in.toFixed(1)}–{s.out.toFixed(1)}s{s.speed !== 1 ? ` · ${s.speed}x` : ""}
                      </span>
                      <span
                        onPointerDown={(e) => startTrim(e, i, "in")}
                        onClick={(e) => e.stopPropagation()}
                        title="끌어서 앞을 늘리거나 줄이기"
                        className={`absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize ${trimming?.i === i && trimming.edge === "in" ? "bg-accent" : "bg-white/35 hover:bg-accent"}`}
                      />
                      <span
                        onPointerDown={(e) => startTrim(e, i, "out")}
                        onClick={(e) => e.stopPropagation()}
                        title="끌어서 뒤를 늘리거나 줄이기"
                        className={`absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize ${trimming?.i === i && trimming.edge === "out" ? "bg-accent" : "bg-white/35 hover:bg-accent"}`}
                      />
                    </div>
                    <div
                      onClick={pick}
                      className={`absolute h-7 px-1 text-[.6rem] leading-7 truncate cursor-pointer ${ring}`}
                      style={{
                        left,
                        width: w,
                        top: 116,
                        background: s.gain_db <= -60 ? "#3a3a3a" : "#2a7048",
                        opacity: s.gain_db <= -60 ? 0.6 : 1,
                      }}
                    >
                      {s.gain_db <= -60 ? "MUTE" : `${s.gain_db > 0 ? "+" : ""}${s.gain_db}dB`}
                    </div>
                  </div>
                );
              })}
              {/* 재생 위치 */}
              <div className="absolute top-0 bottom-0 w-px bg-accent pointer-events-none" style={{ left: t * pps }}>
                <div className="w-2 h-2 -ml-1 bg-accent" />
              </div>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
