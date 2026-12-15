-- 2026-12-16: 관리 페이지 ② — 읽기 전용 비밀번호, 「用户」「任务」 칸, 긴급 정지 (013 다음에, 다시 돌려도 안전)
--
-- 1) 비밀번호가 두 개가 된다. 관리 비밀번호(지금 것)는 모두 할 수 있고, 읽기 전용 비밀번호는 보기만 한다 (교수님께 드릴 것).
--    읽기 전용 비밀번호는 사용자가 SQL Editor 에서 직접 정한다 (10자 이상, 관리 비밀번호와 달라야 한다. 다시 정하면 그 사람들만 로그아웃):
--      select public.set_manage_viewer_password('여기에 비밀번호');
--    끄려면 null 을 넣는다. 그 뒤 SQL Editor 의 PRIVATE 목록에 남은 그 쿼리는 지운다.
--    manage_check 는 이제 「관리」 표만 통과시킨다 (고치는 함수는 모두 이것을 부른다). 읽기 함수는 manage_role 로 바꾼다.
--    그래서 앞으로 새 함수가 manage_check 를 부르면 저절로 「관리」 전용이 된다 (모르고 열어 두는 일이 없게).
-- 2) 「用户」: 사람마다 한 줄 (U 번호, 가입, 크레딧, 멤버십, 만든 수, 마지막 활동). 이메일은 관리 표에만 가려서(앞 두 글자) 보인다.
--    관리자는 이유를 적고 크레딧을 더하거나 뺄 수 있다 (credit_ledger.reason = 'admin', note 에 이유).
-- 3) 「任务」: 최근 기획안·영상과 지금 상태·단계·비용. 대기·진행 중인 것은 관리자가 멈추고 크레딧을 돌려줄 수 있다.
--    진행 중인 것을 멈추면 그 실행을 끝난 것으로 적어 두므로, 작업자가 뒤늦게 결과를 보내도 받지 않는다.
-- 4) 긴급 정지: 켜면 새 생성을 받지도 시작하지도 않는다 (이미 돌고 있는 것은 끝까지 간다). 하루 비용 상한도 여기서 바꾼다.

-- ── 1) 역할 ─────────────────────────────────────────────
alter table public.manage_secret add column if not exists viewer_hash text;
alter table public.manage_sessions add column if not exists role text not null default 'admin';
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'manage_sessions_role_check' and conrelid = 'public.manage_sessions'::regclass) then
    alter table public.manage_sessions add constraint manage_sessions_role_check check (role in ('admin', 'viewer'));
  end if;
end;
$$;
alter table public.credit_ledger add column if not exists note text;  -- 관리자가 크레딧을 바꾼 이유 (사용자 화면에는 안 보인다)

