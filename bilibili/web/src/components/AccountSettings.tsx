"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { browserSupabase } from "@/lib/supabase/client";
import { T } from "./T";

type Msg = { zh: string; ko: string; tone: "err" | "ok" } | null;

/** 탈퇴 확인 말: 중국어·한국어 어느 쪽이든 (013_delete_account.sql 과 같아야 한다) */
const WORDS = ["注销", "탈퇴"];

const PW_ERRORS: Record<string, { zh: string; ko: string }> = {
  invalid_credentials: { zh: "现在的密码不对。", ko: "현재 비밀번호가 맞지 않습니다." },
  same_password: { zh: "新密码和现在的一样，请换一个。", ko: "새 비밀번호가 현재 비밀번호와 같습니다. 다른 비밀번호를 입력해 주세요." },
  weak_password: { zh: "新密码太简单了，请用至少 8 位、同时有字母和数字的密码。", ko: "새 비밀번호가 너무 단순합니다. 8자 이상, 영문과 숫자를 섞어 주세요." },
  over_request_rate_limit: { zh: "操作太频繁，请稍后再试。", ko: "요청이 너무 잦습니다. 잠시 후 다시 시도해 주세요." },
};

function Note({ msg }: { msg: Msg }) {
  if (!msg) return null;
  return (
    <p className={"auth__msg auth__msg--" + msg.tone} role={msg.tone === "err" ? "alert" : "status"}>
      <T zh={msg.zh} ko={msg.ko} />
    </p>
  );
}

/** 비밀번호 바꾸기: 지금 비밀번호를 먼저 확인한 뒤 바꾼다 */
function Password({ email }: { email: string }) {
  const [now, setNow] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const supabase = browserSupabase();
    if (!supabase) return;
    if (next !== again) {
      setMsg({ zh: "两次输入的新密码不一样。", ko: "새 비밀번호가 서로 일치하지 않습니다.", tone: "err" });
      return;
    }
    setBusy(true);
    setMsg(null);
    const fail = (code: string | undefined, raw: string) => {
      const known = code ? PW_ERRORS[code] : undefined;
      setMsg(known ? { ...known, tone: "err" } : { zh: raw, ko: raw, tone: "err" });
    };
    const check = await supabase.auth.signInWithPassword({ email, password: now });
    if (check.error) {
      fail(check.error.code, check.error.message);
    } else {
      const { error } = await supabase.auth.updateUser({ password: next });
      if (error) fail(error.code, error.message);
      else {
        setNow("");
        setNext("");
        setAgain("");
        setMsg({ zh: "密码改好了。下次请用新密码登录。", ko: "비밀번호를 변경했습니다. 다음부터는 새 비밀번호로 로그인해 주세요.", tone: "ok" });
      }
    }
    setBusy(false);
  };

  return (
    <form className="auth set__box" onSubmit={submit}>
      <h3 className="acct__label">
        <T zh="修改密码" ko="비밀번호 변경" />
      </h3>
      <label className="field">
        <span className="field__label">
          <T zh="现在的密码" ko="현재 비밀번호" />
        </span>
        <input type="password" required autoComplete="current-password" value={now} onChange={(e) => setNow(e.target.value)} />
      </label>
      <label className="field">
        <span className="field__label">
          <T zh="新密码" ko="새 비밀번호" />
          <em>
            <T zh="至少 8 位" ko="8자 이상" />
          </em>
        </span>
        <input type="password" required minLength={8} autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
      </label>
      <label className="field">
        <span className="field__label">
          <T zh="再输一次新密码" ko="새 비밀번호 확인" />
        </span>
        <input type="password" required minLength={8} autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
      </label>
      <Note msg={msg} />
      <button className="auth__go" type="submit" disabled={busy}>
        {busy ? "…" : <T zh="修改密码" ko="비밀번호 변경" />}
      </button>
    </form>
  );
}

/** 회원 탈퇴: 무엇이 지워지고 무엇이 남는지 보여 주고, 확인 말을 적어야 누를 수 있다 */
function Leave({ credits, member }: { credits: number; member: boolean }) {
  const router = useRouter();
  const [word, setWord] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const ok = WORDS.includes(word.trim());

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const supabase = browserSupabase();
    if (!supabase || !ok) return;
    setBusy(true);
    setMsg(null);
    const { error } = await supabase.rpc("delete_my_account", { p_confirm: word.trim() });
    if (error) {
      setBusy(false);
      if (error.message.includes("busy"))
        setMsg({ zh: "你有正在生成的策划案或成片，等它做完再注销。", ko: "만드는 중인 기획안이나 영상이 있습니다. 끝난 뒤에 탈퇴해 주세요.", tone: "err" });
      else setMsg({ zh: "没能注销，请刷新页面再试。", ko: "탈퇴하지 못했습니다. 새로고침한 뒤 다시 시도해 주세요.", tone: "err" });
      return;
    }
    await supabase.auth.signOut({ scope: "local" }); // 서버 쪽 로그인 기록은 이미 지워졌다
    router.replace("/login?bye=1");
    router.refresh();
  };

  return (
    <details className="set__box set__leave">
      <summary className="acct__label">
        <T zh="注销账号" ko="회원 탈퇴" />
      </summary>
      <form className="auth" onSubmit={submit}>
        <ul className="set__list">
          <li>
            <T zh="立刻删除：登录邮箱和密码。你的成片文件也会随后删除。" ko="바로 삭제됩니다: 로그인 이메일과 비밀번호. 만든 영상 파일도 곧이어 삭제됩니다." />
          </li>
          <li>
            <T
              zh={`作废：剩下的 ${credits} 积分${member ? "和会员" : ""}，不能退回。`}
              ko={`사라집니다: 남은 ${credits} 크레딧${member ? "과 멤버십" : ""}. 돌려받을 수 없습니다.`}
            />
          </li>
          <li>
            <T
              zh="留下：生成记录、模拟支付和评价会留作统计，但不再和任何人关联，谁也看不出是你的。"
              ko="남습니다: 생성 기록·가상 결제·평가는 통계용으로 보관되지만, 누구의 것인지는 알 수 없게 됩니다."
            />
          </li>
          <li>
            <T zh="注销后不能恢复。用同一个邮箱可以重新注册，但看不到以前的记录。" ko="탈퇴하면 되돌릴 수 없습니다. 같은 이메일로 다시 가입할 수 있지만 예전 기록은 보이지 않습니다." />
          </li>
        </ul>
        <label className="field">
          <span className="field__label">
            <T zh="确认请输入「注销」" ko="확인을 위해 「탈퇴」를 입력해 주세요" />
          </span>
          <input type="text" autoComplete="off" value={word} onChange={(e) => setWord(e.target.value)} />
        </label>
        <Note msg={msg} />
        <button className="auth__go set__danger" type="submit" disabled={!ok || busy}>
          {busy ? "…" : <T zh="注销账号" ko="탈퇴하기" />}
        </button>
      </form>
    </details>
  );
}

/** 계정 페이지 맨 아래 「账号设置」: 비밀번호 바꾸기 + 회원 탈퇴 (이용약관 제6조 「설정 메뉴」) */
export function AccountSettings({ email, credits, member }: { email: string; credits: number; member: boolean }) {
  return (
    <section className="ledger" id="settings">
      <h2 className="ledger__title">
        <T zh="账号设置" ko="계정 설정" />
      </h2>
      <div className="set">
        <Password email={email} />
        <Leave credits={credits} member={member} />
      </div>
    </section>
  );
}
