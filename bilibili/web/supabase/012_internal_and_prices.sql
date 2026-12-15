-- 2026-12-15: 내부 계정 표시 + 멤버십 가격 조정 (011 다음에, 다시 돌려도 안전)
--
-- 1) 내부 계정: 우리가 개발·시연에 쓰는 계정. 「数据」 집계에서 테스트 계정(.test 이메일)처럼 빼고, CSV 에는 test=1 로 적는다.
--    표에 넣는 일은 Supabase SQL 편집기에서만 한다(이 파일에는 누구인지 적지 않는다). 사이트·공개 키로는 읽지도 쓰지도 못한다.
--      insert into public.internal_accounts (user_id) select distinct user_id from public.jobs where id::text like '<작업 번호 앞 8자리>%' on conflict do nothing;
--
-- 2) 가격: 영상 1건 원가(2026-12-15 실제 기록 중앙값: 기획안+콘티 $0.914 + 영상 $0.356 = $1.27, 1달러 ≈ 6.7위안 → 약 ¥8.51)에
--    모든 등급의 이익률이 65% 이상이 되도록 올린다. 영상 1건 판매가 ≥ 8.51 / 0.35 ≈ ¥24.31.
--      입문 50 크레딧(2건) ¥49 → 1건 ¥24.50, 65.3%
--      플러스 125 크레딧(5건) ¥122 → 1건 ¥24.40, 65.1%
--      프로 300 크레딧(12건) ¥292 → 1건 ¥24.33, 65.0%
--    큰 등급일수록 1건 값이 같거나 조금 싸다. 이미 끝난 가상 결제(payments)의 금액은 바꾸지 않는다.

create table if not exists public.internal_accounts (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.internal_accounts enable row level security;  -- 정책 없음: 사이트에서는 아무도 못 본다
revoke all on table public.internal_accounts from anon, authenticated;

-- 011 의 사람 목록에 내부 계정을 더한다 (is_test = .test 이메일 또는 내부 계정)
create or replace function public.stats_people()
returns table (user_id uuid, who text, is_test boolean)
language sql stable security definer set search_path = '' as $$
  select p.id,
         'U' || lpad((row_number() over (order by p.created_at, p.id))::text, 3, '0'),
         coalesce(u.email ilike '%.test', false) or exists (select 1 from public.internal_accounts i where i.user_id = p.id)
    from public.profiles p
    left join auth.users u on u.id = p.id;
$$;
revoke execute on function public.stats_people() from public, anon, authenticated, service_role;

update public.membership_plans set price_cny = 49 where id = 'starter';
update public.membership_plans set price_cny = 122 where id = 'plus';
update public.membership_plans set price_cny = 292 where id = 'pro';