create or replace function public.set_manage_viewer_password(p_password text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  h text;
begin
  select s.hash into h from public.manage_secret s where s.id = 1;
  if h is null then raise exception 'manage_not_set'; end if;
  if p_password is null then
    update public.manage_secret set viewer_hash = null, updated_at = now() where id = 1;
  else
    if char_length(p_password) < 10 then raise exception 'password_too_short'; end if;
    if extensions.crypt(p_password, h) = h then raise exception 'same_as_admin'; end if;
    update public.manage_secret set viewer_hash = extensions.crypt(p_password, extensions.gen_salt('bf', 10)), updated_at = now() where id = 1;
  end if;
  delete from public.manage_sessions m where m.role = 'viewer';
end;
$$;

-- 008 과 같고, 읽기 전용 비밀번호도 받는다. 돌려주는 것에 role 이 더해진다
create or replace function public.manage_login(p_password text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  h   text;
  vh  text;
  r   text;
  tok text;
begin
  select s.hash, s.viewer_hash into h, vh from public.manage_secret s where s.id = 1;
  if h is null then return jsonb_build_object('error', 'manage_not_set'); end if;
  delete from public.manage_fails f where f.at < now() - interval '15 minutes';
  if (select count(*) from public.manage_fails) >= 10 then return jsonb_build_object('error', 'manage_locked'); end if;
  if extensions.crypt(coalesce(p_password, ''), h) = h then
    r := 'admin';
  elsif vh is not null and extensions.crypt(coalesce(p_password, ''), vh) = vh then
    r := 'viewer';
  else
    insert into public.manage_fails default values;
    return jsonb_build_object('error', 'wrong_password');
  end if;
  delete from public.manage_sessions m where m.expires_at < now();
  tok := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.manage_sessions (token_hash, expires_at, role)
  values (encode(extensions.digest(tok, 'sha256'), 'hex'), now() + interval '12 hours', r);
  return jsonb_build_object('token', tok, 'role', r);
end;
$$;

-- 표가 살아 있으면 'admin' 또는 'viewer'
create or replace function public.manage_role(p_token text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  r text;
begin
  select m.role into r from public.manage_sessions m
   where p_token is not null and m.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') and m.expires_at > now();
  if r is null then raise exception 'manage_signed_out'; end if;
  return r;
end;
$$;

-- 고치는 함수가 부르는 확인: 관리 표만 통과
create or replace function public.manage_check(p_token text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.manage_role(p_token) <> 'admin' then raise exception 'manage_read_only'; end if;
end;
$$;

-- 읽기 함수(글 보기·「数据」·CSV)는 읽기 전용 표도 받도록, 확인 한 줄만 바꿔 다시 만든다
do $$
declare
  f text;
  d text;
begin
  foreach f in array array['public.manage_texts(text)', 'public.manage_stats(text, boolean)', 'public.manage_export(text, text)'] loop
    d := pg_get_functiondef(f::regprocedure);
    if position('public.manage_check(p_token)' in d) > 0 then
      execute replace(d, 'public.manage_check(p_token)', 'public.manage_role(p_token)');
    end if;
  end loop;
end;
$$;

-- ── 2) 「用户」 ─────────────────────────────────────────
create or replace function public.manage_users(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r text := public.manage_role(p_token);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', p.id, 'who', sp.who, 'test', sp.is_test, 'joined_at', p.created_at, 'deleted_at', p.deleted_at,
             'email', case when r = 'admin' and u.email is not null
                           then left(split_part(u.email, '@', 1), 2) || '***@' || split_part(u.email, '@', 2) end,
             'credits', p.credits,
             'member', (select jsonb_build_object('zh', mp.name_zh, 'ko', mp.name_ko, 'until', m.expires_at)
                          from public.memberships m join public.membership_plans mp on mp.id = m.plan_id
                         where m.user_id = p.id and m.expires_at > now()),
             'plans', (select count(*) from public.jobs j where j.user_id = p.id),
             'films', (select count(*) from public.films f where f.user_id = p.id and f.status = 'done'),
             'paid', (select count(*) from public.payments y where y.user_id = p.id and y.status = 'succeeded'),
             'last_at', greatest(p.created_at,
                                 (select max(j.updated_at) from public.jobs j where j.user_id = p.id),
                                 (select max(f.updated_at) from public.films f where f.user_id = p.id),
                                 (select max(l.created_at) from public.credit_ledger l where l.user_id = p.id)))
           order by p.created_at desc, p.id)
      from public.stats_people() sp
      join public.profiles p on p.id = sp.user_id
      left join auth.users u on u.id = p.id), '[]'::jsonb);
end;
$$;

-- 크레딧 더하기·빼기 (이유 필수). 새 잔액을 돌려준다
create or replace function public.manage_adjust_credits(p_token text, p_user uuid, p_delta int, p_note text)
returns int language plpgsql security definer set search_path = '' as $$
declare
  note text := btrim(coalesce(p_note, ''));
  bal  int;
begin
  perform public.manage_check(p_token);
  if p_delta is null or p_delta = 0 or abs(p_delta) > 1000 then raise exception 'bad_delta'; end if;
  if note = '' or char_length(note) > 200 then raise exception 'note_required'; end if;
  if not exists (select 1 from public.profiles p where p.id = p_user and p.deleted_at is null) then raise exception 'not_found'; end if;
  update public.profiles set credits = credits + p_delta
   where id = p_user and credits + p_delta >= 0 returning credits into bal;
  if bal is null then raise exception 'insufficient_credits'; end if;
  insert into public.credit_ledger (user_id, delta, balance_after, reason, note) values (p_user, p_delta, bal, 'admin', note);
  return bal;
end;
$$;

-- 최근 크레딧 조정 30건: 누구에게, 얼마, 왜 (이유는 관리 페이지에서만 보인다. 사용자 화면에는 「调整」 만)
create or replace function public.manage_adjustments(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public.manage_role(p_token);
  return coalesce((
    select jsonb_agg(jsonb_build_object('who', x.who, 'delta', x.delta, 'balance_after', x.balance_after, 'note', x.note, 'at', x.created_at)
           order by x.created_at desc, x.id desc)
      from (select sp.who, l.id, l.delta, l.balance_after, l.note, l.created_at
              from public.credit_ledger l join public.stats_people() sp on sp.user_id = l.user_id
             where l.reason = 'admin' order by l.created_at desc, l.id desc limit 30) x), '[]'::jsonb);
end;
$$;

-- ── 3) 「任务」 ─────────────────────────────────────────
create or replace function public.manage_tasks(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public.manage_role(p_token);
  return jsonb_build_object(
    'jobs', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', j.id, 'who', sp.who, 'test', sp.is_test, 'game', jsonb_build_object('zh', g.zh, 'ko', g.ko),
               'idea', left(j.idea, 80), 'status', j.status, 'decision', j.decision ->> 'action',
               'stage', j.progress ->> -1, 'error', j.error, 'credits', j.plan_credits + j.storyboard_credits,
               'created_at', j.created_at, 'updated_at', j.updated_at, 'finished_at', j.finished_at,
               'cost_usd', (select round(coalesce(sum(x.cost_usd), 0), 3) from public.job_runs x where x.job_id = j.id),
               'beat_at', (select max(x.heartbeat_at) from public.job_runs x where x.job_id = j.id and x.finished_at is null))
             order by j.created_at desc)
        from (select * from public.jobs order by created_at desc limit 60) j
        join public.stats_people() sp on sp.user_id = j.user_id
        join public.games g on g.id = j.game_id), '[]'::jsonb),
    'films', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', f.id, 'job_id', f.job_id, 'who', sp.who, 'test', sp.is_test, 'game', jsonb_build_object('zh', g.zh, 'ko', g.ko),
               'voice', f.voice, 'music', f.music, 'status', f.status, 'stage', f.progress ->> 'stage', 'error', f.error,
               'credits', f.credits, 'created_at', f.created_at, 'updated_at', f.updated_at, 'finished_at', f.finished_at,
               'expires_at', f.expires_at, 'files_deleted_at', f.files_deleted_at,
               'cost_usd', (select round(coalesce(sum(x.cost_usd), 0), 3) from public.job_runs x where x.film_id = f.id),
               'beat_at', (select max(x.heartbeat_at) from public.job_runs x where x.film_id = f.id and x.finished_at is null))
             order by f.created_at desc)
        from (select * from public.films order by created_at desc limit 60) f
        join public.stats_people() sp on sp.user_id = f.user_id
        join public.jobs jj on jj.id = f.job_id
        join public.games g on g.id = jj.game_id), '[]'::jsonb));
