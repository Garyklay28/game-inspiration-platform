"use client";

import { createContext, useCallback, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ADMIN_HOST } from "@/lib/site";
import type { TextOverrides } from "@/lib/text-key";

// 12/20: 사이트 문구 고치기. 고친 문구(overrides)를 모든 T 에 내려 주고, 관리자 주소에서 로그인한 사람에게만
// "문구 수정" 막대를 보여 준다. 수정을 켜고 글자를 누르면 한국어·영어를 고쳐 저장할 수 있다.
export const TextContext = createContext<TextOverrides>({});

type Target = { key: string; ko: string; en: string; changed: boolean };

export function TextProvider({ initial, children }: { initial: TextOverrides; children: ReactNode }) {
  const router = useRouter();
  const [overrides, setOverrides] = useState(initial);
  const [canEdit, setCanEdit] = useState(false);
  const [editing, setEditing] = useState(false);
  const [target, setTarget] = useState<Target | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => setOverrides(initial), [initial]);

  // 관리자 주소(또는 로컬 개발)에서만, 로그인돼 있을 때만 수정 막대를 보인다.
  useEffect(() => {
    const host = window.location.hostname;
    if (host !== ADMIN_HOST && host !== "localhost" && host !== "127.0.0.1") return;
    if (window.location.pathname.startsWith("/admin")) return;
    let alive = true;
    fetch("/api/admin/me")
      .then((r) => alive && setCanEdit(r.ok))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("text-edit", editing);
    if (!editing) return;
    const onClick = (e: MouseEvent) => {
      const el = (e.target as HTMLElement | null)?.closest?.("[data-tk]") as HTMLElement | null;
      if (!el || el.closest(".textedit")) return;
      e.preventDefault();
      e.stopPropagation();
      const key = el.dataset.tk as string;
      const other = (el.dataset.l === "ko" ? el.nextElementSibling : el.previousElementSibling) as HTMLElement | null;
      const pair = other && other.dataset.tk === key ? other : null;
      const koEl = el.dataset.l === "ko" ? el : pair;
      const enEl = el.dataset.l === "en" ? el : pair;
      setMsg("");
      // 이미 고친 문구는 저장된 값을 그대로 보여 준다(화면의 글자에는 줄바꿈이 남지 않는다).
      const saved = overrides[key];
      setTarget({ key, ko: saved?.ko ?? koEl?.textContent ?? "", en: saved?.en ?? enEl?.textContent ?? "", changed: key in overrides });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [editing, overrides]);

  const send = useCallback(
    async (body: { key: string; ko?: string; en?: string; reset?: boolean }) => {
      setBusy(true);
      setMsg("");
      try {
        const res = await fetch("/api/admin/site-text", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        const j = (await res.json().catch(() => ({}))) as { status?: string; overrides?: TextOverrides };
        if (res.ok && j.overrides) {
          setOverrides(j.overrides);
          setTarget(null);
          router.refresh();
        } else {
          setMsg(j.status === "blank" ? "한국어 문구가 비어 있습니다." : `저장하지 못했습니다 (${j.status ?? res.status}).`);
        }
      } catch {
        setMsg("저장하지 못했습니다 (network).");
      } finally {
        setBusy(false);
      }
    },
    [router],
  );

  return (
    <TextContext.Provider value={overrides}>
      {children}
      {canEdit && (
        <div className="textedit" lang="ko">
          {target && (
            <div className="textedit__panel">
              <label>
                한국어
                <textarea value={target.ko} rows={3} onChange={(e) => setTarget({ ...target, ko: e.target.value })} />
              </label>
              <label>
                English
                <textarea value={target.en} rows={3} onChange={(e) => setTarget({ ...target, en: e.target.value })} />
              </label>
              <p className="textedit__hint">Enter 를 누른 자리에서 줄이 바뀝니다.</p>
              {msg && <p className="textedit__msg">{msg}</p>}
              <div className="textedit__acts">
                <button type="button" disabled={busy} onClick={() => send({ key: target.key, ko: target.ko, en: target.en })}>
                  {busy ? "저장 중…" : "저장"}
                </button>
                {target.changed && (
                  <button type="button" disabled={busy} onClick={() => send({ key: target.key, reset: true })}>
                    원래대로
                  </button>
                )}
                <button type="button" disabled={busy} onClick={() => setTarget(null)}>
                  닫기
                </button>
              </div>
            </div>
          )}
          <div className="textedit__bar">
            <span>{editing ? "고칠 글자를 누르세요. 링크로 이동하려면 수정을 끄세요." : "문구 수정이 꺼져 있습니다."}</span>
            <button
              type="button"
              onClick={() => {
                setEditing(!editing);
                setTarget(null);
              }}
            >
              {editing ? "수정 끄기" : "문구 수정 켜기"}
            </button>
            <a href="/admin">관리자 화면</a>
          </div>
        </div>
      )}
    </TextContext.Provider>
  );
}
