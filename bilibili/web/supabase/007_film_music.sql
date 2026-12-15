-- 2026-12-15: 成片 의 배경 음악을 창작자가 고른다 (004_films.sql 다음에 돌린다. 다시 돌려도 안전)
-- 고를 수 있는 곡은 src/lib/films.ts 의 MUSIC, 작업자의 bili_agent/tools/film_page.py MUSIC 과 같다
alter table public.films add column if not exists music text not null default 'crypto';
alter table public.films drop constraint if exists films_music_check;
alter table public.films add constraint films_music_check
  check (music in ('crypto', 'volatile', 'heroic', 'investigations', 'sneaky', 'pixelland', 'wallpaper', 'darkest'));

-- 다시 만들 때의 값은 그대로 3. 목소리든 음악이든 그림과 연출을 다시 쓰므로 Claude 비용이 들지 않는다
update public.pricing set label_zh = '成片换声音或音乐', label_ko = '영상 목소리·음악 바꾸기' where kind = 'film_voice';

-- 인자가 하나 늘어서 예전 것을 지운다 (004 를 다시 돌렸어도 여기서 지운다)
drop function if exists public.create_film(uuid, text);
create or replace function public.create_film(p_job_id uuid, p_voice text, p_music text default 'crypto')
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
  -- 같은 목소리·같은 음악이면 똑같은 영상이 나온다. 파일이 아직 있으면 크레딧을 받지 않고 알려 준다
  if exists (select 1 from public.films f where f.job_id = j.id and f.voice = p_voice and f.music = p_music
               and f.status = 'done' and f.expires_at > now()) then
    raise exception 'film_same_choice';
  end if;
  if public.cost_expected() + s.film_cost_estimate_usd > s.daily_cost_limit_usd then raise exception 'daily_limit'; end if;

  select p.credits into price from public.pricing p
   where p.kind = case when exists (select 1 from public.films f where f.job_id = j.id and f.status = 'done') then 'film_voice' else 'film' end;
  insert into public.films (job_id, user_id, voice, music, credits) values (j.id, uid, p_voice, p_music, price) returning id into fid;
  perform public.move_credits(uid, -price, 'job', j.id);
  return fid;
end;
$$;

-- 작업자에게 음악도 넘긴다 (나머지는 004 와 같다)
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
  return jsonb_build_object('run', rid, 'film_id', f.id, 'user_id', f.user_id, 'voice', f.voice, 'music', f.music,
                            'job_id', j.id, 'game_id', j.game_id, 'plan', j.plan);
end;
$$;

revoke execute on function public.create_film(uuid, text, text), public.claim_film() from public, anon, authenticated, service_role;
grant execute on function public.create_film(uuid, text, text) to authenticated;
grant execute on function public.claim_film() to service_role;
