-- CUTSCENE B站 사이트 전용 Supabase 스키마: 成片 화면 스타일
-- 2026-12-16 사용자: 成片 전에 창작자가 화면 스타일을 고른다 (B站霓虹 · 干净资讯 · 综艺花字)
--
-- 적용: 014_manage_admin.sql 다음에, SQL Editor 에 이 파일 전체를 붙여 넣고 Run. 다시 돌려도 안전하다.
--       004·007·011·014 를 나중에 다시 돌렸으면 이 파일도 다시 돌린다 (create_film·claim_film·관리 목록이 예전 것으로 돌아간다).
-- 테스트: 015_film_style.test.mjs (네트워크 없이 로컬 PGlite 로 실행)
--
-- 고를 수 있는 스타일은 src/lib/films.ts 의 STYLES, 작업자의 bili_agent/tools/film_page.py STYLES 와 같다.
-- neon 이 기본값이고 지금까지의 모습이다. 카드의 내용과 자리는 같고 겉모습만 바뀐다.
-- 스타일만 바꿔 다시 만들어도 그림과 연출을 다시 쓰므로 Claude 비용이 없다. 값은 목소리·음악을 바꿀 때와 같은 film_voice(3).
--
-- 순서: 스타일을 아는 작업자(Mac)를 먼저 다시 켜고 → 이 파일 → 사이트. 지금 사이트는 p_style 을 보내지 않으므로 이 파일만 먼저 돌려도 깨지지 않는다.

alter table public.films add column if not exists style text not null default 'neon';
alter table public.films drop constraint if exists films_style_check;
alter table public.films add constraint films_style_check check (style in ('neon', 'clean', 'variety'));

update public.pricing set label_zh = '成片换声音、音乐或风格', label_ko = '영상 목소리·음악·스타일 바꾸기' where kind = 'film_voice';

-- 인자가 하나 늘어서 예전 것을 지운다 (007 을 다시 돌렸어도 여기서 지운다)
drop function if exists public.create_film(uuid, text);
drop function if exists public.create_film(uuid, text, text);
create or replace function public.create_film(p_job_id uuid, p_voice text, p_music text default 'crypto', p_style text default 'neon')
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
  -- 같은 목소리·음악·스타일이면 똑같은 영상이 나온다. 파일이 아직 있으면 크레딧을 받지 않고 알려 준다
  if exists (select 1 from public.films f where f.job_id = j.id and f.voice = p_voice and f.music = p_music and f.style = p_style
               and f.status = 'done' and f.expires_at > now()) then
    raise exception 'film_same_choice';
  end if;
  if public.cost_expected() + s.film_cost_estimate_usd > s.daily_cost_limit_usd then raise exception 'daily_limit'; end if;

  select p.credits into price from public.pricing p
   where p.kind = case when exists (select 1 from public.films f where f.job_id = j.id and f.status = 'done') then 'film_voice' else 'film' end;
  insert into public.films (job_id, user_id, voice, music, style, credits) values (j.id, uid, p_voice, p_music, p_style, price) returning id into fid;
  perform public.move_credits(uid, -price, 'job', j.id);
  return fid;
end;
$$;

-- 작업자에게 스타일도 넘긴다 (나머지는 007 과 같다)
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
  return jsonb_build_object('run', rid, 'film_id', f.id, 'user_id', f.user_id, 'voice', f.voice, 'music', f.music, 'style', f.style,
                            'job_id', j.id, 'game_id', j.game_id, 'plan', j.plan);
end;
$$;

revoke execute on function public.create_film(uuid, text, text, text), public.claim_film() from public, anon, authenticated, service_role;
grant execute on function public.create_film(uuid, text, text, text) to authenticated;
grant execute on function public.claim_film() to service_role;

-- 관리 페이지의 「任务」 목록과 成片 CSV 에도 스타일을 보인다.
-- 두 함수는 014 가 읽기 전용 비밀번호에 맞게 고쳐 둔 것이라, 파일을 통째로 다시 쓰지 않고 지금 정의에서 한 곳만 바꾼다
do $$
declare
  d text;
begin
  d := pg_get_functiondef('public.manage_tasks(text)'::regprocedure);
  if position('''style''' in d) = 0 then
    if position('''music'', f.music,' in d) = 0 then raise exception 'manage_tasks 의 모양이 예상과 다릅니다'; end if;
    execute replace(d, '''music'', f.music,', '''music'', f.music, ''style'', f.style,');
  end if;
  d := pg_get_functiondef('public.manage_export(text, text)'::regprocedure);
  if position('as style' in d) = 0 then
    if position('f.voice, f.music, f.status, f.error,' in d) = 0 then raise exception 'manage_export 의 모양이 예상과 다릅니다'; end if;
    execute replace(d, 'f.voice, f.music, f.status, f.error,',
                       'f.voice, f.music, (select ff.style from public.films ff where ff.id = f.film_id) as style, f.status, f.error,');
  end if;
end;
$$;
