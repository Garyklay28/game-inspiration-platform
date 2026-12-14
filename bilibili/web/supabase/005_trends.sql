-- CUTSCENE B站 사이트 전용 Supabase 스키마 ⑤ 오늘의 트렌드를 매일 자동으로 바꾼다
--
-- 적용: 004_films.sql 다음에, SQL Editor 에 이 파일 전체를 붙여 넣고 Run. 다시 돌려도 안전하다.
-- 테스트: 005_trends.test.mjs (네트워크 없이 로컬 PGlite 로 실행)
--
-- 흐름: Aside 크롤러(매일 아침) → 작업자(Mac)가 새 파일을 보고 점수 계산(LLM 없음, 무료) → put_trends → 사이트가 가장 최근 날짜를 읽음
-- 누구나 보는 공개 데이터(B站 인기 영상·핫서치와 우리 점수)라 로그인 없이 읽을 수 있다. 쓰는 것은 작업자만 한다.

create table if not exists public.trend_snapshots (
  day        date primary key,  -- 데이터 날짜 (크롤러 파일 이름의 날짜)
  data       jsonb not null check (case when jsonb_typeof(data -> 'games') = 'array' then jsonb_array_length(data -> 'games') > 0 else false end),
  updated_at timestamptz not null default now()
);

-- 같은 날짜를 다시 보내면 바꿔 쓴다 (크롤러가 하루에 두 번 돌 수 있다)
create or replace function public.put_trends(p_day date, p_data jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
  -- 앞날의 날짜가 한 번 들어가면 그날까지 계속 맨 위에 남는다
  if p_day is null or p_day > (now() at time zone 'Asia/Shanghai')::date + 1 then raise exception 'bad_day'; end if;
  insert into public.trend_snapshots (day, data) values (p_day, p_data)
  on conflict (day) do update set data = excluded.data, updated_at = now();
end;
$$;

alter table public.trend_snapshots enable row level security;
revoke all on public.trend_snapshots from public, anon, authenticated;
grant select on public.trend_snapshots to anon, authenticated;
drop policy if exists "read trends" on public.trend_snapshots;
create policy "read trends" on public.trend_snapshots for select to anon, authenticated using (true);

revoke execute on function public.put_trends(date, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.put_trends(date, jsonb) to service_role;
