-- CUTSCENE B站 사이트 전용 Supabase 스키마 ④ 자동 영상(自动成片)
--
-- 적용: 003_research.sql 다음에, SQL Editor 에 이 파일 전체를 붙여 넣고 Run. 다시 돌려도 안전하다.
-- 테스트: 004_films.test.mjs (네트워크 없이 로컬 PGlite 로 실행)
--
-- 흐름: 분镜 까지 끝난 작업(done) → create_film → [queued] → 작업자(Mac) claim_film → [running] → finish_film → [done] / [failed]
--       영상 파일은 비공개 버킷 films/<user_id>/<film_id>/film.mp4 에 두고, 만든 사람만 본다. 보관 기간이 지나면 작업자가 지운다.
--
-- 기획안(jobs)과 표를 나눈 이유: 한 기획안에서 목소리를 바꿔 여러 번 만들 수 있고, 영상은 15~20분 걸려
-- 작업자가 기획안과 동시에 처리해야 하기 때문이다. 비용은 같은 job_runs 에 적어 하루 상한을 함께 쓴다.

-- ── 설정과 가격 ─────────────────────────────────────────
-- 영상 하나가 쓸 것으로 보는 Claude 비용 (실측: 그림 찾기 0.29~0.37 + 연출 0.09 달러. 배음·렌더는 Mac 에서 무료)
alter table public.app_settings add column if not exists film_cost_estimate_usd numeric not null default 0.5;
-- 완성본 보관 기간. 무료 플랜은 저장 1GB, 파일 하나 50MB 까지라 영상 20개쯤 담을 수 있다
alter table public.app_settings add column if not exists film_keep_days int not null default 7 check (film_keep_days > 0);

insert into public.pricing (kind, credits, label_zh, label_ko) values
  ('film', 10, '自动成片', '자동 영상'),
  ('film_voice', 3, '成片换声音', '영상 목소리 바꾸기')  -- 그림과 연출을 다시 쓰므로 Claude 비용이 들지 않는다
on conflict (kind) do nothing;

-- ── 표 ──────────────────────────────────────────────────
create table if not exists public.films (
  id               uuid primary key default gen_random_uuid(),
  job_id           uuid not null references public.jobs (id) on delete cascade,
  user_id          uuid not null references public.profiles (id) on delete cascade,
  voice            text not null check (voice in ('m-young', 'm-steady', 'm-chat', 'm-doc', 'f-bright', 'f-warm', 'f-cool', 'f-lively')),
  status           text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed', 'cancelled')),
  progress         jsonb not null default '{}',  -- {"stage": "voice", "done": 12, "total": 43}
  credits          int not null default 0,       -- 낸 크레딧 (환불하면 0)
  result           jsonb,                        -- {path, poster, length, bytes, height, cuts, cards, moves, srt, credits_zh, sources, missing}
  error            text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  finished_at      timestamptz,
  expires_at       timestamptz,                  -- 이때가 지나면 파일을 지운다
  files_deleted_at timestamptz
);
create index if not exists films_job_idx on public.films (job_id, created_at desc);
create index if not exists films_user_idx on public.films (user_id, created_at desc);
create index if not exists films_queue_idx on public.films (updated_at) where status in ('queued', 'running');
-- 화면에서 동시에 눌러도 한 사람이 만드는 영상은 하나
create unique index if not exists films_one_active on public.films (user_id) where status in ('queued', 'running');

-- 영상 실행도 job_runs 에 적는다 (job_id 는 비우고 film_id 를 채운다)
alter table public.job_runs add column if not exists film_id uuid references public.films (id) on delete set null;

-- ── 안쪽 함수 ───────────────────────────────────────────
-- 오늘 쓴 비용 + 아직 끝나지 않은 작업·영상이 쓸 것으로 보는 비용
create or replace function public.cost_expected()
returns numeric language sql stable security definer set search_path = '' as $$
  select public.cost_today()
       + (select count(*) from public.jobs j where j.status in ('queued', 'running')) * s.job_cost_estimate_usd
       + (select count(*) from public.films f where f.status in ('queued', 'running')) * s.film_cost_estimate_usd
    from public.app_settings s where s.id = 1;
$$;

