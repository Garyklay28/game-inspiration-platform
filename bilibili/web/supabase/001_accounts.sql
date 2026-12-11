-- CUTSCENE B站 사이트 전용 Supabase 스키마 ① 계정·크레딧
--
-- 적용: Supabase 대시보드 → SQL Editor 에 이 파일 전체를 붙여 넣고 Run. 다시 돌려도 안전하다.
-- 팀 공용 DB(bilibili/supabase/README.md)와는 별개다 — 12/4 교수님 피드백 "각 파트가 자기 Supabase".
-- 유튜브 쪽(youtube/web/supabase/credit_schema.sql)과 달리 로그인은 Supabase Auth 를 그대로 쓴다.
--
-- 크레딧은 사용자가 직접 못 바꾼다: 표는 자기 행 "읽기"만 열어 두고(RLS),
-- 바꾸는 건 security definer 함수(가입 선물, 다음 단계의 작업 생성·환불)와 서버(secret key)뿐이다.

-- 사이트 설정 한 줄: 가입 선물 크레딧, 전체 생성 중지 스위치
create table if not exists public.app_settings (
  id                 int primary key default 1 check (id = 1),
  signup_bonus       int not null default 30 check (signup_bonus >= 0),
  generation_stopped boolean not null default false,
  updated_at         timestamptz not null default now()
);
insert into public.app_settings (id) values (1) on conflict (id) do nothing;

-- 작업 종류별 가격(크레딧). 실제 비용: 기획안 한 번 Claude 약 0.5~1.0 달러 (12/2~12/3 실행 기록)
create table if not exists public.pricing (
  kind     text primary key,          -- plan 기획안 | storyboard 콘티
  credits  int not null check (credits > 0),
  label_zh text not null,
  label_ko text not null
);
insert into public.pricing (kind, credits, label_zh, label_ko) values
  ('plan', 10, '策划案', '기획안'),
  ('storyboard', 5, '分镜', '콘티')
on conflict (kind) do nothing;

-- 사용자 한 명 = auth.users 한 줄 + profiles 한 줄 (잔액)
create table if not exists public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  credits    int not null default 0 check (credits >= 0),
  created_at timestamptz not null default now()
);

-- 크레딧이 바뀔 때마다 한 줄 (잔액은 바뀐 뒤 값도 함께 적어 둔다)
create table if not exists public.credit_ledger (
  id            bigint generated always as identity primary key,
  user_id       uuid not null references public.profiles (id) on delete cascade,
  delta         int not null,
  balance_after int not null,
  reason        text not null check (reason in ('signup_bonus', 'job', 'refund', 'topup', 'admin')),
  job_id        uuid,                 -- 다음 단계(작업 큐)의 jobs.id
  created_at    timestamptz not null default now()
);
create index if not exists credit_ledger_user_idx on public.credit_ledger (user_id, created_at desc);

-- 가입하면 프로필을 만들고 가입 선물을 준다
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  bonus int;
begin
  select coalesce(s.signup_bonus, 0) into bonus from public.app_settings s where s.id = 1;
  bonus := coalesce(bonus, 0);
  insert into public.profiles (id, credits) values (new.id, bonus) on conflict (id) do nothing;
  if bonus > 0 then
    insert into public.credit_ledger (user_id, delta, balance_after, reason)
    values (new.id, bonus, bonus, 'signup_bonus');
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 권한: 읽기만, 자기 것만
alter table public.app_settings  enable row level security;
alter table public.pricing       enable row level security;
alter table public.profiles      enable row level security;
alter table public.credit_ledger enable row level security;

revoke insert, update, delete on public.app_settings, public.pricing, public.profiles, public.credit_ledger
  from anon, authenticated;
grant select on public.app_settings, public.pricing to anon, authenticated;
grant select on public.profiles, public.credit_ledger to authenticated;

drop policy if exists "read settings" on public.app_settings;
create policy "read settings" on public.app_settings for select to anon, authenticated using (true);

drop policy if exists "read pricing" on public.pricing;
create policy "read pricing" on public.pricing for select to anon, authenticated using (true);

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles for select to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "own ledger" on public.credit_ledger;
create policy "own ledger" on public.credit_ledger for select to authenticated
  using ((select auth.uid()) = user_id);
