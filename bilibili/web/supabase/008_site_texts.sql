-- 2026-12-15: 관리 페이지(/manage)에서 메인 사이트와 B站 사이트의 글(중국어·한국어)을 고친다 (다시 돌려도 안전)
-- 사용자 결정: 글만 고친다 / 초안을 미리 보고 「发布」를 눌러야 바뀐다, 발표 기록에서 되돌린다 / 관리 비밀번호 하나로 들어간다
--
-- 비밀 키를 사이트(Vercel)에 두지 않는다. 비밀번호는 해시만 여기에 두고, 맞으면 DB 가 12시간짜리 표(token)를 내준다.
-- 사이트는 그 표를 httpOnly 쿠키에 담아 아래 함수마다 넘기고, 함수가 표를 확인한 뒤에만 고친다.
--
-- 비밀번호는 사용자가 SQL Editor 에서 직접 정한다 (10자 이상, 다시 정하면 모두 로그아웃):
--   select public.set_manage_password('여기에 비밀번호');
-- 그 뒤 SQL Editor 왼쪽 PRIVATE 목록에 남은 그 쿼리는 지운다 (비밀번호 글자가 남지 않게).

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.manage_secret (
  id         int primary key default 1 check (id = 1),
  hash       text not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.manage_sessions (
  token_hash text primary key,
  expires_at timestamptz not null
);
create table if not exists public.manage_fails (at timestamptz not null default now());

-- 초안: 고친 글만 키마다 한 줄. 없으면 코드에 적힌 원래 글이다 (bilibili/web/src/lib/texts.ts)
create table if not exists public.text_drafts (
  key        text primary key check (key ~ '^(main|bili)\.[a-z0-9_.]+$'),
  zh         text not null,
  ko         text not null,
  updated_at timestamptz not null default now()
);
-- 발표 기록: 발표할 때의 초안 전부. 맨 마지막 줄이 지금 사이트에 보이는 글이다
create table if not exists public.text_releases (
  id            bigint generated always as identity primary key,
  texts         jsonb not null,
  note          text,
  restored_from bigint,
  created_at    timestamptz not null default now()
);

-- 정책이 없으니 손님·로그인한 사람 모두 표를 직접 못 읽고 못 쓴다. 아래 함수로만
alter table public.manage_secret enable row level security;
alter table public.manage_sessions enable row level security;
alter table public.manage_fails enable row level security;
alter table public.text_drafts enable row level security;
alter table public.text_releases enable row level security;
revoke all on table public.manage_secret, public.manage_sessions, public.manage_fails, public.text_drafts, public.text_releases
  from anon, authenticated;

create or replace function public.set_manage_password(p_password text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if char_length(coalesce(p_password, '')) < 10 then raise exception 'password_too_short'; end if;
  insert into public.manage_secret (id, hash) values (1, extensions.crypt(p_password, extensions.gen_salt('bf', 10)))
  on conflict (id) do update set hash = excluded.hash, updated_at = now();
  delete from public.manage_sessions;
  delete from public.manage_fails;
end;
$$;

-- 틀리면 예외를 내지 않고 이유를 돌려준다 (예외를 내면 틀린 횟수 기록까지 되돌려진다).
-- 15분 동안 10번 틀리면 15분 동안 아무도 못 들어간다 (주소를 알아도 비밀번호를 맞혀 보기 어렵게)
create or replace function public.manage_login(p_password text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  h   text;
  tok text;
begin
  select s.hash into h from public.manage_secret s where s.id = 1;
  if h is null then return jsonb_build_object('error', 'manage_not_set'); end if;
  delete from public.manage_fails f where f.at < now() - interval '15 minutes';
  if (select count(*) from public.manage_fails) >= 10 then return jsonb_build_object('error', 'manage_locked'); end if;
  if extensions.crypt(coalesce(p_password, ''), h) <> h then
    insert into public.manage_fails default values;
    return jsonb_build_object('error', 'wrong_password');
  end if;
  delete from public.manage_sessions m where m.expires_at < now();
  tok := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.manage_sessions (token_hash, expires_at)
  values (encode(extensions.digest(tok, 'sha256'), 'hex'), now() + interval '12 hours');
  return jsonb_build_object('token', tok);
end;
$$;

create or replace function public.manage_check(p_token text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_token is null or not exists (
    select 1 from public.manage_sessions m
     where m.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') and m.expires_at > now()
  ) then
    raise exception 'manage_signed_out';
  end if;
end;
$$;

create or replace function public.manage_logout(p_token text)
returns void language sql security definer set search_path = '' as $$
  delete from public.manage_sessions m where m.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex');
$$;

create or replace function public.live_texts()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce((select r.texts from public.text_releases r order by r.id desc limit 1), '{}'::jsonb);
$$;

create or replace function public.draft_texts()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(d.key, jsonb_build_object('zh', d.zh, 'ko', d.ko)), '{}'::jsonb) from public.text_drafts d;
$$;

-- 관리 페이지가 한 번에 받는 것: 초안, 지금 보이는 글, 발표 기록(최근 30개)
create or replace function public.manage_texts(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public.manage_check(p_token);
  return jsonb_build_object(
    'drafts', public.draft_texts(),
    'live', public.live_texts(),
    'releases', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'at', r.created_at, 'note', r.note,
                                          'restored_from', r.restored_from,
                                          'count', (select count(*) from jsonb_object_keys(r.texts)))
                       order by r.id desc)
        from (select * from public.text_releases order by id desc limit 30) r), '[]'::jsonb));
