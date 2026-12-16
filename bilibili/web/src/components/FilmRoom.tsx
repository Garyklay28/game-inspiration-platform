"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  FILM_COLUMNS, MUSIC, STAGES, STYLES, VOICES, clock, day, filmFailText, isMaking, isReady, versionName,
  type Film,
} from "@/lib/films";
import { creditsChanged, errorText, workerOffline, type Text } from "@/lib/jobs";
import { browserSupabase } from "@/lib/supabase/client";
import { Feedback } from "./Feedback";
import { T } from "./T";

const POLL_MS = 5000;
const CANT_OPEN: Text = { zh: "视频加载失败，刷新一下再试。", ko: "영상을 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요." };
export type FilmPrices = { film: number; voice: number };

type Choice = { voice: string; music: string; style: string };
type Item = { id: string; name: Text; note: Text };

/** 카드 목록 하나 (목소리 또는 음악). ▶ 로 들어보고, 이름을 눌러 고른다 */
function Picker({ items, on, made, playing, play, pick }: {
  items: Item[]; on: string; made: (id: string) => boolean; playing: string; play: (id: string) => void; pick: (id: string) => void;
}) {
  return (
    <div className="cast">
      {items.map((v) => (
        <div key={v.id} className={(on === v.id ? "on" : "") + (made(v.id) ? " made" : "")}>
          <button className="cast__play" onClick={() => play(v.id)} aria-label={`${playing === v.id ? "■" : "▶"} ${v.name.zh}`}>
            {playing === v.id ? "■" : "▶"}
          </button>
          <button className="cast__name" aria-pressed={on === v.id} onClick={() => pick(v.id)}>
            <b>
              <T {...v.name} />
            </b>
            <small>{made(v.id) ? <T zh="这个组合做过了" ko="이미 만든 조합입니다" /> : <T {...v.note} />}</small>
          </button>
        </div>
      ))}
    </div>
  );
}

/** 화면 스타일 고르기. 들어볼 것이 없으니 首页 样片 같은 장면의 미리 보기를 보여 준다 */
function Looks({ on, made, pick }: { on: string; made: (id: string) => boolean; pick: (id: string) => void }) {
  return (
    <div className="looks">
      {STYLES.map((s) => (
        <button key={s.id} className={(on === s.id ? "on" : "") + (made(s.id) ? " made" : "")} aria-pressed={on === s.id} onClick={() => pick(s.id)}>
          <img src={`/styles/${s.id}.jpg`} alt="" width={640} height={360} loading="lazy" />
          <span>
            <b>
              <T {...s.name} />
            </b>
            <small>{made(s.id) ? <T zh="这个组合做过了" ko="이미 만든 조합입니다" /> : <T {...s.note} />}</small>
          </span>
        </button>
      ))}
    </div>
  );
}

