-- 2026-12-17: 문의 게시판 (016 다음에, 다시 돌려도 안전)
--
-- YouTube 쪽 문의 게시판과 같은 흐름: 사용자가 /support 에서 문의를 남기면 접수 → 처리 중 → 답변 완료로 바뀌고,
-- 팀이 관리 페이지 「咨询」 칸에서 답변(사용자에게 보임)과 내부 메모(관리 페이지에서만 보임)를 적는다.
-- 사용자 결정(12/17): 문의는 본인과 팀만 본다 (다른 사용자에게는 보이지 않는다).
--   · 로그인한 사람만 남길 수 있다. 하루(24시간)에 5건까지 (마구 남기는 것을 막는다)
--   · 표는 사이트(공개 키)에서 직접 읽거나 쓰지 못한다. 아래 함수로만 다룬다
--   · 탈퇴해도 문의 기록은 남지만 누구 것인지 알 수 없게 된다 (013 과 같다: profiles 한 줄만 번호로 남는다)

create table if not exists public.support_tickets (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  category   text not null check (category in ('plan', 'film', 'credits', 'account', 'bug', 'other')),
  title      text not null check (char_length(title) between 1 and 120),
  body       text not null check (char_length(body) between 1 and 4000),
  status     text not null default 'open' check (status in ('open', 'working', 'answered')),
  reply      text not null default '' check (char_length(reply) <= 4000),  -- 사용자에게 보이는 팀 답변
  memo       text not null default '' check (char_length(memo) <= 2000),   -- 관리 페이지에서만 보이는 내부 메모
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  replied_at timestamptz
);
create index if not exists support_tickets_user on public.support_tickets (user_id, created_at desc);

alter table public.support_tickets enable row level security;  -- 정책 없음: 함수로만
revoke all on table public.support_tickets from anon, authenticated;

-- ── 사용자 쪽 ─────────────────────────────────────────
-- 문의 남기기. 새 문의 번호를 돌려준다
create or replace function public.submit_ticket(p_category text, p_title text, p_body text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  uid   uuid := auth.uid();
  t     text := btrim(coalesce(p_title, ''));
  b     text := btrim(coalesce(p_body, ''));
  new_id bigint;
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  if p_category is null or p_category not in ('plan', 'film', 'credits', 'account', 'bug', 'other') then raise exception 'bad_category'; end if;
  if t = '' or b = '' then raise exception 'empty'; end if;
  if char_length(t) > 120 or char_length(b) > 4000 then raise exception 'too_long'; end if;
  if (select count(*) from public.support_tickets s
       where s.user_id = uid and s.created_at > now() - interval '24 hours') >= 5 then
    raise exception 'too_many';
  end if;
  insert into public.support_tickets (user_id, category, title, body) values (uid, p_category, t, b)
  returning id into new_id;
  return new_id;
end;
$$;

-- 내 문의 목록 (새 것부터). 내부 메모는 넣지 않는다
create or replace function public.my_tickets()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', s.id, 'category', s.category, 'title', s.title, 'body', s.body, 'status', s.status,
           'reply', nullif(s.reply, ''), 'created_at', s.created_at, 'replied_at', s.replied_at)
         order by s.created_at desc, s.id desc), '[]'::jsonb)
    from public.support_tickets s
   where auth.uid() is not null and s.user_id = auth.uid();
$$;

-- ── 관리 페이지 「咨询」 ─────────────────────────────────
-- 모든 문의 (답변 기다리는 것 먼저, 그 안에서 오래된 것 먼저). 읽기 전용 표도 볼 수 있고, 이메일은 관리 표에만 (가려서)
create or replace function public.manage_tickets(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r text := public.manage_role(p_token);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', s.id, 'who', sp.who, 'test', sp.is_test, 'deleted', p.deleted_at is not null,
             'email', case when r = 'admin' and u.email is not null
                           then left(split_part(u.email, '@', 1), 2) || '***@' || split_part(u.email, '@', 2) end,
             'category', s.category, 'title', s.title, 'body', s.body, 'status', s.status,
             'reply', s.reply, 'memo', s.memo, 'created_at', s.created_at, 'replied_at', s.replied_at)
           order by (s.status = 'answered'), case when s.status = 'answered' then s.updated_at end desc, s.created_at, s.id)
      from public.support_tickets s
      join public.profiles p on p.id = s.user_id
      join public.stats_people() sp on sp.user_id = s.user_id
      left join auth.users u on u.id = s.user_id), '[]'::jsonb);
end;
$$;

-- 상태·답변·메모 저장 (관리 표만). 「답변 완료」 는 답변이 있어야 한다
create or replace function public.manage_ticket_save(p_token text, p_id bigint, p_status text, p_reply text, p_memo text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  rep text := btrim(coalesce(p_reply, ''));
  mem text := btrim(coalesce(p_memo, ''));
  prev text;
begin
  perform public.manage_check(p_token);
  if p_status is null or p_status not in ('open', 'working', 'answered') then raise exception 'bad_status'; end if;
  if char_length(rep) > 4000 or char_length(mem) > 2000 then raise exception 'too_long'; end if;
  if p_status = 'answered' and rep = '' then raise exception 'need_reply'; end if;
  select s.reply into prev from public.support_tickets s where s.id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  update public.support_tickets
     set status = p_status, reply = rep, memo = mem, updated_at = now(),
         replied_at = case when rep = '' then null when rep <> prev then now() else replied_at end
   where id = p_id;
end;
$$;

-- ── 권한 ──
revoke execute on function public.submit_ticket(text, text, text), public.my_tickets(),
  public.manage_tickets(text), public.manage_ticket_save(text, bigint, text, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.submit_ticket(text, text, text), public.my_tickets() to authenticated;
grant execute on function public.manage_tickets(text), public.manage_ticket_save(text, bigint, text, text, text) to anon, authenticated;