end;
$$;

create or replace function public.save_text_draft(p_token text, p_key text, p_zh text, p_ko text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  zh text := btrim(coalesce(p_zh, ''));
  ko text := btrim(coalesce(p_ko, ''));
begin
  perform public.manage_check(p_token);
  if zh = '' or ko = '' then raise exception 'text_empty'; end if;
  if char_length(zh) > 1000 or char_length(ko) > 1000 then raise exception 'text_too_long'; end if;
  insert into public.text_drafts (key, zh, ko) values (p_key, zh, ko)
  on conflict (key) do update set zh = excluded.zh, ko = excluded.ko, updated_at = now();
end;
$$;

-- 원래 글로 돌린다 (초안에서 그 줄을 지운다)
create or replace function public.reset_text_draft(p_token text, p_key text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.manage_check(p_token);
  delete from public.text_drafts d where d.key = p_key;
end;
$$;

-- 아직 발표하지 않은 고침을 모두 버리고, 지금 사이트에 보이는 글로 초안을 맞춘다
create or replace function public.discard_text_drafts(p_token text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.manage_check(p_token);
  delete from public.text_drafts;
  insert into public.text_drafts (key, zh, ko)
  select e.key, e.value ->> 'zh', e.value ->> 'ko' from jsonb_each(public.live_texts()) e;
end;
$$;

create or replace function public.publish_texts(p_token text, p_note text default null)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  t   jsonb;
  rid bigint;
begin
  perform public.manage_check(p_token);
  t := public.draft_texts();
  if t = public.live_texts() then raise exception 'no_change'; end if;
  insert into public.text_releases (texts, note) values (t, nullif(btrim(coalesce(p_note, '')), '')) returning id into rid;
  return rid;
end;
$$;

-- 예전 발표로 되돌린다: 그때의 글을 초안으로 놓고 새 발표로 올린다 (기록은 지우지 않는다)
create or replace function public.restore_text_release(p_token text, p_id bigint)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  t   jsonb;
  rid bigint;
begin
  perform public.manage_check(p_token);
  select r.texts into t from public.text_releases r where r.id = p_id;
  if t is null then raise exception 'not_found'; end if;
  delete from public.text_drafts;
  insert into public.text_drafts (key, zh, ko) select e.key, e.value ->> 'zh', e.value ->> 'ko' from jsonb_each(t) e;
  if t = public.live_texts() then raise exception 'no_change'; end if;
  insert into public.text_releases (texts, restored_from) values (t, p_id) returning id into rid;
  return rid;
end;
$$;

revoke execute on function public.set_manage_password(text), public.manage_check(text), public.draft_texts(),
  public.manage_login(text), public.manage_logout(text), public.live_texts(), public.manage_texts(text),
  public.save_text_draft(text, text, text, text), public.reset_text_draft(text, text), public.discard_text_drafts(text),
  public.publish_texts(text, text), public.restore_text_release(text, bigint)
  from public, anon, authenticated, service_role;
grant execute on function public.live_texts(), public.manage_login(text), public.manage_logout(text), public.manage_texts(text),
  public.save_text_draft(text, text, text, text), public.reset_text_draft(text, text), public.discard_text_drafts(text),
  public.publish_texts(text, text), public.restore_text_release(text, bigint)
  to anon, authenticated;
