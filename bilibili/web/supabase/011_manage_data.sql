-- 2026-12-15: 관리 페이지 「数据」: 사용자 테스트·수익화 검증에 쓸 집계와 CSV (다시 돌려도 안전)
-- 교수님 과제: 생성 완료율·소요 시간·결과물 활용 여부(VoC), 이용·생성 로그(.csv), 가상 결제 결과, 영상 1건당 원가.
-- 008_site_texts.sql 의 관리 표(token)가 맞을 때만 돌려준다. 비밀 키는 쓰지 않는다.
--
-- 개인 정보: 이메일·계정 번호는 내보내지 않는다. 사람은 가입 순서대로 U001, U002 … 로만 적는다.
-- 테스트 계정: 이메일이 .test 로 끝나는 계정(예: 개발용 계정). 집계에서는 빼고, CSV 에는 test=1 로 표시한다.
-- 시간은 모두 베이징 시간(Asia/Shanghai)으로 적는다.

-- 사람 목록: 가입 순서 번호와 테스트 계정 여부 (안쪽 함수)
create or replace function public.stats_people()
returns table (user_id uuid, who text, is_test boolean)
language sql stable security definer set search_path = '' as $$
  select p.id,
         'U' || lpad((row_number() over (order by p.created_at, p.id))::text, 3, '0'),
         coalesce(u.email ilike '%.test', false)
    from public.profiles p
    left join auth.users u on u.id = p.id;
$$;

-- 작업(기획안) 한 건 = 한 줄: 실행 횟수, 기계가 돈 시간, 비용, 첫 기획안이 나온 때 (안쪽 함수)
create or replace function public.stats_jobs()
returns table (
  job_id uuid, user_id uuid, game_id text, idea text, status text, error text, action text,
  created_at timestamptz, finished_at timestamptz, plan_ready_at timestamptz, last_run_s numeric,
  runs int, machine_s numeric, cost_usd numeric, credits int, has_plan boolean
)
language sql stable security definer set search_path = '' as $$
  select j.id, j.user_id, j.game_id, j.idea, j.status, j.error, j.decision ->> 'action',
         j.created_at, j.finished_at,
         case when j.plan is not null then (select min(r.finished_at) from public.job_runs r where r.job_id = j.id) end,
         (select extract(epoch from r.finished_at - r.started_at) from public.job_runs r
           where r.job_id = j.id and r.finished_at is not null order by r.id desc limit 1),
         (select count(*)::int from public.job_runs r where r.job_id = j.id),
         (select coalesce(sum(extract(epoch from r.finished_at - r.started_at)), 0) from public.job_runs r where r.job_id = j.id and r.finished_at is not null),
         (select coalesce(sum(r.cost_usd), 0) from public.job_runs r where r.job_id = j.id),
         j.plan_credits + j.storyboard_credits,
         j.plan is not null
    from public.jobs j;
$$;

create or replace function public.stats_films()
returns table (
  film_id uuid, job_id uuid, user_id uuid, voice text, music text, status text, error text,
  created_at timestamptz, finished_at timestamptz, machine_s numeric, cost_usd numeric, credits int, length_s numeric, cuts int
)
language sql stable security definer set search_path = '' as $$
  select f.id, f.job_id, f.user_id, f.voice, f.music, f.status, f.error, f.created_at, f.finished_at,
         (select coalesce(sum(extract(epoch from r.finished_at - r.started_at)), 0) from public.job_runs r where r.film_id = f.id and r.finished_at is not null),
         (select coalesce(sum(r.cost_usd), 0) from public.job_runs r where r.film_id = f.id),
         f.credits, (f.result ->> 'length')::numeric, (f.result ->> 'cuts')::int
    from public.films f;
$$;