create or replace function public.fail_film(p_film uuid, p_error text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  f public.films;
begin
  select * into f from public.films where id = p_film for update;
  if not found or f.status not in ('queued', 'running') then return; end if;
  perform public.move_credits(f.user_id, f.credits, 'refund', f.job_id);
  update public.films set status = 'failed', credits = 0, error = p_error, updated_at = now(), finished_at = now() where id = f.id;
end;
$$;

-- ── 창작자가 부르는 함수 ────────────────────────────────
create or replace function public.create_film(p_job_id uuid, p_voice text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid   uuid := (select auth.uid());
  s     public.app_settings;
  j     public.jobs;
  price int;
  fid   uuid;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  perform 1 from public.profiles p where p.id = uid for update;  -- 두 번 눌러도 한 번씩 차례로
  if not found then raise exception 'not_signed_in'; end if;
  select * into s from public.app_settings where id = 1;
  if s.generation_stopped then raise exception 'generation_stopped'; end if;
  select * into j from public.jobs where id = p_job_id and user_id = uid;
  if not found then raise exception 'not_found'; end if;
  if j.status <> 'done' or coalesce(jsonb_array_length(j.plan -> 'shots'), 0) = 0 then raise exception 'no_storyboard'; end if;
  if exists (select 1 from public.films f where f.user_id = uid and f.status in ('queued', 'running')) then
    raise exception 'film_in_progress';
  end if;
  -- 같은 목소리로 다시 만들면 똑같은 영상이 나온다. 파일이 아직 있으면 크레딧을 받지 않고 알려 준다
  if exists (select 1 from public.films f where f.job_id = j.id and f.voice = p_voice and f.status = 'done' and f.expires_at > now()) then
    raise exception 'film_same_voice';
  end if;
  if public.cost_expected() + s.film_cost_estimate_usd > s.daily_cost_limit_usd then raise exception 'daily_limit'; end if;

  select p.credits into price from public.pricing p
   where p.kind = case when exists (select 1 from public.films f where f.job_id = j.id and f.status = 'done') then 'film_voice' else 'film' end;
  insert into public.films (job_id, user_id, voice, credits) values (j.id, uid, p_voice, price) returning id into fid;
  perform public.move_credits(uid, -price, 'job', j.id);
  return fid;
end;
$$;

-- 아직 시작하지 않은 영상만 취소할 수 있다 (전액 환불)
create or replace function public.cancel_film(p_film_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  f public.films;
begin
  select * into f from public.films where id = p_film_id and user_id = (select auth.uid()) for update;
  if not found then raise exception 'not_found'; end if;
  if f.status <> 'queued' then raise exception 'already_started'; end if;
  perform public.move_credits(f.user_id, f.credits, 'refund', f.job_id);
  update public.films set status = 'cancelled', credits = 0, updated_at = now(), finished_at = now() where id = f.id;
end;
$$;

-- 002 의 create_job 과 같다. 바뀐 것은 하루 상한을 볼 때 만들고 있는 영상의 예상 비용도 더하는 것뿐이다
create or replace function public.create_job(p_game_id text, p_idea text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid    uuid := (select auth.uid());
  s      public.app_settings;
  price  int;
  idea   text := btrim(coalesce(p_idea, ''));
  jid    uuid;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  perform 1 from public.profiles p where p.id = uid for update;
  if not found then raise exception 'not_signed_in'; end if;
  select * into s from public.app_settings where id = 1;
  if s.generation_stopped then raise exception 'generation_stopped'; end if;
  if char_length(idea) > 200 then raise exception 'idea_too_long'; end if;
  if not exists (select 1 from public.games g where g.id = p_game_id and g.active) then raise exception 'unknown_game'; end if;
  if exists (select 1 from public.jobs j where j.user_id = uid and j.status in ('queued', 'running')) then
    raise exception 'job_in_progress';
  end if;
  if public.cost_expected() + s.job_cost_estimate_usd > s.daily_cost_limit_usd then raise exception 'daily_limit'; end if;

  select p.credits into price from public.pricing p where p.kind = 'plan';
  insert into public.jobs (user_id, game_id, idea, plan_credits) values (uid, p_game_id, idea, price) returning id into jid;
  perform public.move_credits(uid, -price, 'job', jid);
  return jid;
end;
$$;

-- ── 작업자(Mac)가 부르는 함수 ───────────────────────────
-- 002 의 claim_job 과 같다. 바뀐 것은 끊긴 실행을 정리할 때 영상 실행(film_id)은 건드리지 않는 것뿐이다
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
  for dead in
    update public.job_runs set finished_at = now(), error = 'worker_lost'
     where finished_at is null and film_id is null and heartbeat_at < now() - interval '3 minutes' returning job_id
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

-- 다음 영상 하나를 가져간다. 없거나, 멈춤 스위치가 켜졌거나, 오늘 상한에 닿았으면 null.
create or replace function public.claim_film()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  s    public.app_settings;
  f    public.films;
  j    public.jobs;
  dead uuid;
  rid  bigint;
begin
  update public.app_settings set worker_seen_at = now() where id = 1 returning * into s;
  for dead in
    update public.job_runs set finished_at = now(), error = 'worker_lost'
     where finished_at is null and film_id is not null and heartbeat_at < now() - interval '3 minutes' returning film_id
  loop
    perform public.fail_film(dead, 'worker_lost');
  end loop;

  if s.generation_stopped or public.cost_today() >= s.daily_cost_limit_usd then return null; end if;

  select * into f from public.films where status = 'queued' order by updated_at limit 1 for update skip locked;
  if not found then return null; end if;
  select * into j from public.jobs where id = f.job_id;
  update public.films set status = 'running', progress = '{}', error = null, updated_at = now() where id = f.id;
  insert into public.job_runs (film_id) values (f.id) returning id into rid;
  return jsonb_build_object('run', rid, 'film_id', f.id, 'user_id', f.user_id, 'voice', f.voice,
                            'job_id', j.id, 'game_id', j.game_id, 'plan', j.plan);
end;
$$;

-- 실행 중 신호. 이미 끝난 것으로 처리된 실행이면 false
create or replace function public.film_beat(p_run bigint, p_progress jsonb, p_cost numeric)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  fid uuid;
begin
  update public.app_settings set worker_seen_at = now() where id = 1;
  update public.job_runs set heartbeat_at = now(), cost_usd = greatest(cost_usd, coalesce(p_cost, 0))
   where id = p_run and finished_at is null returning film_id into fid;
  if fid is null then return false; end if;
  update public.films set progress = coalesce(p_progress, progress), updated_at = now() where id = fid and status = 'running';
  return true;
end;
$$;

-- 실행 끝: done(파일을 이미 올렸음) / failed(환불). false 면 작업자가 올린 파일을 지운다
create or replace function public.finish_film(p_run bigint, p_outcome text, p_result jsonb default null, p_error text default null, p_cost numeric default 0)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  fid uuid;
begin
  if p_outcome not in ('done', 'failed') then raise exception 'unknown_outcome'; end if;
  update public.job_runs set finished_at = now(), heartbeat_at = now(), cost_usd = greatest(cost_usd, coalesce(p_cost, 0)), error = p_error
   where id = p_run and finished_at is null returning film_id into fid;
  if fid is null then return false; end if;
  if p_outcome = 'failed' then
    perform public.fail_film(fid, coalesce(p_error, 'failed'));
  else
    update public.films set status = 'done', result = p_result, updated_at = now(), finished_at = now(),
           expires_at = now() + make_interval(days => (select s.film_keep_days from public.app_settings s where s.id = 1))
     where id = fid;
  end if;
  return true;
end;
$$;

-- 보관 기간이 지났는데 파일이 남아 있는 영상
create or replace function public.expired_films()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('film_id', f.id, 'path', f.result ->> 'path', 'poster', f.result ->> 'poster')), '[]')
    from public.films f where f.status = 'done' and f.expires_at < now() and f.files_deleted_at is null;
$$;

create or replace function public.film_files_deleted(p_film uuid)
returns void language sql security definer set search_path = '' as $$
  update public.films set files_deleted_at = now() where id = p_film and expires_at < now();
$$;

-- ── 권한 ────────────────────────────────────────────────
alter table public.films enable row level security;
revoke all on public.films from anon, authenticated;
grant select on public.films to authenticated;
drop policy if exists "own films" on public.films;
create policy "own films" on public.films for select to authenticated using ((select auth.uid()) = user_id);

revoke execute on function
  public.cost_expected(), public.fail_film(uuid, text), public.create_film(uuid, text), public.cancel_film(uuid), public.create_job(text, text),
  public.claim_job(), public.claim_film(), public.film_beat(bigint, jsonb, numeric),
  public.finish_film(bigint, text, jsonb, text, numeric), public.expired_films(), public.film_files_deleted(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.create_film(uuid, text), public.cancel_film(uuid), public.create_job(text, text) to authenticated;
grant execute on function public.claim_job(), public.claim_film(), public.film_beat(bigint, jsonb, numeric),
  public.finish_film(bigint, text, jsonb, text, numeric), public.expired_films(), public.film_files_deleted(uuid) to service_role;

-- ── 파일 저장소 ─────────────────────────────────────────
-- 비공개 버킷. 올리고 지우는 것은 작업자(secret key)만, 보는 것은 자기 폴더만
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('films', 'films', false, 52428800, array['video/mp4', 'image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "read own film files" on storage.objects;
create policy "read own film files" on storage.objects for select to authenticated
  using (bucket_id = 'films' and (storage.foldername(name))[1] = (select auth.uid())::text);
