"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition, type FormEvent } from "react";
import * as act from "@/app/manage/actions";
import type { ManageData, Release } from "@/lib/site-texts";
import { PAGES, TEXTS, type PageId, type TextMap, type TextPair } from "@/lib/texts";
import { T } from "./T";

const ERR: Record<string, TextPair> = {
  wrong_password: { zh: "密码不对。", ko: "비밀번호가 틀렸습니다." },
  manage_locked: { zh: "错的次数太多了，请 15 分钟后再试。", ko: "너무 많이 틀렸습니다. 15분 뒤 다시 시도해 주세요." },
  manage_not_set: { zh: "还没有设置管理密码。", ko: "관리 비밀번호가 아직 없습니다." },
  manage_signed_out: { zh: "登录已过期，请重新登录。", ko: "로그인이 만료되었습니다. 다시 로그인해 주세요." },
  manage_read_only: { zh: "只读模式不能修改。", ko: "읽기 전용이라 고칠 수 없습니다." },
  text_empty: { zh: "文字不能为空。想用原来的文字，请点「恢复原文」。", ko: "글이 비어 있으면 안 됩니다. 원래 글로 돌리려면 「원래 글로」를 누르세요." },
  text_too_long: { zh: "太长了，每段最多 1000 字。", ko: "너무 깁니다. 한 칸에 1000자까지 입력할 수 있습니다." },
  no_change: { zh: "没有要发布的修改。", ko: "게시할 수정 사항이 없습니다." },
  not_found: { zh: "找不到这一版。", ko: "해당 버전을 찾을 수 없습니다." },
  failed: { zh: "出错了，请稍后再试。", ko: "문제가 생겼습니다. 잠시 뒤 다시 시도해 주세요." },
};
const err = (code: string) => ERR[code] ?? ERR.failed;
const same = (a: TextPair, b: TextPair) => a.zh === b.zh && a.ko === b.ko;
const KEYS = Object.keys(TEXTS);
const draftOf = (d: ManageData, k: string) => d.drafts[k] ?? TEXTS[k];
const liveOf = (d: ManageData, k: string) => d.live[k] ?? TEXTS[k];

type Msg = { tone: "ok" | "err"; text: TextPair } | null;

export function ManageLogin() {
  const router = useRouter();
  const [pw, setPw] = useState("");
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, start] = useTransition();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    start(async () => {
      const r = await act.login(pw);
      if (r.ok) router.refresh();
      else setMsg({ tone: "err", text: err(r.error) });
    });
  };
  return (
    <form className="auth manage-login" onSubmit={submit}>
      <label className="field">
        <span className="field__label">
          <T zh="管理密码" ko="관리 비밀번호" />
        </span>
        <input type="password" autoComplete="current-password" required value={pw} onChange={(e) => setPw(e.target.value)} />
      </label>
      {msg && (
        <p className={"auth__msg auth__msg--" + msg.tone} role="alert">
          <T zh={msg.text.zh} ko={msg.text.ko} />
        </p>
      )}
      <button className="auth__go" type="submit" disabled={busy || !pw}>
        {busy ? <T zh="确认中…" ko="확인 중…" /> : <T zh="进入管理" ko="들어가기" />}
      </button>
    </form>
  );
}

