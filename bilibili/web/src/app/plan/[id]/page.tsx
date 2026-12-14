import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { JobView } from "@/components/JobView";
import { T } from "@/components/T";
import { JOB_COLUMNS, type Job } from "@/lib/jobs";
import { serverSupabase } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "策划案 | CUTSCENE BILIBILI",
  robots: { index: false },
};

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const supabase = await serverSupabase();
  if (!supabase) redirect("/login");
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login");

  const [{ data: row }, { data: s }, { data: prices }] = await Promise.all([
    supabase.from("jobs").select(JOB_COLUMNS).eq("id", id).maybeSingle(), // 남의 작업은 RLS 로 안 보인다 → 404
    supabase.from("app_settings").select("worker_seen_at").eq("id", 1).maybeSingle(),
    supabase.from("pricing").select("kind, credits").in("kind", ["storyboard", "film"]),
  ]);
  if (!row) notFound();
  const job = row as unknown as Job;
  const price = (kind: string) => prices?.find((p) => p.kind === kind)?.credits as number | undefined;

  return (
    <main className="page page--narrow">
      <header className="page-head job__head">
        <p className="page-head__kicker">/ BILIBILI · PLAN</p>
        <h1>
          <T zh={job.games?.zh ?? job.game_id} ko={job.games?.ko ?? job.game_id} />
        </h1>
        {job.idea && <p className="page-head__meta">“{job.idea}”</p>}
      </header>
      <JobView first={job} seen={s?.worker_seen_at ?? null} storyboardPrice={price("storyboard") ?? 5} filmPrice={price("film") ?? null} />
    </main>
  );
}
