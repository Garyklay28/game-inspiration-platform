-- 2026-12-15: 월 멤버십 + 가상(模拟) 결제 (다시 돌려도 안전)
-- 교수님 과제 「수익화 검증」: 실제 결제(PG)는 서류가 필요해 가상 결제로 대신한다.
-- 사용자 결정: 월 멤버십 / 가상 수납대(支付宝·微信 중 고르고 「确认支付」) / 결제 기록은 VIRTUAL- 로 시작해 실거래와 구분.
--
-- 흐름: 가격 페이지에서 등급을 고름 → start_checkout (주문, pending) → 수납대에서 pay_virtual (succeeded)
--       → 그 등급의 크레딧이 한 번에 들어오고(credit_ledger 'topup'), 멤버십이 30일 이어진다.
-- 가격 페이지를 본 것(note_pricing_view) → 주문 → 결제 로 전환율을 잴 수 있다.
--
-- 가상 크레딧도 실제 Claude 비용을 쓰게 하므로 막아 둔다: 멤버십 기간 안에는 다시 살 수 없고(한 계정 30일에 최대 300),
-- 하루 주문은 10건까지, 하루 Claude 비용 한도(cost_today)도 그대로 적용된다.

-- 등급: 가격은 위안(CNY). 원가 근거는 docs/monetization_validation_bilibili.md
create table if not exists public.membership_plans (
  id        text primary key check (id ~ '^[a-z]+$'),
  name_zh   text not null,
  name_ko   text not null,
  price_cny numeric(10, 2) not null check (price_cny > 0),
  credits   int not null check (credits > 0),
  days      int not null default 30 check (days > 0),
  sort      int not null default 0,
  active    boolean not null default true
);
insert into public.membership_plans (id, name_zh, name_ko, price_cny, credits, days, sort) values
  ('starter', '入门', '입문', 29, 50, 30, 1),
  ('plus', '进阶', '플러스', 59, 125, 30, 2),
  ('pro', '专业', '프로', 129, 300, 30, 3)
on conflict (id) do nothing;

-- 결제(주문) 한 건 = 한 줄. 30분 안에 결제하지 않은 pending 은 화면과 CSV 에서 「过期」로 본다
create table if not exists public.payments (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles (id) on delete cascade,
  plan_id      text not null references public.membership_plans (id),
  amount_cny   numeric(10, 2) not null,
  credits      int not null,
  method       text check (method in ('alipay', 'wechat')),
  status       text not null default 'pending' check (status in ('pending', 'succeeded', 'cancelled', 'expired')),
  provider_ref text not null unique check (provider_ref like 'VIRTUAL-%'),  -- 실제 거래가 아님
  created_at   timestamptz not null default now(),
  paid_at      timestamptz,
  closed_at    timestamptz
);
create index if not exists payments_user_idx on public.payments (user_id, created_at desc);

-- 지금 멤버십 (한 사람 한 줄)
create table if not exists public.memberships (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  plan_id    text not null references public.membership_plans (id),
  started_at timestamptz not null,
  expires_at timestamptz not null,
  payment_id uuid references public.payments (id) on delete set null
);

-- 가격 페이지를 본 날 (로그인한 사람만, 하루 한 줄)
create table if not exists public.site_events (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  kind       text not null check (kind in ('pricing_view')),
  day        date not null default ((now() at time zone 'Asia/Shanghai')::date),
  created_at timestamptz not null default now(),
  unique (user_id, kind, day)
);

alter table public.membership_plans enable row level security;
alter table public.payments enable row level security;
alter table public.memberships enable row level security;
alter table public.site_events enable row level security;
revoke all on table public.membership_plans, public.payments, public.memberships, public.site_events from anon, authenticated;
grant select on public.membership_plans to anon, authenticated;
grant select on public.payments, public.memberships to authenticated;

drop policy if exists "read plans" on public.membership_plans;
create policy "read plans" on public.membership_plans for select to anon, authenticated using (active);
drop policy if exists "own payments" on public.payments;
create policy "own payments" on public.payments for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "own membership" on public.memberships;
create policy "own membership" on public.memberships for select to authenticated using ((select auth.uid()) = user_id);

-- 주문 만들기: 등급을 고르면 pending 한 건. 예전 pending 은 닫는다
create or replace function public.start_checkout(p_plan text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  pl  public.membership_plans%rowtype;
  pid uuid;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  select * into pl from public.membership_plans m where m.id = p_plan and m.active;
  if pl.id is null then raise exception 'not_found'; end if;
  if exists (select 1 from public.memberships m where m.user_id = uid and m.expires_at > now()) then
    raise exception 'already_member';
  end if;
  if (select count(*) from public.payments p where p.user_id = uid and p.created_at > now() - interval '1 day') >= 10 then
    raise exception 'too_many_orders';
  end if;
  update public.payments p set status = 'expired', closed_at = now() where p.user_id = uid and p.status = 'pending';
  insert into public.payments (user_id, plan_id, amount_cny, credits, provider_ref)
  values (uid, pl.id, pl.price_cny, pl.credits, 'VIRTUAL-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)))
  returning id into pid;
  return pid;
end;
$$;

-- 가상 결제: 돈은 움직이지 않는다. 크레딧을 넣고 멤버십을 시작한다
create or replace function public.pay_virtual(p_payment uuid, p_method text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  pay public.payments%rowtype;
  pl  public.membership_plans%rowtype;
  bal int;
  exp timestamptz;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  if p_method is null or p_method not in ('alipay', 'wechat') then raise exception 'bad_method'; end if;
  select * into pay from public.payments p where p.id = p_payment and p.user_id = uid for update;
  if pay.id is null then raise exception 'not_found'; end if;
  if pay.status <> 'pending' then raise exception 'not_pending'; end if;
  if pay.created_at < now() - interval '30 minutes' then raise exception 'order_expired'; end if;
  if exists (select 1 from public.memberships m where m.user_id = uid and m.expires_at > now()) then
    raise exception 'already_member';
  end if;
  select * into pl from public.membership_plans m where m.id = pay.plan_id;
  update public.payments p set status = 'succeeded', method = p_method, paid_at = now(), closed_at = now() where p.id = pay.id;
  perform public.move_credits(uid, pay.credits, 'topup', null);
  exp := now() + make_interval(days => pl.days);
  insert into public.memberships (user_id, plan_id, started_at, expires_at, payment_id)
  values (uid, pay.plan_id, now(), exp, pay.id)
  on conflict (user_id) do update set plan_id = excluded.plan_id, started_at = excluded.started_at,
                                      expires_at = excluded.expires_at, payment_id = excluded.payment_id;
  select pr.credits into bal from public.profiles pr where pr.id = uid;
  return jsonb_build_object('ref', pay.provider_ref, 'credits', pay.credits, 'balance', bal, 'expires_at', exp);
end;
$$;

create or replace function public.cancel_checkout(p_payment uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  update public.payments p set status = 'cancelled', closed_at = now()
   where p.id = p_payment and p.user_id = auth.uid() and p.status = 'pending';
  if not found then raise exception 'not_pending'; end if;
end;
$$;

create or replace function public.note_pricing_view()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return; end if;
  insert into public.site_events (user_id, kind) values (auth.uid(), 'pricing_view') on conflict do nothing;
end;
$$;

revoke execute on function public.start_checkout(text), public.pay_virtual(uuid, text), public.cancel_checkout(uuid), public.note_pricing_view()
  from public, anon, authenticated, service_role;
grant execute on function public.start_checkout(text), public.pay_virtual(uuid, text), public.cancel_checkout(uuid), public.note_pricing_view()
  to authenticated;