end;
$$;

-- 대기·진행 중인 기획안(job) 또는 영상(film)을 멈추고 크레딧을 돌려준다.
-- 작업자가 실패했을 때와 같은 길(fail_job·fail_film)을 쓴다: 分镜 만 멈춘 기획안은 기획안을 남기고 「批准 대기」로 돌아간다
create or replace function public.manage_stop_task(p_token text, p_kind text, p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  st text;
begin
  perform public.manage_check(p_token);
  if p_kind = 'job' then
    select j.status into st from public.jobs j where j.id = p_id for update;
    if st is null then raise exception 'not_found'; end if;
    if st not in ('queued', 'running') then raise exception 'not_live'; end if;
    update public.job_runs set finished_at = now(), error = 'admin_stopped' where job_id = p_id and finished_at is null;
    perform public.fail_job(p_id, 'admin_stopped');
  elsif p_kind = 'film' then
    select f.status into st from public.films f where f.id = p_id for update;
    if st is null then raise exception 'not_found'; end if;
    if st not in ('queued', 'running') then raise exception 'not_live'; end if;
    update public.job_runs set finished_at = now(), error = 'admin_stopped' where film_id = p_id and finished_at is null;
    perform public.fail_film(p_id, 'admin_stopped');
  else
    raise exception 'not_found';
  end if;
end;
$$;

-- ── 4) 긴급 정지·하루 상한 ──────────────────────────────
create or replace function public.manage_settings(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  s public.app_settings;
begin
  perform public.manage_role(p_token);
  select * into s from public.app_settings where id = 1;
  return jsonb_build_object(
    'stopped', s.generation_stopped, 'limit_usd', s.daily_cost_limit_usd, 'cost_today', round(public.cost_today(), 3),
    'worker_seen_at', s.worker_seen_at,
    'live', (select count(*) from public.jobs j where j.status in ('queued', 'running'))
          + (select count(*) from public.films f where f.status in ('queued', 'running')));
end;
$$;

create or replace function public.manage_set_stopped(p_token text, p_stopped boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.manage_check(p_token);
  if p_stopped is null then raise exception 'bad_value'; end if;
  update public.app_settings set generation_stopped = p_stopped, updated_at = now() where id = 1;
end;
$$;

create or replace function public.manage_set_daily_limit(p_token text, p_usd numeric)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.manage_check(p_token);
  if p_usd is null or p_usd <= 0 or p_usd > 100 then raise exception 'bad_limit'; end if;
  update public.app_settings set daily_cost_limit_usd = round(p_usd, 2), updated_at = now() where id = 1;
end;
$$;

-- ── 권한: 사이트(공개 키)는 표를 넘겨 아래 함수만 부른다 ──
revoke execute on function public.set_manage_viewer_password(text), public.manage_role(text), public.manage_users(text), public.manage_adjustments(text),
  public.manage_adjust_credits(text, uuid, int, text), public.manage_tasks(text), public.manage_stop_task(text, text, uuid),
  public.manage_settings(text), public.manage_set_stopped(text, boolean), public.manage_set_daily_limit(text, numeric)
  from public, anon, authenticated, service_role;
grant execute on function public.manage_role(text), public.manage_users(text), public.manage_adjustments(text),
  public.manage_adjust_credits(text, uuid, int, text), public.manage_tasks(text), public.manage_stop_task(text, text, uuid),
  public.manage_settings(text), public.manage_set_stopped(text, boolean), public.manage_set_daily_limit(text, numeric)
  to anon, authenticated;
