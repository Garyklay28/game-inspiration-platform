-- 2026-12-16: 회원 탈퇴 (012 다음에, 다시 돌려도 안전)
--
-- 이용약관 제6조 「설정 메뉴에서 언제든 탈퇴」 를 실제로 만든다. 사용자가 고른 방식:
--   · 바로 지운다: 로그인 계정(이메일·비밀번호·로그인 기록) — auth.users 한 줄과 거기에 딸린 것들
--   · 남긴다: 생성 기록·가상 결제·크레딧 내역·평가. 다만 어느 사람의 것인지 알 수 없게 된다
--     (profiles 한 줄은 이메일 없는 무작위 번호로만 남는다). 그래서 「数据」 의 숫자와 U 번호가 바뀌지 않는다.
--   · 만든 영상 파일: 보관 기간을 지금으로 당겨서, 작업자가 다음에 돌 때 지운다 (expired_films)
--   · 확인 말 「注销」 또는 「탈퇴」 를 그대로 적어야 한다. 만드는 중인 작업이 있으면 끝난 뒤에 할 수 있다.

-- 1) 로그인 계정을 지워도 프로필(=기록의 주인 번호)은 남도록, profiles → auth.users 연결을 끊는다
do $$
declare
  c text;
begin
  for c in
    select conname from pg_constraint
     where conrelid = 'public.profiles'::regclass and contype = 'f' and confrelid = 'auth.users'::regclass
  loop
    execute format('alter table public.profiles drop constraint %I', c);
  end loop;
end;
$$;

alter table public.profiles add column if not exists deleted_at timestamptz;  -- 탈퇴한 때 (관리 페이지에 「已注销」 로 보인다)

-- 2) 탈퇴: 로그인한 본인만, 자기 계정만
create or replace function public.delete_my_account(p_confirm text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  if coalesce(btrim(p_confirm), '') not in ('注销', '탈퇴') then raise exception 'bad_confirm'; end if;
  if exists (select 1 from public.jobs j where j.user_id = uid and j.status in ('queued', 'running'))
     or exists (select 1 from public.films f where f.user_id = uid and f.status in ('queued', 'running')) then
    raise exception 'busy';  -- 작업자가 아직 쓰고 있다
  end if;

  -- 테스트 계정(.test 이메일)이었다는 표시는 이메일이 사라진 뒤에도 남긴다 (집계에서 계속 뺀다)
  insert into public.internal_accounts (user_id)
    select u.id from auth.users u where u.id = uid and u.email ilike '%.test'
  on conflict (user_id) do nothing;

  -- 승인을 기다리던 기획안은 「그만둠」 으로 닫는다 (집계의 「正在做」 에 남지 않게)
  update public.jobs set status = 'cancelled', updated_at = now(), finished_at = now()
   where user_id = uid and status = 'awaiting';
  -- 만든 영상 파일은 작업자가 다음에 돌 때 지운다
  update public.films set expires_at = least(expires_at, now() - interval '1 second')
   where user_id = uid and status = 'done' and files_deleted_at is null;

  update public.profiles set deleted_at = now() where id = uid;
  delete from auth.users where id = uid;  -- 이메일·비밀번호·로그인 세션이 함께 지워진다
end;
$$;
revoke execute on function public.delete_my_account(text) from public, anon;
grant execute on function public.delete_my_account(text) to authenticated;