/** 스타일·목소리·음악 고르기 + 만들기 버튼. again 이면 그림과 연출은 그대로 두고 고른 것만 바꿔 다시 만든다 */
function Cast({ used, start, price, again, busy, make }: { used: Choice[]; start: Choice; price: number; again: boolean; busy: boolean; make: (c: Choice) => void }) {
  const [voice, setVoice] = useState(start.voice);
  const [music, setMusic] = useState(start.music);
  const [style, setStyle] = useState(start.style);
  const [playing, setPlaying] = useState(""); // "voice:m-young" 또는 "music:crypto"
  const audio = useRef<HTMLAudioElement>(null);
  const play = (kind: "voice" | "music", id: string) => {
    const a = audio.current;
    if (!a) return;
    if (playing === `${kind}:${id}`) return a.pause();
    a.src = kind === "voice" ? `/voices/${id}.mp3` : `/music/${id}.mp3`;
    a.play().then(() => setPlaying(`${kind}:${id}`), () => setPlaying(""));
  };
  const has = (c: Choice) => used.some((u) => u.voice === c.voice && u.music === c.music && u.style === c.style);
  const same = has({ voice, music, style });
  const now = (kind: string) => (playing.startsWith(kind + ":") ? playing.slice(kind.length + 1) : "");
  return (
    <>
      <audio ref={audio} onPause={() => setPlaying("")} onEnded={() => setPlaying("")} />
      <h3 className="cast__h">
        <T zh="画面风格" ko="화면 스타일" />
      </h3>
      <Looks on={style} made={(id) => has({ voice, music, style: id })} pick={setStyle} />
      <p className="make__note">
        <T zh="只换卡片、字幕的样子，内容和位置不变。上面是同一个镜头在三种风格下的样子。" ko="카드와 자막의 디자인만 바뀌고 내용과 위치는 그대로입니다. 위 이미지는 같은 장면을 세 가지 스타일로 만든 예시입니다." />
      </p>
      <h3 className="cast__h">
        <T zh="声音" ko="목소리" />
      </h3>
      <Picker items={VOICES} on={voice} made={(id) => has({ voice: id, music, style })} playing={now("voice")} play={(id) => play("voice", id)} pick={setVoice} />
      <p className="make__note">
        <T zh="点 ▶ 试听。这些声音由 AI 合成，片子里会标明「AI 配音」。" ko="▶를 누르면 미리 들을 수 있습니다. AI가 만든 목소리이며, 영상에는 「AI 配音」이라고 표시됩니다." />
      </p>
      <h3 className="cast__h">
        <T zh="背景音乐" ko="배경 음악" />
      </h3>
      <Picker items={MUSIC} on={music} made={(id) => has({ voice, music: id, style })} playing={now("music")} play={(id) => play("music", id)} pick={setMusic} />
      <p className="make__note">
        <T
          zh="点 ▶ 试听 20 秒。音乐来自 Kevin MacLeod（incompetech.com），CC BY 4.0 授权，片尾和简介会自动写上曲名。"
          ko="▶를 누르면 20초간 미리 들을 수 있습니다. 음악은 Kevin MacLeod(incompetech.com)의 CC BY 4.0 곡이며, 영상 끝과 소개 글에 곡 정보가 자동으로 표기됩니다."
        />
      </p>
      {same && (
        <p className="make__note">
          <T zh="这个风格、声音和音乐的组合已经做过了，换一个再重做。" ko="이 스타일·목소리·음악 조합은 이미 만들었습니다. 하나 이상 바꾼 뒤 다시 만들어 주세요." />
        </p>
      )}
      <button
        className={again ? "btn" : "auth__go"}
        disabled={busy || same}
        onClick={() => {
          audio.current?.pause();
          make({ voice, music, style });
        }}
      >
        {again ? <T zh={`按新的选择重做 · ${price} 积分`} ko={`새로 고른 것으로 다시 만들기 · ${price} 크레딧`} /> : <T zh={`开始自动成片 · ${price} 积分`} ko={`자동 영상 만들기 · ${price} 크레딧`} />}
      </button>
    </>
  );
}

function Working({ film, offline, again }: { film: Film; offline: boolean; again: boolean }) {
  const { stage, done, total } = film.progress;
  const steps = again ? STAGES.filter((s) => s.id !== "find") : STAGES;
  const at = film.status === "running" ? Math.max(steps.findIndex((s) => s.id === stage), 0) : -1;
  return (
    <section className="run" aria-live="polite">
      <ol className="run__steps">
        {steps.map((s, i) => (
          <li key={s.id} className={i < at ? "is-past" : i === at ? "is-now" : ""}>
            <i aria-hidden="true" />
            <span>
              <T {...s.name} />
              {i === at && s.id === "voice" && !!total && ` · ${done}/${total}`}
            </span>
          </li>
        ))}
      </ol>
      <p className="make__note">
        {offline ? (
          <T
            zh="负责做片子的电脑现在没开机。任务已经排进队列，开机后会自动开始，不用重新提交。"
            ko="영상을 만드는 컴퓨터가 지금 꺼져 있습니다. 작업은 대기열에 들어가 있고, 켜지면 자동으로 시작하니 다시 제출하지 않아도 됩니다."
          />
        ) : film.status === "queued" ? (
          <T zh="正在排队。片子一条一条做，前面的做完就轮到你。" ko="대기 중입니다. 한 편씩 만들며, 앞의 영상이 끝나면 시작합니다." />
        ) : (
          <T
            zh={`一般需要 ${again ? "10～15" : "15～25"} 分钟。可以关掉页面，做好之后从账户页回来看。`}
            ko={`보통 ${again ? "10~15" : "15~25"}분 걸립니다. 화면을 닫아도 되고, 나중에 계정 화면에서 다시 볼 수 있습니다.`}
          />
        )}
      </p>
    </section>
  );
}

