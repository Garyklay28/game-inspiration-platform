"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { browserSupabase } from "@/lib/supabase/client";
import type { Pair } from "@/lib/support";
import { EXPERIENCE, LIKERT, OPEN } from "@/lib/survey";
import { T } from "./T";

/** 018_survey.sql 의 오류 코드 → 보일 말 */
const ERR: Record<string, Pair> = {
  too_few: { zh: "评分题（03–09）至少选 3 题。没用过的功能可以不选。", ko: "점수 문항(03–09)은 3개 이상 골라 주세요. 써 보지 않은 기능은 비워 두어도 됩니다." },
  too_many: { zh: "提交得太频繁了，请过一会儿再试。", ko: "너무 자주 보냈습니다. 잠시 뒤 다시 보내 주세요." },
  too_long: { zh: "游戏名最多 80 字，每个回答最多 2000 字。", ko: "게임 이름은 80자, 답변은 각각 2000자까지입니다." },
  bad_nps: { zh: "推荐分只能选 0 到 10。", ko: "추천 점수는 0부터 10까지만 고를 수 있습니다." },
};
const FAILED: Pair = { zh: "没有提交成功，请稍后再试。", ko: "보내지 못했습니다. 잠시 뒤 다시 시도해 주세요." };

const num = (n: number) => String(n).padStart(2, "0");

/** 1~5 또는 0~10 고르기. 같은 것을 다시 누르면 지운다 (안 써 본 기능은 비워 둘 수 있게) */
function Scale({ name, from, to, value, set }: { name: string; from: number; to: number; value: number | undefined; set: (v: number | undefined) => void }) {
  return (
    <div className={"svy__scale" + (to - from > 5 ? " svy__scale--11" : "")}>
      {Array.from({ length: to - from + 1 }, (_, i) => from + i).map((n) => (
        <label key={n} className="pick">
          <input type="radio" name={name} value={n} checked={value === n} onChange={() => set(n)} onClick={() => value === n && set(undefined)} />
          <span>{n}</span>
        </label>
      ))}
    </div>
  );
}

