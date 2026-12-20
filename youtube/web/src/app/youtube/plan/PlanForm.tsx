"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { T } from "@/components/T";
import type { PlanCaptionStyle, PlanChoice, PlanFormat, PlanOptions } from "@/lib/db";
import type { TtsRanking } from "@/lib/tts-voices";
import { licenseLabel, type MusicTrack } from "@/lib/music-search";
import type { SfxLibrary } from "@/lib/sfx";
import { CHART_PICKS, MUSIC_CHARTS, MUSIC_CHART_UPDATED, trackLabel } from "@/lib/music-chart";

// 12/17: 기획안을 고치고 확정하는 화면. 제목, 컷별 자막(쓰지 않을 컷 빼기), 화면 형식, 자막 스타일,
// 배경 음악 분위기를 고른 뒤 "이대로 영상 만들기"를 누르면 그대로 영상을 만든다.

type Cut = { role: string; why: string; caption: string; seconds: number };

const FORMAT_INFO: { id: PlanFormat; ko: string; en: string; noteKo: string; noteEn: string }[] = [
  { id: "crop", ko: "꽉 채우기", en: "Fill", noteKo: "세로 화면에 꽉 차게 자릅니다. 좌우가 잘립니다.", noteEn: "Crops to fill the vertical frame. The sides are cut." },
  { id: "bar_black", ko: "검정 띠", en: "Black bars", noteKo: "원본을 다 보여 주고 위아래를 검정으로 채웁니다.", noteEn: "Shows the whole frame with black bars above and below." },
  { id: "bar_white", ko: "하양 띠", en: "White bars", noteKo: "원본을 다 보여 주고 위아래를 하양으로 채웁니다.", noteEn: "Shows the whole frame with white bars above and below." },
  { id: "blur", ko: "흐린 배경", en: "Blurred back", noteKo: "원본을 다 보여 주고 뒤를 흐린 화면으로 채웁니다.", noteEn: "Shows the whole frame over a blurred copy of itself." },
];
const STYLE_INFO: { id: PlanCaptionStyle; ko: string; en: string }[] = [
  { id: "outline", ko: "흰 글자 + 외곽선", en: "White, outlined" },
  { id: "yellow", ko: "노란 굵은 글자", en: "Bold yellow" },
  { id: "box", ko: "검은 박스 자막", en: "Black box" },
];