function Result({ film, title }: { film: Film; title: string }) {
  const r = film.result!;
  const video = useRef<HTMLVideoElement>(null);
  const [src, setSrc] = useState<{ film: string; poster?: string } | null>(null);
  const [msg, setMsg] = useState<Text | null>(null);
  const [copied, setCopied] = useState(false);
  const until = day(film.expires_at!);

  // 비공개 파일이라 잠깐만 쓸 수 있는 주소를 받아 온다
  useEffect(() => {
    let on = true;
    const files = browserSupabase()!.storage.from("films");
    Promise.all([files.createSignedUrl(r.path, 6 * 3600), files.createSignedUrl(r.poster, 6 * 3600)]).then(([f, p]) => {
      if (!on) return;
      if (f.data) setSrc({ film: f.data.signedUrl, poster: p.data?.signedUrl });
      else setMsg(CANT_OPEN);
    });
    return () => {
      on = false;
    };
  }, [r.path, r.poster]);

  const save = (url: string, name: string) => {
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
  };
  const saveFilm = async () => {
    const { data } = await browserSupabase()!.storage.from("films").createSignedUrl(r.path, 600, { download: `${title}.mp4` });
    if (data) save(data.signedUrl, `${title}.mp4`);
    else setMsg(CANT_OPEN);
  };
  const saveSrt = () => {
    const url = URL.createObjectURL(new Blob([r.srt], { type: "application/x-subrip" }));
    save(url, `${title}.srt`);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const jump = (s: number) => {
    if (!video.current) return;
    video.current.currentTime = s;
    video.current.play().catch(() => {});
  };

  return (
    <div className="film__two">
      <div>
        <video ref={video} className="film__video" src={src?.film} poster={src?.poster} controls playsInline preload="metadata" />
        <p className="film__meta">
          <span>
            <T zh={`${clock(r.length)} · 画面切换 ${r.cuts} 次 · 信息卡 ${r.cards} 张`} ko={`${clock(r.length)} · 화면 전환 ${r.cuts}번 · 정보 카드 ${r.cards}장`} />
          </span>
          <span>{r.height}p · {Math.round(r.bytes / 1e6)} MB</span>
        </p>
        {r.missing.length > 0 && (
          <p className="make__note">
            <T
              zh={`镜头 ${r.missing.join("、")} 没有找到合适的游戏画面，用文字卡片代替了。`}
              ko={`컷 ${r.missing.join(", ")}: 알맞은 게임 화면을 찾지 못해 텍스트 카드로 채웠습니다.`}
            />
          </p>
        )}
        <h2 className="film__h">
          <T zh="跳到想看的地方" ko="원하는 곳으로 가기" />
        </h2>
        <div className="film__moves">
          {r.moves.map((m) => (
            <button key={m.no} onClick={() => jump(m.s)}>
              <i>{clock(m.s)}</i>
              <b>{m.name}</b>
            </button>
          ))}
        </div>
      </div>
      <div className="film__side">
        <h2 className="film__h">
          <T zh="下载" ko="다운로드" />
        </h2>
        {msg && (
          <p className="auth__msg auth__msg--err" role="alert">
            <T {...msg} />
          </p>
        )}
        <button className="auth__go" onClick={saveFilm}>
          <T zh="成片 MP4" ko="완성본 MP4" />
        </button>
        <button className="btn" onClick={saveSrt}>
          <T zh="字幕 SRT" ko="자막 SRT" />
        </button>
        <p className="make__note">
          <T zh={`成片保存到 ${until.m} 月 ${until.d} 日，之后自动删除，请先下载。`} ko={`완성본은 ${until.m}월 ${until.d}일까지 보관한 뒤 자동으로 삭제됩니다. 그 전에 다운로드해 주세요.`} />
        </p>
        <h2 className="film__h">
          <T zh="投稿时放进简介" ko="업로드할 때 소개 글에 넣을 문구" />
        </h2>
        <pre className="film__credits">{r.credits_zh}</pre>
        <button
          className="btn"
          onClick={() =>
            navigator.clipboard.writeText(r.credits_zh).then(
              () => {
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              },
              () => {},
            )
          }
        >
          {copied ? <T zh="已复制" ko="복사했습니다" /> : <T zh="复制" ko="복사" />}
        </button>
        <details className="film__sources">
          <summary>
            <T zh={`画面来自 ${r.sources.length} 个网页和录像`} ko={`화면을 가져온 페이지와 영상 ${r.sources.length}개`} />
          </summary>
          <ul>
            {r.sources.map((s) => (
              <li key={s.url}>
                <a href={s.url} target="_blank" rel="noreferrer">
                  {s.title || s.url}
                </a>
              </li>
            ))}
          </ul>
        </details>
      </div>
    </div>
  );
}

/** 한 기획안의 자동 영상 화면: 목소리 고르기 → 만드는 중 → 완성본. 만드는 동안만 5초마다 다시 읽는다 */
export function FilmRoom({ jobId, title, first, seen, prices }: { jobId: string; title: string; first: Film[]; seen: string | null; prices: FilmPrices }) {
  const [films, setFilms] = useState(first); // 최신이 앞
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Text | null>(null);
  const [pick, setPick] = useState("");
  const last = films[0];
  const live = isMaking(last);
  const ready = films.filter(isReady);
  const shown = ready.find((f) => f.id === pick) ?? ready[0];
  const again = films.some((f) => f.status === "done"); // 그림과 연출이 이미 있다 (가격도 DB 가 같은 기준으로 정한다)

  useEffect(() => setOffline(workerOffline(seen)), [seen]);

  const reload = useCallback(async () => {
    const sb = browserSupabase()!;
    const [{ data }, { data: s }] = await Promise.all([
      sb.from("films").select(FILM_COLUMNS).eq("job_id", jobId).order("created_at", { ascending: false }).limit(20),
      sb.from("app_settings").select("worker_seen_at").eq("id", 1).maybeSingle(),
    ]);
    if (s) setOffline(workerOffline(s.worker_seen_at));
    if (data) setFilms(data as unknown as Film[]);
  }, [jobId]);

  useEffect(() => {
    creditsChanged(); // 실패하면 환불되므로 메뉴 숫자를 맞춘다
    if (!live) return;
    const t = window.setInterval(() => !document.hidden && reload(), POLL_MS);
    const back = () => !document.hidden && reload();
    document.addEventListener("visibilitychange", back);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", back);
    };
  }, [live, reload]);

  const call = async (fn: string, args: Record<string, string>) => {
    setBusy(true);
    setMsg(null);
    setPick("");
    const { error } = await browserSupabase()!.rpc(fn, args);
    if (error) setMsg(errorText(error.message));
    await reload();
    creditsChanged();
    setBusy(false);
  };
  const make = (c: Choice) => call("create_film", { p_job_id: jobId, p_voice: c.voice, p_music: c.music, p_style: c.style });
  const used: Choice[] = ready.map((f) => ({ voice: f.voice, music: f.music, style: f.style ?? STYLES[0].id }));
  const start: Choice = shown ? { voice: shown.voice, music: shown.music, style: shown.style ?? STYLES[0].id } : { voice: VOICES[0].id, music: MUSIC[0].id, style: STYLES[0].id };

  return (
    <>
      {last?.status === "failed" && (
        <p className="auth__msg auth__msg--err film__msg">
          <T {...filmFailText(last.error)} />
        </p>
      )}
      {msg && (
        <p className="auth__msg auth__msg--err film__msg" role="alert">
          <T {...msg} />
        </p>
      )}

      {live && (
        <>
          <p className={"job__status job__status--" + last.status}>
            {last.status === "queued" ? <T zh="排队中" ko="대기 중" /> : <T zh="制作中" ko="만드는 중" />}
            <span>
              <T {...versionName(last)} />
            </span>
          </p>
          <Working film={last} offline={offline} again={again} />
          {last.status === "queued" && (
            <button className="btn btn--quiet" disabled={busy} onClick={() => call("cancel_film", { p_film_id: last.id })}>
              <T zh="取消，退回积分" ko="취소하고 크레딧 돌려받기" />
            </button>
          )}
        </>
      )}

      {shown && (
        <section className="film">
          {ready.length > 1 && (
            <div className="film__tabs" role="group" aria-label="Versions">
              {ready.map((f) => (
                <button key={f.id} className={f.id === shown.id ? "on" : ""} aria-pressed={f.id === shown.id} onClick={() => setPick(f.id)}>
                  <T {...versionName(f)} />
                </button>
              ))}
            </div>
          )}
          <Result key={shown.id} film={shown} title={title} />
          <Feedback key={`vote-${shown.id}`} jobId={jobId} filmId={shown.id} />
        </section>
      )}

      {!live && again && !shown && (
        <p className="auth__msg auth__msg--ok film__msg">
          <T zh="之前的成片已经过了保存期，文件删除了。选好风格、声音和音乐可以重新做一条。" ko="이전에 만든 영상은 보관 기간이 지나 파일이 삭제되었습니다. 스타일·목소리·음악을 골라 다시 만들 수 있습니다." />
        </p>
      )}

      {!live &&
        (again ? (
          used.length < VOICES.length * MUSIC.length * STYLES.length && (
            <section className="film__again">
              <h2 className="film__h">
                <T zh="换风格、声音或音乐" ko="스타일·목소리·음악 바꾸기" />
              </h2>
              <p className="make__note">
                <T zh="图片和录像沿用这一版，只换你改的部分。换了声音的话，字幕和卡片会按新的语速重新对齐。" ko="이미지와 녹화 장면은 그대로 쓰고 바꾼 항목만 달라집니다. 목소리를 바꾸면 자막과 카드 타이밍을 새 말하기 속도에 맞춰 다시 조정합니다." />
              </p>
              <Cast key={used.map((u) => u.voice + u.music + u.style).join()} used={used} start={start} price={prices.voice} again busy={busy} make={make} />
            </section>
          )
        ) : (
          <div className="film__two">
            <section>
              <h2 className="film__h">
                <T zh="会自动做这些" ko="자동으로 하는 일" />
              </h2>
              <ol className="film__does">
                <li>
                  <b><T zh="找画面" ko="이미지" /></b>
                  <T zh="按分镜找官方图片、攻略截图，再从注明可以二次使用（CC BY）的游戏录像里各剪几秒，出处都记下来" ko="콘티에 맞춰 공식 이미지와 공략 스크린샷을 찾고, 2차 이용이 허용된(CC BY) 게임 녹화 영상에서 몇 초씩 잘라 쓰며 출처를 모두 표기합니다" />
                </li>
                <li>
                  <b><T zh="配音" ko="목소리" /></b>
                  <T zh="照分镜的台词念，一个字不改" ko="콘티의 대사를 그대로 읽습니다" />
                </li>
                <li>
                  <b><T zh="动效" ko="움직임" /></b>
                  <T zh="录像和图片穿插，图片加镜头运动，再配上转场和信息卡" ko="녹화 장면과 이미지를 번갈아 쓰고, 이미지에는 카메라 움직임을, 그 사이에는 전환 효과와 정보 카드를 넣습니다" />
                </li>
                <li>
                  <b><T zh="合成" ko="합치기" /></b>
                  <T zh="字幕、音乐、音效对齐，导出 MP4" ko="자막·음악·효과음을 맞춰 MP4로 내보냅니다" />
                </li>
              </ol>
              <p className="make__note">
                <T zh="不用自己录。没做成的话，积分自动退回。" ko="직접 녹화하지 않아도 됩니다. 완성하지 못하면 크레딧은 자동으로 돌려드립니다." />
              </p>
            </section>
            <section className="film__side">
              <h2 className="film__h">
                <T zh="选风格、声音和音乐" ko="스타일·목소리·음악 고르기" />
              </h2>
              <Cast used={[]} start={start} price={prices.film} again={false} busy={busy} make={make} />
            </section>
          </div>
        ))}

      <p className="job__next">
        <Link className="btn btn--quiet" href={`/plan/${jobId}`}>
          <T zh="← 回到策划案" ko="← 기획안으로 돌아가기" />
        </Link>
      </p>
    </>
  );
}
