-- CUTSCENE B站 사이트 전용 Supabase 스키마 ③ 실패한 작업에도 조사 기록을 남긴다
--
-- 적용: 002_jobs.sql 다음에, SQL Editor 에 이 파일 전체를 붙여 넣고 Run. 다시 돌려도 안전하다.
-- 테스트: 002_jobs.test.mjs 가 이 파일까지 함께 확인한다.
--
-- 왜: 창작자가 정한 방향의 자료가 없으면 다른 주제로 바꾸지 않고 멈춘 뒤 전액 환불한다(error = 'no_material').
--     이때 무엇을 검색했고 어떤 가까운 방향이 있는지(review.research) 화면에 보여 줘야 하는데, 002 는 실패하면 p_review 를 버린다.
-- 바뀐 것은 failed 분기의 update 한 줄뿐이다. 이 파일을 적용하기 전에도 작업은 정상으로 돌고, 조사 기록만 안 보인다.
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
    -- 이미 승인 화면이 있는 작업(review_id)은 건드리지 않는다: 分镜 이 실패하면 그 화면으로 돌아가야 한다
    update public.jobs set review = p_review where id = jid and p_review is not null and review is null;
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

revoke execute on function public.finish_run(bigint, text, jsonb, jsonb, text, numeric, text) from public, anon, authenticated, service_role;
grant execute on function public.finish_run(bigint, text, jsonb, jsonb, text, numeric, text) to service_role;