-- 관리 페이지 첫 화면의 숫자. p_all = true 면 테스트 계정도 넣는다
create or replace function public.manage_stats(p_token text, p_all boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  out jsonb;
begin
  perform public.manage_check(p_token);
  with
  people as (select * from public.stats_people() s where p_all or not s.is_test),
  jobs as (select j.* from public.stats_jobs() j join people p using (user_id)),
  films as (select f.* from public.stats_films() f join people p using (user_id)),
  pays as (
    select pm.*, case when pm.status = 'pending' and pm.created_at < now() - interval '30 minutes' then 'expired' else pm.status end as state
      from public.payments pm join people p using (user_id)),
  votes as (select fb.* from public.feedback fb join people p using (user_id)),
  views as (select e.* from public.site_events e join people p using (user_id) where e.kind = 'pricing_view'),
  -- 끝난 작업만 분모로 (대기·진행 중, 시작 전에 취소한 것은 뺀다)
  ended as (select * from jobs where status not in ('queued', 'running', 'cancelled')),
  fended as (select * from films where status in ('done', 'failed'))
  select jsonb_build_object(
    'test_users', (select count(*) from public.stats_people() s where s.is_test),
    'pricing', (select jsonb_object_agg(pr.kind, pr.credits) from public.pricing pr),  -- 한 단계에 드는 크레딧 (영상 1건 = plan + storyboard + film)
    'users', (select count(*) from people),
    'makers', (select count(distinct user_id) from jobs where status <> 'cancelled'),
    'first_at', (select min(created_at) from jobs),
    'last_at', (select max(created_at) from jobs),
    'plans', jsonb_build_object(
      'submitted', (select count(*) from jobs where status <> 'cancelled'),
      'ended', (select count(*) from ended),
      'live', (select count(*) from jobs where status in ('queued', 'running')),
      'written', (select count(*) from ended where has_plan),
      'done', (select count(*) from ended where status = 'done'),
      'awaiting', (select count(*) from ended where status = 'awaiting'),
      'stopped', (select count(*) from ended where status = 'stopped'),
      'failed', (select count(*) from ended where status = 'failed'),
      'cancelled', (select count(*) from jobs where status = 'cancelled'),
      'plan_min_median', (select round((percentile_cont(.5) within group (order by extract(epoch from plan_ready_at - created_at)) / 60)::numeric, 1) from jobs where plan_ready_at is not null),
      'plan_min_avg', (select round(avg(extract(epoch from plan_ready_at - created_at)) / 60, 1) from jobs where plan_ready_at is not null),
      'board_min_median', (select round((percentile_cont(.5) within group (order by last_run_s) / 60)::numeric, 1) from jobs where status = 'done' and last_run_s is not null),
      'cost_median', (select round((percentile_cont(.5) within group (order by cost_usd))::numeric, 3) from jobs where status = 'done'),
      'cost_avg', (select round(avg(cost_usd), 3) from jobs where status = 'done'),
      'cost_all', (select round(coalesce(sum(cost_usd), 0), 2) from jobs)),
    'films', jsonb_build_object(
      'made', (select count(*) from films where status <> 'cancelled'),
      'done', (select count(*) from fended where status = 'done'),
      'failed', (select count(*) from fended where status = 'failed'),
      'live', (select count(*) from films where status in ('queued', 'running')),
      'plans', (select count(distinct job_id) from films where status = 'done'),
      'min_median', (select round((percentile_cont(.5) within group (order by extract(epoch from finished_at - created_at)) / 60)::numeric, 1) from fended where status = 'done'),
      'min_avg', (select round(avg(extract(epoch from finished_at - created_at)) / 60, 1) from fended where status = 'done'),
      'cost_median', (select round((percentile_cont(.5) within group (order by cost_usd))::numeric, 3) from fended where status = 'done'),
      'cost_avg', (select round(avg(cost_usd), 3) from fended where status = 'done'),
      'cost_all', (select round(coalesce(sum(cost_usd), 0), 2) from films)),
    'pay', jsonb_build_object(
      'viewers', (select count(distinct user_id) from views),
      'orderers', (select count(distinct user_id) from pays),
      'payers', (select count(distinct user_id) from pays where state = 'succeeded'),
      'orders', (select count(*) from pays),
      'paid', (select count(*) from pays where state = 'succeeded'),
      'cancelled', (select count(*) from pays where state = 'cancelled'),
      'expired', (select count(*) from pays where state = 'expired'),
      'revenue', (select coalesce(sum(amount_cny), 0) from pays where state = 'succeeded'),
      'by_plan', coalesce((
        select jsonb_agg(jsonb_build_object('id', m.id, 'zh', m.name_zh, 'ko', m.name_ko, 'price', m.price_cny, 'credits', m.credits,
                                            'paid', (select count(*) from pays x where x.plan_id = m.id and x.state = 'succeeded'))
                         order by m.sort)
          from public.membership_plans m), '[]'::jsonb),
      'alipay', (select count(*) from pays where state = 'succeeded' and method = 'alipay'),
      'wechat', (select count(*) from pays where state = 'succeeded' and method = 'wechat')),
    'voc', jsonb_build_object(
      'plan', (select jsonb_build_object('n', count(*), 'avg', round(avg(rating), 2),
                 'as_is', count(*) filter (where would_use = 'as_is'), 'edited', count(*) filter (where would_use = 'edited'),
                 'no', count(*) filter (where would_use = 'no'))
                 from votes where film_id is null),
      'film', (select jsonb_build_object('n', count(*), 'avg', round(avg(rating), 2),
                 'as_is', count(*) filter (where would_use = 'as_is'), 'edited', count(*) filter (where would_use = 'edited'),
                 'no', count(*) filter (where would_use = 'no'))
                 from votes where film_id is not null),
      'said', coalesce((
        select jsonb_agg(jsonb_build_object('at', v.updated_at, 'film', v.film_id is not null, 'rating', v.rating,
                                            'use', v.would_use, 'comment', v.comment) order by v.updated_at desc)
          from (select * from votes where comment <> '' order by updated_at desc limit 8) v), '[]'::jsonb))
  ) into out;
  return out;
end;
$$;

-- CSV 로 내려받을 줄들. 열 이름은 영어(엑셀·보고서에서 그대로 쓰게), 시간은 베이징 시간
create or replace function public.manage_export(p_token text, p_kind text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  out jsonb;
begin
  perform public.manage_check(p_token);
  if p_kind = 'jobs' then
    select coalesce(jsonb_agg(to_jsonb(x) - '_t' order by x._t, x.job), '[]') into out from (
      select j.created_at as _t, left(j.job_id::text, 8) as job, p.who as "user", p.is_test::int as test, j.game_id as game, j.idea, j.status, j.error,
             j.action as decision, to_char(j.created_at at time zone 'Asia/Shanghai', 'YYYY-MM-DD HH24:MI:SS') as created_at,
             to_char(j.finished_at at time zone 'Asia/Shanghai', 'YYYY-MM-DD HH24:MI:SS') as finished_at,
             round(extract(epoch from j.plan_ready_at - j.created_at) / 60, 1) as plan_ready_min,
             round(extract(epoch from j.finished_at - j.created_at) / 60, 1) as total_min,
             j.runs, round(j.machine_s / 60, 1) as machine_min, round(j.cost_usd, 4) as cost_usd, j.credits,
             fb.rating, fb.would_use
        from public.stats_jobs() j
        join public.stats_people() p using (user_id)
        left join public.feedback fb on fb.job_id = j.job_id and fb.film_id is null) x;
  elsif p_kind = 'films' then
    select coalesce(jsonb_agg(to_jsonb(x) - '_t' order by x._t, x.film), '[]') into out from (
      select f.created_at as _t, left(f.film_id::text, 8) as film, left(f.job_id::text, 8) as job, p.who as "user", p.is_test::int as test,
             f.voice, f.music, f.status, f.error,
             to_char(f.created_at at time zone 'Asia/Shanghai', 'YYYY-MM-DD HH24:MI:SS') as created_at,
             to_char(f.finished_at at time zone 'Asia/Shanghai', 'YYYY-MM-DD HH24:MI:SS') as finished_at,
             round(extract(epoch from f.finished_at - f.created_at) / 60, 1) as total_min,
             round(f.machine_s / 60, 1) as machine_min, round(f.cost_usd, 4) as cost_usd, f.credits, f.length_s, f.cuts,
             fb.rating, fb.would_use
        from public.stats_films() f
        join public.stats_people() p using (user_id)
        left join public.feedback fb on fb.film_id = f.film_id) x;
  elsif p_kind = 'credits' then
    select coalesce(jsonb_agg(x order by x.id), '[]') into out from (
      select c.id, to_char(c.created_at at time zone 'Asia/Shanghai', 'YYYY-MM-DD HH24:MI:SS') as at, p.who as "user",
             p.is_test::int as test, c.reason, c.delta, c.balance_after, left(c.job_id::text, 8) as job
        from public.credit_ledger c join public.stats_people() p using (user_id)) x;
  elsif p_kind = 'payments' then
    select coalesce(jsonb_agg(to_jsonb(x) - '_t' order by x._t, x.ref), '[]') into out from (
      select pm.created_at as _t, pm.provider_ref as ref, p.who as "user", p.is_test::int as test, pm.plan_id as plan, pm.amount_cny, pm.credits, pm.method,
             case when pm.status = 'pending' and pm.created_at < now() - interval '30 minutes' then 'expired' else pm.status end as status,
             to_char(pm.created_at at time zone 'Asia/Shanghai', 'YYYY-MM-DD HH24:MI:SS') as created_at,
             to_char(pm.paid_at at time zone 'Asia/Shanghai', 'YYYY-MM-DD HH24:MI:SS') as paid_at
        from public.payments pm join public.stats_people() p using (user_id)) x;
  elsif p_kind = 'feedback' then
    select coalesce(jsonb_agg(to_jsonb(x) - '_t' order by x._t), '[]') into out from (
      select fb.updated_at as _t, to_char(fb.updated_at at time zone 'Asia/Shanghai', 'YYYY-MM-DD HH24:MI:SS') as at, p.who as "user", p.is_test::int as test,
             case when fb.film_id is null then 'plan' else 'film' end as kind,
             left(fb.job_id::text, 8) as job, left(fb.film_id::text, 8) as film, fb.rating, fb.would_use, fb.comment
        from public.feedback fb join public.stats_people() p using (user_id)) x;
  elsif p_kind = 'views' then
    select coalesce(jsonb_agg(x order by x.day, x."user"), '[]') into out from (
      select e.day, p.who as "user", p.is_test::int as test, e.kind
        from public.site_events e join public.stats_people() p using (user_id)) x;
  else
    raise exception 'not_found';
  end if;
  return out;
end;
$$;

revoke execute on function public.stats_people(), public.stats_jobs(), public.stats_films(),
  public.manage_stats(text, boolean), public.manage_export(text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.manage_stats(text, boolean), public.manage_export(text, text) to anon, authenticated;
