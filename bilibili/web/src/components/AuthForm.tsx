"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { browserSupabase } from "@/lib/supabase/client";
import { LEGAL } from "@/lib/site";
import { T } from "./T";

type Mode = "in" | "up";
type Msg = { zh: string; ko: string; tone: "err" | "ok" } | null;

/** Supabase 오류 코드 → 사용자에게 보일 말 (모르는 코드는 원문을 그대로) */
const ERRORS: Record<string, { zh: string; ko: string }> = {
  invalid_credentials: { zh: "邮箱或密码不对。", ko: "이메일 또는 비밀번호가 맞지 않습니다." },
  user_already_exists: { zh: "这个邮箱已经注册过，请直接登录。", ko: "이미 가입한 이메일입니다. 로그인해 주세요." },
  email_exists: { zh: "这个邮箱已经注册过，请直接登录。", ko: "이미 가입한 이메일입니다. 로그인해 주세요." },
  weak_password: { zh: "密码太简单了，请用至少 8 位、同时有字母和数字的密码。", ko: "비밀번호가 너무 단순합니다. 8자 이상, 영문과 숫자를 섞어 주세요." },
  email_not_confirmed: { zh: "邮箱还没确认，请先点确认邮件里的链接。", ko: "아직 이메일 인증이 완료되지 않았습니다. 인증 메일의 링크를 먼저 눌러 주세요." },
  over_email_send_rate_limit: { zh: "发信太频繁，请稍后再试。", ko: "메일 요청이 너무 잦습니다. 잠시 후 다시 시도해 주세요." },
  over_request_rate_limit: { zh: "操作太频繁，请稍后再试。", ko: "요청이 너무 잦습니다. 잠시 후 다시 시도해 주세요." },
  signup_disabled: { zh: "暂时关闭了注册。", ko: "현재는 회원가입을 받지 않습니다." },
  validation_failed: { zh: "邮箱格式不对。", ko: "이메일 형식이 맞지 않습니다." },
};

export function AuthForm({ linkError = false, bonus = null, next }: { linkError?: boolean; bonus?: number | null; next?: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(
    linkError ? { zh: "链接已失效，请重新登录。", ko: "링크가 만료되었습니다. 다시 로그인해 주세요.", tone: "err" } : null,
  );
  const supabase = browserSupabase();

  if (!supabase) {
    return (
      <p className="auth__note">
        <T zh="账号功能还没开通。" ko="계정 기능이 아직 열리지 않았습니다." />
      </p>
    );
  }

  const fail = (code: string | undefined, raw: string) => {
    const known = code ? ERRORS[code] : undefined;
    setMsg(known ? { ...known, tone: "err" } : { zh: raw, ko: raw, tone: "err" });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (mode === "up" && !agree) {
      setMsg({ zh: "请先阅读并同意服务条款和隐私政策。", ko: "이용약관과 개인정보 처리방침에 먼저 동의해 주세요.", tone: "err" });
      return;
    }
    setBusy(true);
    setMsg(null);
    if (mode === "in") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        fail(error.code, error.message);
        setBusy(false);
        return;
      }
    } else {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: `${location.origin}/auth/callback` },
      });
      if (error) {
        fail(error.code, error.message);
        setBusy(false);
        return;
      }
      if (!data.session) {
        // Supabase 에서 "이메일 인증"을 켜 둔 경우: 메일의 링크를 눌러야 로그인된다
        setMsg({
          zh: `确认邮件已发到 ${email}，点邮件里的链接就能完成注册。`,
          ko: `${email} 주소로 인증 메일을 보냈습니다. 메일의 링크를 누르면 가입이 완료됩니다.`,
          tone: "ok",
        });
        setBusy(false);
        return;
      }
    }
    router.replace(next ?? "/account");
    router.refresh();
  };

  const switchTo = (m: Mode) => {
    setMode(m);
    setMsg(null);
  };

  return (
    <form className="auth" onSubmit={submit}>
      <div className="auth__tabs" role="tablist">
        <button type="button" role="tab" aria-selected={mode === "in"} className={mode === "in" ? "on" : ""} onClick={() => switchTo("in")}>
          <T zh="登录" ko="로그인" />
        </button>
        <button type="button" role="tab" aria-selected={mode === "up"} className={mode === "up" ? "on" : ""} onClick={() => switchTo("up")}>
          <T zh="注册" ko="회원가입" />
        </button>
      </div>

      <label className="field">
        <span className="field__label">
          <T zh="邮箱" ko="이메일" />
        </span>
        <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>

      <label className="field">
        <span className="field__label">
          <T zh="密码" ko="비밀번호" />
          {mode === "up" && (
            <em>
              <T zh="至少 8 位" ko="8자 이상" />
            </em>
          )}
        </span>
        <input
          type="password"
          required
          minLength={mode === "up" ? 8 : undefined}
          autoComplete={mode === "up" ? "new-password" : "current-password"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>

      {mode === "up" && (
        <label className="auth__agree">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>
            <T
              zh={
                <>
                  我已阅读并同意<a href={LEGAL[0].href} target="_blank" rel="noreferrer">《服务条款》</a>和
                  <a href={LEGAL[1].href} target="_blank" rel="noreferrer">《隐私政策》</a>
                </>
              }
              ko={
                <>
                  <a href={LEGAL[0].href} target="_blank" rel="noreferrer">이용약관</a>과{" "}
                  <a href={LEGAL[1].href} target="_blank" rel="noreferrer">개인정보 처리방침</a>을 읽고 동의합니다
                </>
              }
            />
          </span>
        </label>
      )}

      {msg && (
        <p className={"auth__msg auth__msg--" + msg.tone} role={msg.tone === "err" ? "alert" : "status"}>
          <T zh={msg.zh} ko={msg.ko} />
        </p>
      )}

      <button className="auth__go" type="submit" disabled={busy}>
        {busy ? "…" : mode === "in" ? "LOGIN →" : "SIGN UP →"}
      </button>

      {mode === "up" && bonus ? (
        <p className="auth__note">
          <T zh={`注册就送 ${bonus} 积分，可以先免费试几次。`} ko={`가입하면 ${bonus} 크레딧을 드립니다. 먼저 무료로 몇 번 써 보세요.`} />
        </p>
      ) : null}
    </form>
  );
}