export function PlanForm({
  id,
  email,
  title: title0,
  cuts,
  options,
  choice: choice0,
  lastError,
  tts,
  ttsEnabled,
  sfxLib,
}: {
  id: string;
  email: string;
  title: string;
  cuts: Cut[];
  options: PlanOptions | null;
  choice: PlanChoice;
  lastError: string | null;
  tts: TtsRanking; // 12/20: 내레이션 목소리 인기 순위
  ttsEnabled: boolean; // 워커에 일레븐랩스 키가 등록돼 있는지
  sfxLib: SfxLibrary; // 12/20: 컷마다 고를 수 있는 효과음
}) {
  const router = useRouter();
  const [title, setTitle] = useState(title0);
  const [captions, setCaptions] = useState(cuts.map((c) => c.caption));
  const [keep, setKeep] = useState(cuts.map(() => true));
  const [choice, setChoice] = useState(choice0);
  const [sfx, setSfx] = useState(cuts.map(() => ""));
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [error, setError] = useState("");
  // 12/17: 고객이 직접 올리는 배경 음악. 쓸 권리가 있다고 확인해야 영상에 넣는다.
  const [music, setMusic] = useState<File | null>(null);
  const [musicOk, setMusicOk] = useState(false);
  const MUSIC_MAX_MB = 20;
  // 12/21: 영상에 넣을 수 있는 공개 음악 검색(Openverse). 상업 이용과 고쳐 쓰기가 되는 곡만 나온다.
  const [mq, setMq] = useState("");
  const [tracks, setTracks] = useState<MusicTrack[]>([]);
  const [mstate, setMstate] = useState<"idle" | "busy" | "empty" | "error">("idle");
  async function findMusic(q: string) {
    const word = q.trim();
    if (!word) return;
    setMq(word);
    setMstate("busy");
    try {
      const res = await fetch(`/api/music?q=${encodeURIComponent(word)}`);
      const j = (await res.json()) as { tracks?: MusicTrack[]; why?: string };
      setTracks(j.tracks ?? []);
      setMstate(j.why ? "error" : (j.tracks ?? []).length ? "idle" : "empty");
    } catch {
      setMstate("error");
    }
  }
  const pickTrack = (t: MusicTrack) =>
    setChoice({ ...choice, track: { id: t.id, title: t.title, creator: t.creator, license: t.license, version: t.version, license_url: t.licenseUrl, page: t.page } });
  const noTrack = () => {
    const rest = { ...choice };
    delete rest.track;
    setChoice(rest);
  };
  // 12/20: 목소리 미리 듣기. 한 번에 하나만 튼다.
  const player = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState("");
  useEffect(() => () => player.current?.pause(), []);
  function preview(voiceId: string, url: string) {
    player.current?.pause();
    if (playing === voiceId) {
      setPlaying("");
      return;
    }
    const a = new Audio(url);
    player.current = a;
    a.onended = () => setPlaying((p) => (p === voiceId ? "" : p));
    a.onerror = () => setPlaying((p) => (p === voiceId ? "" : p));
    setPlaying(voiceId);
    void a.play().catch(() => setPlaying(""));
  }
  const noVoice = () => {
    const rest = { ...choice };
    delete rest.voice;
    setChoice(rest);
  };
  const spoken = captions.reduce((n, c, i) => n + (keep[i] ? c.replace(/\s+/g, "").length : 0), 0);

  const total = cuts.reduce((s, c, i) => s + (keep[i] ? c.seconds : 0), 0);
  const kept = keep.filter(Boolean).length;

  async function submit() {
    setState("busy");
    setError("");
    try {
      let sendChoice = choice;
      if (music) {
        if (!musicOk) {
          setState("error");
          setError("music_rights");
          return;
        }
        if (music.size > MUSIC_MAX_MB * 1024 * 1024) {
          setState("error");
          setError("music_too_big");
          return;
        }
        const urlRes = await fetch("/api/requests/upload-url", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ filename: music.name, folder: "audio" }),
        });
        if (!urlRes.ok) {
          setState("error");
          setError("music_upload");
          return;
        }
        const { path, signedUrl } = (await urlRes.json()) as { path: string; signedUrl: string };
        const put = await fetch(signedUrl, { method: "PUT", headers: { "Content-Type": music.type || "audio/mpeg" }, body: music });
        if (!put.ok) {
          setState("error");
          setError("music_upload");
          return;
        }
        sendChoice = { ...choice, music_path: path, music_ok: true };
      }
      const res = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, email, title, keep, captions, sfx, choice: sendChoice }),
      });
      const j = (await res.json().catch(() => ({}))) as { status?: string };
      if (res.ok) {
        setState("done");
        router.refresh();
      } else {
        setState("error");
        setError(j.status ?? String(res.status));
      }
    } catch {
      setState("error");
      setError("network");
    }
  }

  if (state === "done") {
    return (
      <p className="msg msg--ok" style={{ marginTop: 34 }}>
        <T ko="확정했습니다. 영상을 만드는 중입니다. 보통 2~4분 걸리고, MY SHORTS 에서 내려받을 수 있습니다." en="Confirmed. The video is rendering, usually 2 to 4 minutes. Download it from MY SHORTS." />
      </p>
    );
  }

  return (
    <div className="planform">
      {lastError && (
        <p className="msg msg--err">
          <T ko={`지난번 제작이 실패했습니다: ${lastError}. 고친 뒤 다시 확정해 주세요.`} en={`The last render failed: ${lastError}. Adjust and confirm again.`} />
        </p>
      )}

      <section className="admin-sec">
        <h2 className="ledger__title">
          <T ko="01 제목과 자막" en="01 Title and captions" />
        </h2>
        <div className="field" style={{ marginTop: 16, maxWidth: 720 }}>
          <label className="field__label" htmlFor="plan-title">
            <T ko="제목 (띠가 있는 형식에서는 위쪽 띠에 들어갑니다)" en="Title (shown in the top bar for bar formats)" />
          </label>
          <input id="plan-title" type="text" value={title} maxLength={60} lang="ko" onChange={(e) => setTitle(e.target.value)} />
        </div>
        <ol className="planform__cuts" lang="ko">
          {cuts.map((c, i) => (
            <li key={i} className={keep[i] ? "" : "off"}>
              <label className="planform__use">
                <input
                  type="checkbox"
                  checked={keep[i]}
                  onChange={(e) => setKeep(keep.map((k, j) => (j === i ? e.target.checked : k)))}
                  aria-label={`${i + 1}번 컷 쓰기`}
                />
                <span>{String(i + 1).padStart(2, "0")}</span>
              </label>
              <div>
                <p className="planform__meta">
                  {c.role && <span className={"tag" + (i === 0 ? " tag--hot" : "")}>{c.role}</span>}
                  {c.seconds > 0 && <span>{c.seconds.toFixed(1)}s</span>}
                </p>
                <input
                  type="text"
                  value={captions[i]}
                  maxLength={26}
                  disabled={!keep[i]}
                  aria-label={`${i + 1}번 컷 자막`}
                  onChange={(e) => setCaptions(captions.map((v, j) => (j === i ? e.target.value : v)))}
                />
                {c.why && <p className="planform__why">{c.why}</p>}
                {sfxLib.items.length > 0 && (
                  <p className="planform__sfx">
                    <label>
                      <T ko="효과음" en="Sound effect" />
                      <select
                        value={sfx[i]}
                        disabled={!keep[i]}
                        aria-label={`${i + 1}번 컷 효과음`}
                        onChange={(e) => setSfx(sfx.map((v, j) => (j === i ? e.target.value : v)))}
                      >
                        <option value="">없음 / None</option>
                        {sfxLib.items.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.ko} / {x.en}
                          </option>
                        ))}
                      </select>
                    </label>
                    {sfx[i] && (
                      <button
                        type="button"
                        className="linkbtn"
                        onClick={() => preview("sfx-" + i, sfxLib.items.find((x) => x.id === sfx[i])?.url ?? "")}
                      >
                        {playing === "sfx-" + i ? <T ko="■ 멈춤" en="■ Stop" /> : <T ko="▶ 들어 보기" en="▶ Listen" />}
                      </button>
                    )}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ol>
        <p className="note" style={{ marginTop: 12 }}>
          {sfxLib.items.length > 0 ? (
            <T ko="효과음은 고른 컷이 시작할 때 한 번 납니다. 일레븐랩스로 미리 만들어 둔 소리입니다." en="A sound effect plays once when its cut starts. The sounds were generated in advance with ElevenLabs." />
          ) : (
            <T ko={`효과음은 아직 준비되지 않았습니다 (${sfxLib.why}).`} en={`Sound effects are not ready yet (${sfxLib.why}).`} />
          )}
        </p>
        <p className="note" style={{ marginTop: 12 }}>
          <T
            ko={`쓰는 컷 ${kept}개${total ? ` · 약 ${total.toFixed(1)}초` : ""}. 자막은 한 줄 13자씩 두 줄까지 들어갑니다. 컷 길이와 순서는 영상이 나온 뒤 편집 화면에서 고칠 수 있습니다.`}
            en={`${kept} cuts in use${total ? ` · about ${total.toFixed(1)}s` : ""}. Captions fit two lines of 13 characters. Cut length and order can be changed in the editor after the video is made.`}
          />
        </p>
      </section>

      <section className="admin-sec">
        <h2 className="ledger__title">
          <T ko="02 화면 형식" en="02 Format" />
        </h2>
        <div className="planform__opts planform__opts--4">
          {FORMAT_INFO.map((f) => (
            <label key={f.id} className={"planform__opt" + (choice.format === f.id ? " on" : "")}>
              <input type="radio" name="format" checked={choice.format === f.id} onChange={() => setChoice({ ...choice, format: f.id })} />
              <i className={"fmt fmt--" + f.id} aria-hidden="true">
                <b />
              </i>
              <strong>
                <T ko={f.ko} en={f.en} />
                {options?.format.pick === f.id && (
                  <em>
                    <T ko="추천" en="Pick" />
                  </em>
                )}
              </strong>
              <span>
                <T ko={f.noteKo} en={f.noteEn} />
              </span>
              {options?.format.pick === f.id && options.format.why && (
                <span className="planform__reason" lang="ko">
                  {options.format.why}
                </span>
              )}
            </label>
          ))}
        </div>
      </section>

      <section className="admin-sec">
        <h2 className="ledger__title">
          <T ko="03 자막 스타일" en="03 Caption style" />
        </h2>
        <div className="planform__opts">
          {STYLE_INFO.map((s) => (
            <label key={s.id} className={"planform__opt" + (choice.caption_style === s.id ? " on" : "")}>
              <input type="radio" name="caption_style" checked={choice.caption_style === s.id} onChange={() => setChoice({ ...choice, caption_style: s.id })} />
              <i className={"cap cap--" + s.id} aria-hidden="true" lang="ko">
                <b>자막 예시</b>
              </i>
              <strong>
                <T ko={s.ko} en={s.en} />
                {options?.caption_style.pick === s.id && (
                  <em>
                    <T ko="추천" en="Pick" />
                  </em>
                )}
              </strong>
              {options?.caption_style.pick === s.id && options.caption_style.why && (
                <span className="planform__reason" lang="ko">
                  {options.caption_style.why}
                </span>
              )}
            </label>
          ))}
        </div>
      </section>

      <section className="admin-sec">
        <h2 className="ledger__title">
          <T ko="04 배경 음악" en="04 Music" />
        </h2>
        <p className="note" style={{ marginTop: 12 }}>
          <T
            ko="차트 곡은 저작권이 있어 영상 파일에는 넣지 않습니다. 고른 곡은 기획안에 적어 두니, 올릴 때 유튜브·인스타그램 앱의 '사운드 추가'에서 같은 곡을 고르세요. 영상에는 게임 원래 소리가 들어갑니다."
            en="Chart songs are copyrighted, so they are not mixed into the file. Your pick is saved in the plan; add the same song with the in-app sound picker on YouTube or Instagram when you upload. The video keeps the game's own sound."
          />
        </p>

        <h3 className="planform__sub">
          <T ko={`지금 쇼츠·릴스에서 많이 쓰는 곡 (${MUSIC_CHART_UPDATED} 기준)`} en={`Most used on Shorts and Reels (as of ${MUSIC_CHART_UPDATED})`} />
        </h3>
        <div className="planform__charts">
          {MUSIC_CHARTS.map((c) => (
            <div key={c.id}>
              <p className="planform__chartname">
                <T ko={c.ko} en={c.en} />
              </p>
              <ol className="planform__tracks" lang="ko">
                {c.tracks.map((t) => {
                  const label = trackLabel(t);
                  return (
                    <li key={label} className={choice.bgm === label ? "on" : ""}>
                      <label>
                        <input type="radio" name="bgm" checked={choice.bgm === label} onChange={() => setChoice({ ...choice, bgm: label })} />
                        <span className="planform__rank">{String(t.rank).padStart(2, "0")}</span>
                        <span className="planform__track">
                          <strong>
                            {t.title}
                            {CHART_PICKS.includes(label) && (
                              <em>
                                <T ko="추천" en="Pick" />
                              </em>
                            )}
                            {t.seasonal && (
                              <em className="soft">
                                <T ko="연말 시즌" en="Seasonal" />
                              </em>
                            )}
                          </strong>
                          <span>{t.artist}</span>
                        </span>
                      </label>
                      <a href={`https://www.youtube.com/results?search_query=${encodeURIComponent(`${t.title} ${t.artist}`)}`} target="_blank" rel="noreferrer" className="linkbtn">
                        <T ko="들어보기 ↗" en="Listen ↗" />
                      </a>
                    </li>
                  );
                })}
              </ol>
              <p className="planform__src">
                {c.basisKo} ·{" "}
                <a href={c.url} target="_blank" rel="noreferrer">
                  {c.source} ↗
                </a>
              </p>
            </div>
          ))}
        </div>
        <p className="note" style={{ marginTop: 12 }}>
          <T
            ko="'추천'은 차트 순위가 높은 곡입니다. 영상 분위기와 맞는지는 들어 보고 고르세요. 목록은 자동으로 바뀌지 않고, 위 날짜에 출처를 보고 옮겨 적은 것입니다."
            en="'Pick' marks the highest-ranked songs. Listen before choosing; fit with your footage is your call. The list is not live: it was copied from the sources on the date above."
          />
        </p>

        {options && options.bgm.length > 0 && (
          <>
            <h3 className="planform__sub">
              <T ko="이 영상에 어울리는 분위기 (화면을 보고 추천)" en="Moods that fit this footage" />
            </h3>
            <div className="planform__opts">
              {options.bgm.map((b, i) => (
                <label key={i} className={"planform__opt" + (choice.bgm === b.mood ? " on" : "")}>
                  <input type="radio" name="bgm" checked={choice.bgm === b.mood} onChange={() => setChoice({ ...choice, bgm: b.mood })} />
                  <strong lang="ko">
                    {b.mood}
                    {i === 0 && (
                      <em>
                        <T ko="추천" en="Pick" />
                      </em>
                    )}
                  </strong>
                  <span className="planform__reason" lang="ko">
                    {b.why}
                  </span>
                </label>
              ))}
            </div>
          </>
        )}
        <label className="check" style={{ marginTop: 16 }}>
          <input type="radio" name="bgm" checked={choice.bgm === ""} onChange={() => setChoice({ ...choice, bgm: "" })} />
          <T ko="음악 없이 게임 소리만" en="No music, game sound only" />
        </label>

        <div className="planform__music">
          <h3 className="planform__sub">
            <T ko="공개 음악에서 찾아 영상에 넣기" en="Find open-licensed music for the video" />
          </h3>
          <p className="note">
            <T
              ko="위 차트의 인기곡은 저작권 때문에 넣을 수 없습니다. 여기서는 영상에 써도 되는 공개 음악(CC0, CC BY)만 찾습니다. 고른 곡은 게임 소리 아래에 작게 깔리고, 출처는 올리기 준비 화면의 설명에 자동으로 붙습니다. 영어로 찾으면 더 많이 나옵니다."
              en="Chart hits above cannot be mixed in for copyright reasons. This searches only open-licensed music (CC0, CC BY) that is allowed in videos. The pick is mixed quietly under the game sound and its credit is added to the upload text."
            />
          </p>
          <div className="planform__find">
            <input
              type="search"
              value={mq}
              placeholder="upbeat, funny, 8bit, chill, epic"
              onChange={(e) => setMq(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void findMusic(mq);
                }
              }}
            />
            <button type="button" className="go go--line" disabled={mstate === "busy"} onClick={() => void findMusic(mq)}>
              {mstate === "busy" ? <T ko="찾는 중" en="Searching" /> : <T ko="찾기" en="Search" />}
            </button>
          </div>
          <div className="planform__chips">
            {["upbeat", "funny", "8bit", "chill", "epic", "suspense"].map((w) => (
              <button key={w} type="button" className="linkbtn" onClick={() => void findMusic(w)}>
                {w}
              </button>
            ))}
          </div>
          {choice.track && (
            <p className="planform__picked">
              <T ko="고른 곡" en="Picked" />: <strong>{choice.track.title}</strong>, {choice.track.creator} ({licenseLabel(choice.track.license, choice.track.version)}){" "}
              <button type="button" className="linkbtn" onClick={noTrack}>
                <T ko="빼기" en="Remove" />
              </button>
            </p>
          )}
          {mstate === "empty" && (
            <p className="note">
              <T ko="찾은 곡이 없습니다. 다른 낱말로 찾아 보세요." en="No tracks found. Try another word." />
            </p>
          )}
          {mstate === "error" && (
            <p className="note">
              <T ko="지금은 음악 목록을 받아 오지 못했습니다. 잠시 뒤에 다시 눌러 주세요." en="The music list could not be loaded. Try again shortly." />
            </p>
          )}
          {tracks.length > 0 && (
            <ol className="planform__tracks planform__voices">
              {tracks.map((t) => (
                <li key={t.id} className={choice.track?.id === t.id ? "on" : ""}>
                  <label>
                    <input type="radio" name="track" checked={choice.track?.id === t.id} onChange={() => pickTrack(t)} />
                    <span className="planform__track">
                      <strong>{t.title}</strong>
                      <span>
                        {t.creator} · {Math.floor(t.seconds / 60)}:{String(t.seconds % 60).padStart(2, "0")} · {licenseLabel(t.license, t.version)} · {t.source}
                      </span>
                    </span>
                  </label>
                  <button type="button" className="linkbtn" onClick={() => preview(t.id, t.previewUrl)} aria-pressed={playing === t.id}>
                    {playing === t.id ? <T ko="■ 멈춤" en="■ Stop" /> : <T ko="▶ 들어 보기" en="▶ Listen" />}
                  </button>
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className="planform__music">
          <h3 className="planform__sub">
            <T ko="내 음악 파일을 영상에 넣기" en="Put my own music file in the video" />
          </h3>
          <p className="note">
            <T
              ko={`갖고 있는 음악 파일을 올리면 게임 소리 아래에 작게 깔고 끝에서 줄입니다. 파일을 올리면 위에서 고른 공개 음악 대신 이 파일을 씁니다. mp3, m4a, wav, aac, ogg, ${MUSIC_MAX_MB}MB까지.`}
              en={`A file you upload is mixed quietly under the game sound and fades out at the end. It replaces the open-licensed pick above. mp3, m4a, wav, aac, ogg, up to ${MUSIC_MAX_MB}MB.`}
            />
          </p>
          <input
            type="file"
            accept=".mp3,.m4a,.wav,.aac,.ogg,audio/*"
            onChange={(e) => {
              setMusic(e.target.files?.[0] ?? null);
              setMusicOk(false);
            }}
          />
          {music && (
            <label className="check" style={{ marginTop: 12 }}>
              <input type="checkbox" checked={musicOk} onChange={(e) => setMusicOk(e.target.checked)} />
              <T
                ko="이 음악을 영상에 쓸 권리가 저에게 있고, 저작권 문제가 생기면 제가 책임집니다."
                en="I have the right to use this music in the video and I take responsibility for any copyright issue."
              />
            </label>
          )}
        </div>
      </section>

      <section className="admin-sec">
        <h2 className="ledger__title">
          <T ko="05 내레이션 목소리" en="05 Narration voice" />
        </h2>
        <p className="note">
          <T
            ko={`목소리를 고르면 컷마다 자막 문장을 그 목소리로 읽어 영상에 넣습니다. 읽는 동안 게임 소리는 작아집니다. 지금 자막은 ${spoken}자입니다.`}
            en={`Pick a voice and each cut's caption is read aloud in the video. Game sound is lowered while it speaks. Your captions are ${spoken} characters now.`}
          />
        </p>
        {!ttsEnabled && (
          <p className="msg msg--err" style={{ marginTop: 12 }}>
            <T
              ko="아직 운영자가 음성 합성 키를 등록하지 않았습니다. 목소리를 골라도 지금은 내레이션 없이 만들어집니다."
              en="The operator has not registered a speech key yet. A voice you pick is saved, but the video is made without narration for now."
            />
          </p>
        )}
        <label className="check" style={{ marginTop: 16 }}>
          <input type="radio" name="voice" checked={!choice.voice} onChange={noVoice} />
          <T ko="내레이션 없이 자막만" en="No narration, captions only" />
        </label>
        {tts.voices.length > 0 ? (
          <>
            <p className="planform__sub" style={{ marginTop: 18 }}>
              <T ko={`인기 목소리 순위 (${tts.basisKo}, ${tts.fetchedAt})`} en={`Popular voices (${tts.basisEn}, ${tts.fetchedAt})`} />
            </p>
            <ol className="planform__tracks planform__voices">
              {tts.voices.map((v, i) => (
                <li key={v.id} className={choice.voice?.id === v.id ? "on" : ""}>
                  <label>
                    <input
                      type="radio"
                      name="voice"
                      checked={choice.voice?.id === v.id}
                      onChange={() => setChoice({ ...choice, voice: { id: v.id, owner: v.owner, name: v.name } })}
                    />
                    <span className="planform__rank">{String(i + 1).padStart(2, "0")}</span>
                    <span className="planform__track">
                      <strong>{v.name}</strong>
                      <span>
                        {[v.gender, v.age, v.tone, v.useCase].filter(Boolean).join(", ").replace(/_/g, " ")}
                        {" · "}
                        <T ko={`1년 ${Math.round(v.usage1y / 10000).toLocaleString()}만 자`} en={`${Math.round(v.usage1y / 1000).toLocaleString()}K chars / yr`} />
                      </span>
                    </span>
                  </label>
                  <button type="button" className="linkbtn" onClick={() => preview(v.id, v.previewUrl)} aria-pressed={playing === v.id}>
                    {playing === v.id ? <T ko="■ 멈춤" en="■ Stop" /> : <T ko="▶ 들어 보기" en="▶ Listen" />}
                  </button>
                </li>
              ))}
            </ol>
            <p className="note">
              <T
                ko="순위는 일레븐랩스 이용자 전체의 사용량 기준이고 1시간마다 바뀝니다. 들어 보기는 일레븐랩스가 제공하는 샘플입니다."
                en="The ranking uses usage across all ElevenLabs users and refreshes hourly. Listen plays the sample ElevenLabs provides."
              />
            </p>
          </>
        ) : (
          <p className="note" style={{ marginTop: 12 }}>
            <T ko="지금은 목소리 목록을 받아 오지 못했습니다." en="The voice list could not be loaded." />
            {tts.why ? ` (${tts.why})` : ""}
          </p>
        )}
      </section>

      <div className="planform__go">
        <button type="button" className="go go--wide" disabled={state === "busy" || kept === 0 || (!!music && !musicOk)} onClick={submit}>
          {state === "busy" ? <T ko="확정하는 중…" en="Confirming…" /> : <T ko="이대로 영상 만들기 →" en="Make the video →" />}
        </button>
        <p className="note">
          <T ko="고치지 않고 누르면 추천대로 자동으로 편집합니다. 추가 크레딧은 들지 않습니다." en="Press without changes to render with the recommendations. No extra credits." />
        </p>
        {state === "error" && (
          <p className="msg msg--err">
            {error === "music_rights" ? (
              <T ko="음악을 넣으려면 권리 확인에 체크해 주세요." en="Tick the rights confirmation to add the music." />
            ) : error === "music_too_big" ? (
              <T ko={`음악 파일이 ${MUSIC_MAX_MB}MB보다 큽니다.`} en={`The music file is over ${MUSIC_MAX_MB}MB.`} />
            ) : error === "music_upload" ? (
              <T ko="음악 파일을 올리지 못했습니다. 파일 형식을 확인하고 다시 눌러 주세요." en="Could not upload the music file. Check the format and try again." />
            ) : (
              <T ko={`확정하지 못했습니다 (${error}). 잠시 뒤 다시 눌러 주세요.`} en={`Could not confirm (${error}). Try again shortly.`} />
            )}
          </p>
        )}
      </div>
    </div>
  );
}
