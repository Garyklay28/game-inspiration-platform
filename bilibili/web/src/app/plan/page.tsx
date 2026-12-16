import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Decode } from "@/components/Decode";
import { PlanForm, type GameOption } from "@/components/PlanForm";
import { T } from "@/components/T";
import { serverSupabase } from "@/lib/supabase/server";
import { dataDate, getTrends } from "@/lib/trends";

export const metadata: Metadata = {
  title: "生成策划案 | CUTSCENE BILIBILI",
  description: "选一款游戏，让 AI 智能体写 B站视频策划案，批准后再写分镜。",
};

export default async function PlanPage({ searchParams }: { searchParams: Promise<{ game?: string; idea?: string | string[] }> }) {
  const { game, idea } = await searchParams;
  const supabase = await serverSupabase();
  if (!supabase) redirect("/login");
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login");

  const [{ data: profile }, { data: price }, { data: rows }, trends] = await Promise.all([
    supabase.from("profiles").select("credits").eq("id", data.claims.sub).maybeSingle(),
    supabase.from("pricing").select("credits").eq("kind", "plan").maybeSingle(),
    supabase.from("games").select("id, zh, ko"),
    getTrends(),
  ]);
  const rank = new Map(trends.games.map((g, i) => [g.id, i + 1]));
  const games: GameOption[] = (rows ?? [])
    .map((g) => ({ ...g, rank: rank.get(g.id) ?? null }))
    .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999) || a.zh.localeCompare(b.zh, "zh"));

  return (
    <main className="page page--narrow">
      <header className="page-head">
        <p className="page-head__kicker">/ BILIBILI · GENERATE</p>
        <Decode as="h1" className="page-head__title" text="PLAN" stagger={0.06} />
        <p className="page-head__meta">
          <T
            zh="AI 智能体先看 B站数据、查游戏资料，写出策划案；你点「批准」后才会写分镜。"
            ko="AI 에이전트가 빌리빌리 데이터와 게임 자료를 먼저 살펴본 뒤 기획안을 씁니다. 「승인」을 눌러야 콘티를 만듭니다."
          />
        </p>
      </header>
      <PlanForm
        games={games}
        price={price?.credits ?? 10}
        credits={profile?.credits ?? 0}
        picked={games.some((g) => g.id === game) ? game! : null}
        firstIdea={typeof idea === "string" ? idea : ""}
        trendsDate={dataDate(trends)}
      />
    </main>
  );
}
