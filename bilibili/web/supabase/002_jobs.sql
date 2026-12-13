-- CUTSCENE B站 사이트 전용 Supabase 스키마 ② 작업(기획안 생성)
--
-- 적용: 001_accounts.sql 다음에, SQL Editor 에 이 파일 전체를 붙여 넣고 Run. 다시 돌려도 안전하다.
-- 테스트: 002_jobs.test.mjs (네트워크 없이 로컬 PGlite 로 실행)
--
-- 흐름: 사이트 create_job → [queued] → 작업자(Mac) claim_job → [running] → finish_run → [awaiting]
--       → 창작자 decide_job: 批准(분镜 5 크레딧) / 打回 / 放弃 → 批准·打回 은 다시 [queued] → … → [done]
--
-- 크레딧과 상태는 전부 이 파일의 함수가 바꾼다. 브라우저는 자기 작업을 "읽기"만 할 수 있고,
-- 작업자 함수(claim_job·job_beat·finish_run)는 secret key(service_role)로만 부를 수 있다.

-- ── 설정 ────────────────────────────────────────────────
-- 하루 Claude 비용 상한(달러). 넘으면 새 작업을 받지 않고, 기다리던 작업은 다음 날(중국 시간 0시) 이어서 한다.
alter table public.app_settings add column if not exists daily_cost_limit_usd numeric not null default 5;
-- 아직 끝나지 않은 작업 하나가 쓸 것으로 보는 비용 (실측 0.5~1.03 달러)
alter table public.app_settings add column if not exists job_cost_estimate_usd numeric not null default 0.8;
-- 작업자가 마지막으로 신호를 보낸 시각 → 사이트가 "생성 서버가 꺼져 있음"을 알려 준다
alter table public.app_settings add column if not exists worker_seen_at timestamptz;

-- 고를 수 있는 게임 (에이전트의 data/alias_dictionary.json 과 같은 id). 목록에 없는 글자는 작업으로 만들 수 없다.
create table if not exists public.games (
  id     text primary key,
  zh     text not null,
  ko     text not null,
  en     text not null,
  active boolean not null default true
);
insert into public.games (id, zh, ko, en) values
  ('genshin_impact', '原神', '원신', 'Genshin Impact'),
  ('honkai_star_rail', '崩坏：星穹铁道', '붕괴: 스타레일', 'Honkai: Star Rail'),
  ('zenless_zone_zero', '绝区零', '젠레스 존 제로', 'Zenless Zone Zero'),
  ('wuthering_waves', '鸣潮', '명조: 워더링 웨이브', 'Wuthering Waves'),
  ('arknights', '明日方舟', '명일방주', 'Arknights'),
  ('minecraft', '我的世界', '마인크래프트', 'Minecraft'),
  ('league_of_legends', '英雄联盟', '리그 오브 레전드', 'League of Legends'),
  ('honor_of_kings', '王者荣耀', '왕자영요', 'Honor of Kings'),
  ('black_myth_wukong', '黑神话：悟空', '검은 신화: 오공', 'Black Myth: Wukong'),
  ('naraka_bladepoint', '永劫无间', '나라카: 블레이드포인트', 'Naraka: Bladepoint'),
  ('valorant', '无畏契约', '발로란트', 'VALORANT'),
  ('delta_force', '三角洲行动', '델타포스', 'Delta Force'),
  ('identity_v', '第五人格', '제5인격', 'Identity V'),
  ('eggy_party', '蛋仔派对', '에그파티', 'Eggy Party'),
  ('game_for_peace', '和平精英', '화평정영', 'Game for Peace'),
  ('arknights_endfield', '明日方舟：终末地', '명일방주: 엔드필드', 'Arknights: Endfield'),
  ('gta6', '侠盗猎车手6', 'GTA 6', 'Grand Theft Auto VI'),
  ('phantom_blade_zero', '影之刃零', '팬텀 블레이드 제로', 'Phantom Blade Zero')
on conflict (id) do update set zh = excluded.zh, ko = excluded.ko, en = excluded.en;

