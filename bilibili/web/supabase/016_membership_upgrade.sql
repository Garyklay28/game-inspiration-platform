-- CUTSCENE B站 사이트 전용 Supabase 스키마: 멤버십 올리기 (升级)
-- 2026-12-16 사용자: 멤버십 기간 안에도 더 높은 등급으로 바꿀 수 있게 한다. 낮은 등급으로는 바꿀 수 없다 (그러면 환불해야 하므로).
-- 사용자 결정: 지금 등급과의 가격 차이를 전부 내고, 크레딧도 차이만큼 바로 들어오며, 끝나는 날은 그대로다.
--   크레딧은 결제한 날 한꺼번에 들어오고 사라지지 않는다. 남은 날수로 나누면 월말에 낮은 등급을 샀다가 거의 공짜로 차이를 받을 수 있다.
--   012 가격 기준: 入门→进阶 ¥73 / 75 크레딧, 入门→专业 ¥243 / 250, 进阶→专业 ¥170 / 175. 크레딧당 값이 거의 같아 이윤도 그대로다.
--
-- 적용: 015 다음에, SQL Editor 에 이 파일 전체를 붙여 넣고 Run. 다시 돌려도 안전하다.
--       009·011·014 를 나중에 다시 돌렸으면 이 파일도 다시 돌린다 (pay_virtual·관리 숫자가 예전 것으로 돌아간다).
-- 테스트: 016_membership_upgrade.test.mjs (네트워크 없이 로컬 PGlite 로 실행)
-- 순서: 이 파일 → 사이트. 사이트가 먼저 나가면 「升级」 버튼이 start_upgrade 를 찾지 못한다. 이 파일만 먼저 돌려도 지금 사이트는 그대로 돈다.

-- 주문 종류. from_plan 은 일부러 외래 키를 걸지 않는다:
-- payments → membership_plans 연결이 둘이 되면 사이트의 membership_plans(...) 묶어 읽기가 어느 쪽인지 몰라 깨진다.
alter table public.payments add column if not exists kind text not null default 'new';
alter table public.payments drop constraint if exists payments_kind_check;
alter table public.payments add constraint payments_kind_check check (kind in ('new', 'upgrade'));
alter table public.payments add column if not exists from_plan text;

-- 升级 주문: 지금 멤버십보다 높은 등급만. 값과 크레딧은 두 등급의 차이
create or replace function public.start_upgrade(p_plan text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  m   public.memberships%rowtype;
  cur public.membership_plans%rowtype;
  pl  public.membership_plans%rowtype;
  pid uuid;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  select * into m from public.memberships x where x.user_id = uid and x.expires_at > now();
  if m.user_id is null then raise exception 'not_member'; end if;
  select * into pl from public.membership_plans x where x.id = p_plan and x.active;
  if pl.id is null then raise exception 'not_found'; end if;
  select * into cur from public.membership_plans x where x.id = m.plan_id;
  if pl.sort <= cur.sort or pl.price_cny <= cur.price_cny or pl.credits <= cur.credits then raise exception 'not_upgrade'; end if;
  if (select count(*) from public.payments p where p.user_id = uid and p.created_at > now() - interval '1 day') >= 10 then
    raise exception 'too_many_orders';
  end if;
  update public.payments p set status = 'expired', closed_at = now() where p.user_id = uid and p.status = 'pending';
  insert into public.payments (user_id, plan_id, amount_cny, credits, provider_ref, kind, from_plan)
  values (uid, pl.id, pl.price_cny - cur.price_cny, pl.credits - cur.credits,
          'VIRTUAL-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)), 'upgrade', cur.id)
  returning id into pid;
  return pid;
end;
$$;

-- 가상 결제: 새로 가입(new)은 009 와 같고, 升级 은 등급만 바꾸고 끝나는 날은 그대로 둔다
create or replace function public.pay_virtual(p_payment uuid, p_method text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  pay public.payments%rowtype;
  pl  public.membership_plans%rowtype;
  m   public.memberships%rowtype;
  bal int;
  exp timestamptz;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  if p_method is null or p_method not in ('alipay', 'wechat') then raise exception 'bad_method'; end if;
  select * into pay from public.payments p where p.id = p_payment and p.user_id = uid for update;
  if pay.id is null then raise exception 'not_found'; end if;
  if pay.status <> 'pending' then raise exception 'not_pending'; end if;
  if pay.created_at < now() - interval '30 minutes' then raise exception 'order_expired'; end if;
  select * into m from public.memberships x where x.user_id = uid and x.expires_at > now() for update;
  if pay.kind = 'upgrade' then
    -- 주문한 뒤 멤버십이 끝났거나 등급이 바뀌었으면 이 차액은 더 이상 맞지 않는다
    if m.user_id is null then raise exception 'not_member'; end if;
    if m.plan_id is distinct from pay.from_plan then raise exception 'plan_changed'; end if;
  elsif m.user_id is not null then
    raise exception 'already_member';
  end if;
  select * into pl from public.membership_plans x where x.id = pay.plan_id;
  update public.payments p set status = 'succeeded', method = p_method, paid_at = now(), closed_at = now() where p.id = pay.id;
  perform public.move_credits(uid, pay.credits, 'topup', null);
  if pay.kind = 'upgrade' then
    exp := m.expires_at;
    update public.memberships x set plan_id = pay.plan_id, payment_id = pay.id where x.user_id = uid;
  else
    exp := now() + make_interval(days => pl.days);
    insert into public.memberships (user_id, plan_id, started_at, expires_at, payment_id)
    values (uid, pay.plan_id, now(), exp, pay.id)
    on conflict (user_id) do update set plan_id = excluded.plan_id, started_at = excluded.started_at,
                                        expires_at = excluded.expires_at, payment_id = excluded.payment_id;
  end if;
  select pr.credits into bal from public.profiles pr where pr.id = uid;
  return jsonb_build_object('ref', pay.provider_ref, 'credits', pay.credits, 'balance', bal, 'expires_at', exp, 'kind', pay.kind);
end;
$$;

revoke execute on function public.start_upgrade(text), public.pay_virtual(uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.start_upgrade(text), public.pay_virtual(uuid, text) to authenticated;

-- 관리 페이지: 「数据」 에 升级 건수, 결제 CSV 에 주문 종류와 이전 등급.
-- 두 함수는 014·015 가 고쳐 둔 것이라, 파일을 통째로 다시 쓰지 않고 지금 정의에서 한 곳만 바꾼다
do $$
declare
  d text;
begin
  d := pg_get_functiondef('public.manage_stats(text, boolean)'::regprocedure);
  if position('''upgrades''' in d) = 0 then
    if position('''paid'', (select count(*) from pays where state = ''succeeded''),' in d) = 0 then raise exception 'manage_stats 의 모양이 예상과 다릅니다'; end if;
    execute replace(d, '''paid'', (select count(*) from pays where state = ''succeeded''),',
                       '''paid'', (select count(*) from pays where state = ''succeeded''), ''upgrades'', (select count(*) from pays where state = ''succeeded'' and kind = ''upgrade''),');
  end if;
  d := pg_get_functiondef('public.manage_export(text, text)'::regprocedure);
  if position('pm.kind' in d) = 0 then
    if position('pm.plan_id as plan, pm.amount_cny,' in d) = 0 then raise exception 'manage_export 의 모양이 예상과 다릅니다'; end if;
    execute replace(d, 'pm.plan_id as plan, pm.amount_cny,', 'pm.plan_id as plan, pm.kind, pm.from_plan, pm.amount_cny,');
  end if;
end;
$$;