/** 로그인하지 않아도 낼 수 있는 설문. 로그인했으면 Supabase 가 계정을 함께 보낸다 */
export function SurveyForm({ signedIn }: { signedIn: boolean }) {
  const [exp, setExp] = useState("");
  const [game, setGame] = useState("");
  const [scores, setScores] = useState<Record<string, number | undefined>>({});
  const [nps, setNps] = useState<number | undefined>();
  const [open, setOpen] = useState({ good: "", bad: "", wish: "" });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Pair | null>(null);
  const [sent, setSent] = useState(false);

  const picked = Object.values(scores).filter((v) => v !== undefined).length;

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (picked < 3) return setMsg(ERR.too_few);
    setBusy(true);
    setMsg(null);
    const { error } = await browserSupabase()!.rpc("submit_survey", {
      p_lang: document.documentElement.dataset.lang === "ko" ? "ko" : "zh",
      p_experience: exp,
      p_game: game,
      p_scores: Object.fromEntries(Object.entries(scores).filter(([, v]) => v !== undefined)),
      p_nps: nps ?? null,
      p_good: open.good,
      p_bad: open.bad,
      p_wish: open.wish,
    });
    setBusy(false);
    if (error) {
      const code = Object.keys(ERR).find((k) => error.message.includes(k));
      return setMsg(code ? ERR[code] : FAILED);
    }
    setSent(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (sent) {
    return (
      <div className="svy__done">
        <p className="svy__thanks">
          <T zh="谢谢！回答已经保存。" ko="고맙습니다! 답변을 저장했습니다." />
        </p>
        <p className="note">
          <T zh="我们会把大家的意见整理进下一轮修改。想说得更具体，或者需要我们回复，可以去咨询板。" ko="모인 의견은 다음 수정에 반영합니다. 더 자세히 말하고 싶거나 답변이 필요하면 문의 게시판에 남겨 주세요." />
        </p>
        <div className="svy__acts">
          <Link href="/" className="go">
            <T zh="回首页 →" ko="홈으로 →" />
          </Link>
          <Link href="/support#board" className="go go--line">
            <T zh="去咨询板" ko="문의 게시판으로" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form className="svy" onSubmit={send}>
      <fieldset className="svy__q">
        <legend>
          <b>01</b>
          <T zh="你在 B站发过游戏视频吗？" ko="빌리빌리에 게임 영상을 올려 본 적이 있나요?" />
        </legend>
        <div className="sup__picks">
          {EXPERIENCE.map((x) => (
            <label key={x.id} className="pick">
              <input type="radio" name="experience" value={x.id} checked={exp === x.id} onChange={() => setExp(x.id)} />
              <span>
                <T zh={x.zh} ko={x.ko} />
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <label className="svy__q field">
        <span className="svy__legend">
          <b>02</b>
          <T zh="你用哪款游戏试的？" ko="어떤 게임으로 써 보셨나요?" />
          <em>{game.length}/80</em>
        </span>
        <input type="text" value={game} onChange={(e) => setGame(e.target.value)} maxLength={80} />
      </label>

      <div className="svy__group">
        <p className="svy__rule">
          <T
            zh="03–09：从 1（完全不同意）到 5（非常同意）。没用过的功能可以不选，至少选 3 题；再点一次可以取消。"
            ko="03–09: 1(전혀 아니다)부터 5(매우 그렇다)까지 고릅니다. 써 보지 않은 기능은 비워 두어도 되고, 3개 이상 골라 주세요. 한 번 더 누르면 지워집니다."
          />
        </p>
        {LIKERT.map((q, i) => (
          <fieldset key={q.id} className="svy__q svy__q--row">
            <legend>
              <b>{num(i + 3)}</b>
              <T zh={q.zh} ko={q.ko} />
            </legend>
            <Scale name={`q_${q.id}`} from={1} to={5} value={scores[q.id]} set={(v) => setScores((s) => ({ ...s, [q.id]: v }))} />
          </fieldset>
        ))}
      </div>

      <fieldset className="svy__q">
        <legend>
          <b>10</b>
          <T zh="你会把 CUTSCENE 推荐给其他做游戏视频的 UP主 吗？" ko="CUTSCENE을 다른 게임 영상 크리에이터에게 추천하시겠어요?" />
        </legend>
        <Scale name="nps" from={0} to={10} value={nps} set={setNps} />
        <p className="svy__ends">
          <span>
            <T zh="0 完全不会" ko="0 추천하지 않는다" />
          </span>
          <span>
            <T zh="10 一定会" ko="10 꼭 추천한다" />
          </span>
        </p>
      </fieldset>

      {OPEN.map((q, i) => (
        <label key={q.id} className="svy__q field">
          <span className="svy__legend">
            <b>{num(i + 11)}</b>
            <T zh={q.zh} ko={q.ko} />
            <em>{open[q.id].length}/2000</em>
          </span>
          <textarea rows={3} value={open[q.id]} onChange={(e) => setOpen((o) => ({ ...o, [q.id]: e.target.value }))} maxLength={2000} />
        </label>
      ))}

      <p className="sup__hint">
        {signedIn ? (
          <T
            zh="你已经登录，回答会和账号编号一起保存。团队只看到 U001 这样的编号，看不到邮箱。"
            ko="로그인한 상태라 답변이 계정 번호와 함께 저장됩니다. 팀에는 U001 같은 번호만 보이고 이메일은 보이지 않습니다."
          />
        ) : (
          <T zh="不用登录，也不会记录你是谁。" ko="로그인하지 않아도 되며, 누가 냈는지는 남기지 않습니다." />
        )}
      </p>
      {msg && (
        <p className="auth__msg auth__msg--err" role="status">
          <T zh={msg.zh} ko={msg.ko} />
        </p>
      )}
      <div>
        <button type="submit" className="go" disabled={busy}>
          {busy ? <T zh="提交中…" ko="보내는 중…" /> : <T zh={`提交问卷（已评 ${picked}/7）→`} ko={`설문 보내기 (점수 ${picked}/7) →`} />}
        </button>
      </div>
    </form>
  );
}
