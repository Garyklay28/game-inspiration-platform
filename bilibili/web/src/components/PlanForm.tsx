"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { creditsChanged, errorText, type Text } from "@/lib/jobs";
import { browserSupabase } from "@/lib/supabase/client";
import { T } from "./T";

export type GameOption = { id: string; zh: string; ko: string; rank: number | null };
const MAX_IDEA = 200;

type Props = { games: GameOption[]; price: number; credits: number; picked: string | null; firstIdea: string; trendsDate: string };

/** 게임 고르기 + 방향 한 줄 → create_job → 진행 화면으로 */
export function PlanForm({ games, price, credits, picked, firstIdea, trendsDate }: Props) {
  const router = useRouter();
  const [game, setGame] = useState(picked ?? "");
  const [idea, setIdea] = useState(firstIdea.slice(0, MAX_IDEA));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Text | null>(null);
  const short = credits < price;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!game) {
      setMsg({ zh: "请先选一款游戏。", ko: "게임을 먼저 골라 주세요." });
      return;
    }
    setBusy(true);
    setMsg(null);
    const { data, error } = await browserSupabase()!.rpc("create_job", { p_game_id: game, p_idea: idea });
    if (error) {
      setMsg(errorText(error.message));
      setBusy(false);
      return;
    }
    creditsChanged();
    router.push(`/plan/${data}`);
  };

  return (
    <form className="make" onSubmit={submit}>
      <div className="make__row" role="radiogroup" aria-labelledby="make-game">
        <p className="make__step" id="make-game">
          01 · <T zh="选一款游戏" ko="게임 고르기" />
        </p>
        <div className="make__games">
          {games.map((g) => (
            <label key={g.id} className="pick">
              <input type="radio" name="game" value={g.id} checked={game === g.id} onChange={() => setGame(g.id)} />
              <span>
                <T zh={g.zh} ko={g.ko} />
                {g.rank && <small>#{g.rank}</small>}
              </span>
            </label>
          ))}
          <p className="make__note">
            <T
              zh={`# 是 TRENDS 页的排名（数据日期 ${trendsDate}），没有编号的游戏当天没上热门。`}
              ko={`# 는 TRENDS 화면의 순위입니다(데이터 ${trendsDate}). 번호가 없는 게임은 그날 인기 목록에 없었습니다.`}
            />
          </p>
        </div>
      </div>

      <div className="make__row">
        <label className="make__step" htmlFor="make-idea">
          02 · <T zh="想做什么方向？（可不填）" ko="어떤 방향으로 만들까요? (선택)" />
        </label>
        <div className="field">
          <textarea id="make-idea" rows={3} maxLength={MAX_IDEA} value={idea} onChange={(e) => setIdea(e.target.value)} />
          <span className="make__count">
            {idea.length}/{MAX_IDEA}
          </span>
          <p className="make__note">
            <T
              zh="写了就只按这个方向查资料、写策划案，不会换成别的题目。查不到资料会停下，积分全部退回。例：新手怎么配队，1 分钟左右。请不要写个人信息。"
              ko="적으면 그 방향으로만 자료를 찾고 기획안을 씁니다. 다른 주제로 바꾸지 않고, 자료가 없으면 멈추고 크레딧을 모두 돌려드립니다. 예: 초보자 파티 짜기, 1분 정도. 개인정보는 적지 마세요."
            />
          </p>
        </div>
      </div>

      {msg && (
        <p className="auth__msg auth__msg--err" role="alert">
          <T zh={msg.zh} ko={msg.ko} />
        </p>
      )}

      <div className="make__go">
        <button className="go" type="submit" disabled={busy || short}>
          {busy ? "…" : "GENERATE →"}
        </button>
        <p className="make__note">
          {short ? (
            <T zh={`需要 ${price} 积分，你还有 ${credits}。`} ko={`${price} 크레딧이 필요합니다. 지금 ${credits} 있습니다.`} />
          ) : (
            <T
              zh={`现在扣 ${price} 积分，没写成会全部退回。批准后写分镜时再扣积分。`}
              ko={`지금 ${price} 크레딧이 차감되고, 완성하지 못하면 모두 돌려드립니다. 콘티 크레딧은 승인할 때 따로 차감됩니다.`}
            />
          )}
        </p>
      </div>
    </form>
  );
}
