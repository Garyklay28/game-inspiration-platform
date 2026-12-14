import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { FilmRoom } from "@/components/FilmRoom";
import { T } from "@/components/T";
import { FILM_COLUMNS, type Film } from "@/lib/films";
import { serverSupabase } from "@/lib/supabase/server";
import "./film.css";

export const metadata: Metadata = {
  title: "自动成片 | CUTSCENE BILIBILI",
  robots: { index: false },
};

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
type Row = { id: string; status: string; title: string | null; shot: unknown; games: { zh: string; ko: string } | null };

export default async function FilmPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const supabase = await serverSupabase();
  if (!supabase) redirect("/login");
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login");

  const [{ data: row }, { data: films }, { data: s }, { data: prices }] = await Promise.all([
    supabase.from("jobs").select("id, status, title:plan->titles->>0, shot:plan->shots->0, games(zh, ko)").eq("id", id).maybeSingle(), // 남의 작업은 RLS 로 안 보인다 → 404
    supabase.from("films").select(FILM_COLUMNS).eq("job_id", id).order("created_at", { ascending: false }).limit(20),
    supabase.from("app_settings").select("worker_seen_at").eq("id", 1).maybeSingle(),
    supabase.from("pricing").select("kind, credits").in("kind", ["film", "film_voice"]),
  ]);
  const job = row as unknown as Row | null;
  const price = (kind: string) => prices?.find((p) => p.kind === kind)?.credits;
  if (!job || !films || price("film") === undefined) notFound();
  if (job.status !== "done" || !job.shot) redirect(`/plan/${id}`); // 分镜 까지 끝난 작업만

  return (
    <main className="page page--narrow">
      <header className="page-head job__head">
        <p className="page-head__kicker">/ BILIBILI · FILM</p>
        <h1>
          <T zh={job.games?.zh} ko={job.games?.ko} />
        </h1>
        {job.title && <p className="page-head__meta">“{job.title}”</p>}
      </header>
      <FilmRoom
        jobId={id}
        title={job.title ?? "CUTSCENE"}
        first={films as unknown as Film[]}
        seen={s?.worker_seen_at ?? null}
        prices={{ film: price("film")!, voice: price("film_voice") ?? price("film")! }}
      />
    </main>
  );
}