-- ── 표 ──────────────────────────────────────────────────
create table if not exists public.jobs (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references public.profiles (id) on delete cascade,
  game_id            text not null references public.games (id),
  idea               text not null default '' check (char_length(idea) <= 200),
  status             text not null default 'queued'
                     check (status in ('queued', 'running', 'awaiting', 'done', 'stopped', 'failed', 'cancelled')),
  progress           jsonb not null default '[]',  -- 지금 실행에서 지나온 단계 ["collect","score",…]
  plan               jsonb,                        -- 기획안 (批准 뒤에는 shots 포함)
  review             jsonb,                        -- {review_id, digest, can_approve, can_rewrite, scores, problems, …}
  decision           jsonb,                        -- {review_id, digest, action, comment, decided_at}
  plan_credits       int not null default 0,       -- 이 작업이 낸 기획안 크레딧 (환불하면 0)
  storyboard_credits int not null default 0,
  error              text,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  finished_at        timestamptz
);
create index if not exists jobs_user_idx on public.jobs (user_id, created_at desc);
create index if not exists jobs_queue_idx on public.jobs (updated_at) where status in ('queued', 'running');

-- 작업자가 한 번 돌 때마다 한 줄 (비용 집계용. 사용자에게 보이지 않는다)
create table if not exists public.job_runs (
  id           bigint generated always as identity primary key,
  job_id       uuid references public.jobs (id) on delete set null,
  started_at   timestamptz not null default now(),
  heartbeat_at timestamptz not null default now(),
  finished_at  timestamptz,
  run_id       text,                                -- 에이전트 실행 번호 = Mac 의 outputs/pending/<run_id>.json
  cost_usd     numeric not null default 0,
  error        text
);
create index if not exists job_runs_job_idx on public.job_runs (job_id, id desc);
create index if not exists job_runs_day_idx on public.job_runs (started_at);