function when(at: string) {
  const d = new Date(at);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** 미리 보기: 사이트를 실제 화면 크기(전화는 390×844)로 띄우고, 패널에 맞게 줄여 보인다.
 *  크기를 패널에 맞춰 늘이면 메인 사이트의 3D 첫 화면이 실제와 다르게 보인다 */
const SCREENS = { pc: { w: 1440, h: 900 }, phone: { w: 390, h: 844 } };
function Preview({ page, data, rev, mainUrl }: { page: PageId; data: ManageData; rev: number; mainUrl: string }) {
  const [device, setDevice] = useState<"pc" | "phone">("pc");
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [boxW, setBoxW] = useState(600);
  const screen = SCREENS[device];
  // 전화는 세로로 길어서 높이 640px 에 맞춘다
  const scale = Math.min(1, boxW / screen.w, device === "phone" ? 640 / screen.h : 1);
  const mainOrigin = useMemo(() => new URL(mainUrl).origin, [mainUrl]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBoxW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // 메인 사이트: 정적 페이지라 초안을 메시지로 넘긴다 (메인 사이트가 준비됐다고 알려 오면, 그리고 초안이 바뀔 때마다)
  const mainDrafts = useMemo(
    () => Object.fromEntries(Object.entries(data.drafts).filter(([k]) => k.startsWith("main.")).map(([k, v]) => [k.slice(5), v])),
    [data.drafts],
  );
  const send = useCallback(() => {
    frame.current?.contentWindow?.postMessage({ type: "cutscene-texts", texts: mainDrafts }, mainOrigin);
  }, [mainDrafts, mainOrigin]);
  useEffect(() => {
    if (page !== "main") return;
    const onMsg = (e: MessageEvent) => {
      if (e.origin === mainOrigin && e.data?.type === "cutscene-preview-ready") send();
    };
    window.addEventListener("message", onMsg);
    send();
    return () => window.removeEventListener("message", onMsg);
  }, [page, mainOrigin, send]);

  const src = page === "main" ? `${mainUrl}/?preview=1` : `/api/manage/preview?on=1&v=${rev}`;
  return (
    <aside className="mpreview">
      <div className="mpreview__bar">
        <b>
          <T zh="预览（草稿）" ko="미리 보기 (초안)" />
        </b>
        <div className="mpreview__seg" role="group">
          <button type="button" className={device === "pc" ? "on" : ""} onClick={() => setDevice("pc")}>
            <T zh="电脑" ko="PC" />
          </button>
          <button type="button" className={device === "phone" ? "on" : ""} onClick={() => setDevice("phone")}>
            <T zh="手机" ko="휴대폰" />
          </button>
        </div>
      </div>
      <div className="mpreview__box" ref={box} style={{ height: screen.h * scale }}>
        <iframe
          ref={frame}
          key={page + device}
          title="preview"
          src={src}
          style={{ width: screen.w, height: screen.h, transform: `scale(${scale})`, left: (boxW - screen.w * scale) / 2 }}
        />
      </div>
      <p className="mpreview__tip">
        <T
          zh="预览里显示的是已保存的草稿（离开输入框就会自动保存），访客看到的还是发布过的版本。"
          ko="미리 보기는 저장된 초안입니다(입력 칸을 벗어나면 자동 저장). 방문자에게는 게시된 버전이 보입니다."
        />
      </p>
    </aside>
  );
}

/** readOnly: 읽기 전용 비밀번호로 들어왔을 때. 보기만 하고 고치는 버튼은 보이지 않는다 (DB 도 manage_read_only 로 막는다) */
export function ManageRoom({ initial, mainUrl, readOnly = false }: { initial: ManageData; mainUrl: string; readOnly?: boolean }) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [vals, setVals] = useState<TextMap>(() => Object.fromEntries(KEYS.map((k) => [k, draftOf(initial, k)])));
  const [page, setPage] = useState<PageId>("main");
  const [preview, setPreview] = useState(true);
  const [rev, setRev] = useState(0);
  const [msg, setMsg] = useState<Msg>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [armed, setArmed] = useState<string | null>(null); // 한 번 더 눌러야 하는 버튼 (발표·버리기·되돌리기)
  const [note, setNote] = useState("");
  const [busy, start] = useTransition();

  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(null), 6000);
    return () => clearTimeout(t);
  }, [armed]);

  /** 서버에서 새로 받은 값으로 맞춘다. 아직 저장하지 않고 고치는 중인 칸은 그대로 둔다 */
  const apply = (r: act.Result, ok?: TextPair, saved?: string) => {
    if (!r.ok) {
      if (r.error === "manage_signed_out") return router.refresh();
      setMsg({ tone: "err", text: err(r.error) });
      return;
    }
    setVals((v) =>
      Object.fromEntries(KEYS.map((k) => [k, k !== saved && !same(v[k], draftOf(data, k)) ? v[k] : draftOf(r.data, k)])),
    );
    setData(r.data);
    setRev((n) => n + 1);
    setMsg(ok ? { tone: "ok", text: ok } : null);
  };

  const save = (k: string) => {
    const v = vals[k];
    if (readOnly || same(v, draftOf(data, k))) return;
    setSaving(k);
    start(async () => {
      apply(await act.saveDraft(k, v.zh, v.ko), undefined, k);
      setSaving(null);
    });
  };
  const reset = (k: string) => start(async () => apply(await act.resetDraft(k), undefined, k));
  const run = (id: string, fn: () => Promise<act.Result>, ok: (r: act.Result) => TextPair) => {
    if (armed !== id) return setArmed(id);
    setArmed(null);
    start(async () => {
      const r = await fn();
      apply(r, r.ok ? ok(r) : undefined);
      if (r.ok && id === "publish") setNote("");
    });
  };

  const pending = KEYS.filter((k) => !same(draftOf(data, k), liveOf(data, k)));
  const unsaved = KEYS.filter((k) => !same(vals[k], draftOf(data, k)));
  const keys = KEYS.filter((k) => TEXTS[k].page === page);

  return (
    <div className="manage__room">
      <div className="mbar">
        <div className="mbar__tabs" role="tablist">
          {PAGES.map((p) => {
            const n = pending.filter((k) => TEXTS[k].page === p.id).length;
            return (
              <button key={p.id} type="button" role="tab" aria-selected={page === p.id} className={page === p.id ? "on" : ""} onClick={() => setPage(p.id)}>
                <T zh={p.zh} ko={p.ko} />
                {n > 0 && <em>{n}</em>}
              </button>
            );
          })}
        </div>
        <div className="mbar__acts">
          <button type="button" className="mbtn" aria-pressed={preview} onClick={() => setPreview((v) => !v)}>
            {preview ? <T zh="收起预览" ko="미리 보기 닫기" /> : <T zh="打开预览" ko="미리 보기 열기" />}
          </button>
          <button
            type="button"
            className="mbtn"
            onClick={() => start(async () => { await act.logout(); router.refresh(); })}
          >
            <T zh="退出" ko="로그아웃" />
          </button>
        </div>
      </div>

      <div className="mpub">
        <p className="mpub__count">
          {pending.length ? (
            <T zh={`有 ${pending.length} 处修改还没发布`} ko={`아직 게시하지 않은 수정 ${pending.length}곳`} />
          ) : (
            <T zh="没有未发布的修改，网站上的就是最新的。" ko="게시하지 않은 수정이 없습니다. 사이트에 보이는 글이 최신입니다." />
          )}
          {unsaved.length > 0 && (
            <small>
              <T zh={` · ${unsaved.length} 处正在输入，离开输入框后保存`} ko={` · ${unsaved.length}곳 입력 중, 칸을 벗어나면 저장`} />
            </small>
          )}
        </p>
        {pending.length > 0 && !readOnly && (
          <div className="mpub__acts">
            <label className="mpub__note">
              <span>
                <T zh="备注（可以不填）" ko="메모 (선택)" />
              </span>
              <input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
            </label>
            <button type="button" className="mbtn mbtn--pink" disabled={busy || unsaved.length > 0} onClick={() => run("publish", () => act.publish(note), (r) => ({ zh: `已发布第 ${r.ok ? r.id : ""} 版。B站首页马上更新，主网站约 30 秒内更新。`, ko: `${r.ok ? r.id : ""}번째 버전을 게시했습니다. 빌리빌리 홈은 바로, 메인 사이트는 30초 안에 바뀝니다.` }))}>
              {armed === "publish" ? <T zh={`确认发布 ${pending.length} 处修改`} ko={`수정 ${pending.length}곳 게시 확인`} /> : <T zh="发布" ko="게시" />}
            </button>
            <button type="button" className="mbtn" disabled={busy} onClick={() => run("discard", act.discardDrafts, () => ({ zh: "已放弃未发布的修改。", ko: "게시하지 않은 수정을 버렸습니다." }))}>
              {armed === "discard" ? <T zh="确认放弃" ko="버리기 확인" /> : <T zh="放弃未发布的修改" ko="게시 전 수정 버리기" />}
            </button>
          </div>
        )}
        {msg && (
          <p className={"mpub__msg mpub__msg--" + msg.tone} role={msg.tone === "err" ? "alert" : "status"}>
            <T zh={msg.text.zh} ko={msg.text.ko} />
          </p>
        )}
      </div>

      <div className={"manage__grid" + (preview ? " has-preview" : "")}>
        <div className="mfields">
          {keys.map((k) => {
            const e = TEXTS[k];
            const v = vals[k];
            const draft = draftOf(data, k);
            const changed = !same(draft, e);
            const unpublished = !same(draft, liveOf(data, k));
            return (
              <article className="mfield" key={k} data-unpublished={unpublished || undefined}>
                <header className="mfield__head">
                  <b>
                    <T zh={e.label.zh} ko={e.label.ko} />
                  </b>
                  {unpublished && (
                    <span className="tag tag--pink">
                      <T zh="未发布" ko="게시 전" />
                    </span>
                  )}
                  {saving === k && (
                    <small>
                      <T zh="保存中…" ko="저장 중…" />
                    </small>
                  )}
                  {changed && !readOnly && (
                    <button type="button" className="mfield__reset" disabled={busy} onClick={() => reset(k)}>
                      <T zh="恢复原文" ko="원래 글로" />
                    </button>
                  )}
                </header>
                <div className="mfield__pair">
                  {(["zh", "ko"] as const).map((l) => (
                    <label key={l} className="mfield__lang">
                      <span>{l === "zh" ? "中文" : "한국어"}</span>
                      <textarea
                        lang={l === "zh" ? "zh-CN" : "ko"}
                        value={v[l]}
                        rows={Math.max(2, v[l].split("\n").length)}
                        maxLength={1000}
                        readOnly={readOnly}
                        onChange={(ev) => setVals((all) => ({ ...all, [k]: { ...all[k], [l]: ev.target.value } }))}
                        onBlur={() => save(k)}
                      />
                      {changed && draft[l] !== e[l] && (
                        <small className="mfield__orig">
                          <T zh="原文：" ko="원래 글: " />
                          {e[l]}
                        </small>
                      )}
                    </label>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
        {preview && <Preview page={page} data={data} rev={rev} mainUrl={mainUrl} />}
      </div>

      <section className="mhist">
        <h2 className="title">
          <T zh="发布记录" ko="게시 기록" />
        </h2>
        {data.releases.length === 0 ? (
          <p className="note">
            <T zh="还没有发布过。现在网站上显示的都是原来的文字。" ko="아직 게시한 적이 없습니다. 지금 사이트에는 원래 글이 보입니다." />
          </p>
        ) : (
          <ol className="mhist__list">
            {data.releases.map((r: Release, i) => (
              <li key={r.id} className="mhist__row">
                <span className="mhist__id">#{r.id}</span>
                <span className="mhist__at">{when(r.at)}</span>
                <span className="mhist__note">
                  {r.restored_from ? <T zh={`恢复到第 ${r.restored_from} 版`} ko={`${r.restored_from}번째 버전으로 되돌림`} /> : r.note ?? "—"}
                  <small>
                    <T zh={` · 共 ${r.count} 处和原文不同`} ko={` · 원래 글과 다른 곳 ${r.count}곳`} />
                  </small>
                </span>
                {i === 0 ? (
                  <span className="tag tag--pink">
                    <T zh="网站上正在用" ko="사이트에 보이는 중" />
                  </span>
                ) : readOnly ? null : (
                  <button type="button" className="mbtn" disabled={busy} onClick={() => run(`restore-${r.id}`, () => act.restore(r.id), (x) => ({ zh: `已恢复到第 ${r.id} 版（记作第 ${x.ok ? x.id : ""} 版）。`, ko: `${r.id}번째 버전으로 되돌렸습니다 (${x.ok ? x.id : ""}번째 버전으로 기록).` }))}>
                    {armed === `restore-${r.id}` ? <T zh="确认恢复" ko="되돌리기 확인" /> : <T zh="恢复这一版" ko="이 버전으로 되돌리기" />}
                  </button>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
