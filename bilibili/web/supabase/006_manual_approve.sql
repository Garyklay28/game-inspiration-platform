-- CUTSCENE B站 사이트 전용 Supabase 스키마 ⑥ 검사를 통과하지 못한 기획안도 사람이 통과시킬 수 있다
--
-- 적용: 002_jobs.sql 다음에, SQL Editor 에 이 파일 전체를 붙여 넣고 Run. 다시 돌려도 안전하다.
-- 테스트: 002_jobs.test.mjs 가 이 파일까지 함께 확인한다.
--
-- 왜: 기계 검사가 잘못 걸러도 창작자는 打回 나 放弃 밖에 할 수 없었다. 사람의 판단이 가장 높다(2026-12-14 사용자 결정).
-- 바뀐 것은 批准 에서 can_approve 를 확인하던 한 줄을 뺀 것뿐이다. can_approve 는 이제 '기계 검사가 통과시켰는가' 라는 뜻이고,
-- 放弃 때 크레딧을 돌려줄지(통과하지 못한 원고면 돌려준다)에만 쓴다.
-- 작업자(site_worker.py)도 새 코드여야 한다: 예전 작업자는 이런 批准 을 받으면 작업을 실패로 끝낸다.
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