-- ── 안쪽 함수 (밖에서 부를 수 없음) ─────────────────────
create or replace function public.move_credits(p_user uuid, p_delta int, p_reason text, p_job uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  bal int;
begin
  if p_delta = 0 then return; end if;
  update public.profiles set credits = credits + p_delta
   where id = p_user and credits + p_delta >= 0 returning credits into bal;
  if bal is null then raise exception 'insufficient_credits'; end if;
  insert into public.credit_ledger (user_id, delta, balance_after, reason, job_id) values (p_user, p_delta, bal, p_reason, p_job);
end;
$$;

-- 오늘(중국 시간) 쓴 Claude 비용
create or replace function public.cost_today()
returns numeric language sql stable security definer set search_path = '' as $$
  select coalesce(sum(r.cost_usd), 0) from public.job_runs r
   where r.started_at >= date_trunc('day', now() at time zone 'Asia/Shanghai') at time zone 'Asia/Shanghai';
$$;

-- 실패 처리 + 환불. 分镜 만 실패했으면 기획안은 남기고 다시 批准 할 수 있게 되돌린다.
create or replace function public.fail_job(p_job uuid, p_error text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  j public.jobs;
begin
  select * into j from public.jobs where id = p_job for update;
  if j.decision ->> 'action' = 'approve' then
    perform public.move_credits(j.user_id, j.storyboard_credits, 'refund', j.id);
    update public.jobs set status = 'awaiting', storyboard_credits = 0, error = 'storyboard_failed', updated_at = now() where id = j.id;
  else
    perform public.move_credits(j.user_id, j.plan_credits, 'refund', j.id);
    update public.jobs set status = 'failed', plan_credits = 0, error = p_error, updated_at = now(), finished_at = now() where id = j.id;
  end if;
end;
$$;

-- ── 창작자가 부르는 함수 ────────────────────────────────
create or replace function public.create_job(p_game_id text, p_idea text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid    uuid := (select auth.uid());
  s      public.app_settings;
  price  int;
  active int;
  idea   text := btrim(coalesce(p_idea, ''));
  jid    uuid;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  perform 1 from public.profiles p where p.id = uid for update;  -- 두 번 눌러도 한 번씩 차례로
  if not found then raise exception 'not_signed_in'; end if;
  select * into s from public.app_settings where id = 1;
  if s.generation_stopped then raise exception 'generation_stopped'; end if;
  if char_length(idea) > 200 then raise exception 'idea_too_long'; end if;
  if not exists (select 1 from public.games g where g.id = p_game_id and g.active) then raise exception 'unknown_game'; end if;
  if exists (select 1 from public.jobs j where j.user_id = uid and j.status in ('queued', 'running')) then
    raise exception 'job_in_progress';
  end if;
  select count(*) into active from public.jobs j where j.status in ('queued', 'running');
  if public.cost_today() + (active + 1) * s.job_cost_estimate_usd > s.daily_cost_limit_usd then
    raise exception 'daily_limit';
  end if;

  select p.credits into price from public.pricing p where p.kind = 'plan';
  insert into public.jobs (user_id, game_id, idea, plan_credits) values (uid, p_game_id, idea, price) returning id into jid;
  perform public.move_credits(uid, -price, 'job', jid);
  return jid;
end;
$$;

-- 아직 시작하지 않은 작업만 취소할 수 있다 (전액 환불)
create or replace function public.cancel_job(p_job_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  j public.jobs;
begin
  select * into j from public.jobs where id = p_job_id and user_id = (select auth.uid()) for update;
  if not found then raise exception 'not_found'; end if;
  if j.status <> 'queued' or j.decision is not null then raise exception 'already_started'; end if;
  perform public.move_credits(j.user_id, j.plan_credits, 'refund', j.id);
  update public.jobs set status = 'cancelled', plan_credits = 0, updated_at = now(), finished_at = now() where id = j.id;
end;
$$;

-- 批准 / 打回(의견 필수) / 放弃. p_review_id: 화면에서 본 바로 그 원고에 대한 답만 받는다.
create or replace function public.decide_job(p_job_id uuid, p_review_id text, p_action text, p_comment text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare
  j     public.jobs;
  price int;
  note  text := btrim(coalesce(p_comment, ''));
begin
  select * into j from public.jobs where id = p_job_id and user_id = (select auth.uid()) for update;
  if not found then raise exception 'not_found'; end if;
  if j.status <> 'awaiting' or j.review ->> 'review_id' is distinct from p_review_id then raise exception 'stale_review'; end if;
  if char_length(note) > 500 then raise exception 'comment_too_long'; end if;

  if p_action = 'approve' then
    if not coalesce((j.review ->> 'can_approve')::boolean, false) then raise exception 'cannot_approve'; end if;
    select p.credits into price from public.pricing p where p.kind = 'storyboard';
    perform public.move_credits(j.user_id, -price, 'job', j.id);
  elsif p_action = 'rewrite' then
    if not coalesce((j.review ->> 'can_rewrite')::boolean, false) then raise exception 'cannot_rewrite'; end if;
    if note = '' then raise exception 'comment_required'; end if;
  elsif p_action = 'stop' then
    -- 기계 검사를 끝내 통과하지 못한 원고는 쓸 수 없으니 돌려준다
    if not coalesce((j.review ->> 'can_approve')::boolean, false) then
      perform public.move_credits(j.user_id, j.plan_credits, 'refund', j.id);
      update public.jobs set plan_credits = 0 where id = j.id;
    end if;
    update public.jobs set status = 'stopped', updated_at = now(), finished_at = now() where id = j.id;
    return;
  else
    raise exception 'unknown_action';
  end if;

  update public.jobs set status = 'queued', progress = '[]', error = null, updated_at = now(),
         storyboard_credits = case when p_action = 'approve' then price else storyboard_credits end,
         decision = jsonb_build_object('review_id', p_review_id, 'digest', j.review ->> 'digest', 'action', p_action,
                                       'comment', note, 'decided_at', now())
   where id = j.id;
end;
$$;

-- ── 작업자(Mac)가 부르는 함수 ───────────────────────────
-- 다음 작업 하나를 가져간다. 없거나, 멈춤 스위치가 켜졌거나, 오늘 상한에 닿았으면 null.
create or replace function public.claim_job()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  s    public.app_settings;
  j    public.jobs;
  dead uuid;
  prev text;
  rid  bigint;
begin
  update public.app_settings set worker_seen_at = now() where id = 1 returning * into s;

  -- 작업 도중에 꺼진 작업자가 남긴 것: 실패 처리하고 돌려준다
  for dead in
    update public.job_runs set finished_at = now(), error = 'worker_lost'
     where finished_at is null and heartbeat_at < now() - interval '3 minutes' returning job_id
  loop
    perform public.fail_job(x.id, 'worker_lost') from public.jobs x where x.id = dead and x.status = 'running';
  end loop;

  if s.generation_stopped or public.cost_today() >= s.daily_cost_limit_usd then return null; end if;

  select * into j from public.jobs where status = 'queued' order by updated_at limit 1 for update skip locked;
  if not found then return null; end if;
  select r.run_id into prev from public.job_runs r where r.job_id = j.id and r.run_id is not null order by r.id desc limit 1;
  update public.jobs set status = 'running', progress = '[]', error = null, updated_at = now() where id = j.id;
  insert into public.job_runs (job_id) values (j.id) returning id into rid;
  return jsonb_build_object('run', rid, 'job_id', j.id, 'game_id', j.game_id, 'idea', j.idea, 'decision', j.decision, 'run_id', prev);
end;
$$;

-- 실행 중 신호: 지나온 단계와 지금까지의 비용. 이미 끝난 것으로 처리된 실행이면 false.
create or replace function public.job_beat(p_run bigint, p_progress jsonb, p_cost numeric)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  jid uuid;
begin
  update public.app_settings set worker_seen_at = now() where id = 1;
  update public.job_runs set heartbeat_at = now(), cost_usd = greatest(cost_usd, coalesce(p_cost, 0))
   where id = p_run and finished_at is null returning job_id into jid;
  if jid is null then return false; end if;
  update public.jobs set progress = coalesce(p_progress, progress), updated_at = now() where id = jid and status = 'running';
  return true;
end;
$$;

-- 실행 끝: awaiting(기획안 다 씀) / done(分镜 까지) / failed(환불)
create or replace function public.finish_run(p_run bigint, p_outcome text, p_plan jsonb default null, p_review jsonb default null,
                                             p_error text default null, p_cost numeric default 0, p_run_id text default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  jid uuid;
begin
  if p_outcome not in ('awaiting', 'done', 'failed') then raise exception 'unknown_outcome'; end if;
  update public.job_runs set finished_at = now(), heartbeat_at = now(), cost_usd = greatest(cost_usd, coalesce(p_cost, 0)),
         run_id = coalesce(p_run_id, run_id), error = p_error
   where id = p_run and finished_at is null returning job_id into jid;
  if jid is null then return false; end if;
  if p_outcome = 'failed' then
    perform public.fail_job(jid, coalesce(p_error, 'failed'));
  else
    update public.jobs set status = p_outcome, plan = coalesce(p_plan, plan), review = coalesce(p_review, review), updated_at = now(),
           decision = case when p_outcome = 'awaiting' then null else decision end,
           finished_at = case when p_outcome = 'done' then now() end
     where id = jid;
  end if;
  return true;
end;
$$;

-- ── 권한 ────────────────────────────────────────────────
alter table public.games    enable row level security;
alter table public.jobs     enable row level security;
alter table public.job_runs enable row level security;

revoke all on public.games, public.jobs, public.job_runs from anon, authenticated;
grant select on public.games, public.jobs to authenticated;

drop policy if exists "read games" on public.games;
create policy "read games" on public.games for select to authenticated using (active);

drop policy if exists "own jobs" on public.jobs;
create policy "own jobs" on public.jobs for select to authenticated
  using ((select auth.uid()) = user_id);

revoke execute on function
  public.move_credits(uuid, int, text, uuid), public.cost_today(), public.fail_job(uuid, text),
  public.create_job(text, text), public.cancel_job(uuid), public.decide_job(uuid, text, text, text),
  public.claim_job(), public.job_beat(bigint, jsonb, numeric),
  public.finish_run(bigint, text, jsonb, jsonb, text, numeric, text)
  from public, anon, authenticated, service_role;
grant execute on function public.create_job(text, text), public.cancel_job(uuid), public.decide_job(uuid, text, text, text) to authenticated;
grant execute on function public.claim_job(), public.job_beat(bigint, jsonb, numeric),
  public.finish_run(bigint, text, jsonb, jsonb, text, numeric, text) to service_role;
