-- 2026-12-17: 사용자 설문 (017 다음에, 다시 돌려도 안전)
--
-- YouTube 쪽 설문(VOC)과 같은 모양: /survey 에서 써 본 느낌을 묻는다 (5점 문항 + 추천 점수 0~10 + 주관식 셋).
-- 사용자 결정(12/17):
--   · 결과 아래의 세 가지 평가(010_feedback)는 그대로 둔다. 그것은 「이 결과 하나」, 설문은 「전체적으로」 를 묻는다
--   · 로그인하지 않아도 낼 수 있다 (YouTube 와 같다). 로그인했으면 그 계정 번호를 함께 남긴다
-- 마구 내는 것을 막으려고: 로그인한 사람은 24시간에 3번, 로그인하지 않은 응답은 사이트 전체에서 1시간에 60개까지.
-- 집계(관리 페이지 「数据」)에서는 테스트·내부 계정이 낸 응답을 뺀다. 로그인 없이 낸 응답은 누구인지 모르므로 모두 센다.

create table if not exists public.survey_responses (
  id         bigint generated always as identity primary key,
  user_id    uuid references public.profiles (id) on delete set null,  -- 로그인하지 않았으면 비어 있다
  lang       text not null default 'zh' check (lang in ('zh', 'ko')),   -- 낼 때 보던 언어
  experience text not null default '' check (experience in ('', 'none', 'sometimes', 'regular')),
  game       text not null default '' check (char_length(game) <= 80),
  scores     jsonb not null default '{}'::jsonb,                        -- 문항 id → 1~5
  nps        int check (nps between 0 and 10),
  good       text not null default '' check (char_length(good) <= 2000),
  bad        text not null default '' check (char_length(bad) <= 2000),
  wish       text not null default '' check (char_length(wish) <= 2000),
  created_at timestamptz not null default now()
);
create index if not exists survey_responses_at on public.survey_responses (created_at desc);

alter table public.survey_responses enable row level security;  -- 정책 없음: 함수로만
revoke all on table public.survey_responses from anon, authenticated;

-- 5점 문항 id (사이트 src/lib/survey.ts 의 LIKERT 와 같은 순서)
create or replace function public.survey_items()
returns text[] language sql immutable set search_path = '' as $$
  select array['trends', 'plan', 'storyboard', 'film', 'ease', 'speed', 'price']
$$;

-- ── 내기 ─────────────────────────────────────────────
create or replace function public.submit_survey(p_lang text, p_experience text, p_game text, p_scores jsonb, p_nps int,
                                                p_good text, p_bad text, p_wish text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  uid   uuid := auth.uid();
  clean jsonb := '{}'::jsonb;
  k     text;
  v     jsonb;
  new_id bigint;
begin
  -- 점수: 아는 문항, 1~5 정수만 받는다. 3개 이상 골라야 한다 (안 써 본 기능은 비워 둘 수 있게)
  if p_scores is not null and jsonb_typeof(p_scores) = 'object' then
    for k, v in select * from jsonb_each(p_scores) loop
      if k = any (public.survey_items()) and jsonb_typeof(v) = 'number' and (v #>> '{}') ~ '^[1-5]$' then
        clean := clean || jsonb_build_object(k, (v #>> '{}')::int);
      end if;
    end loop;
  end if;
  if (select count(*) from jsonb_object_keys(clean)) < 3 then raise exception 'too_few'; end if;
  if p_nps is not null and p_nps not between 0 and 10 then raise exception 'bad_nps'; end if;
  if char_length(coalesce(p_game, '')) > 80 or char_length(coalesce(p_good, '')) > 2000
     or char_length(coalesce(p_bad, '')) > 2000 or char_length(coalesce(p_wish, '')) > 2000 then
    raise exception 'too_long';
  end if;

  if uid is not null then
    if (select count(*) from public.survey_responses s where s.user_id = uid and s.created_at > now() - interval '24 hours') >= 3 then
      raise exception 'too_many';
    end if;
  elsif (select count(*) from public.survey_responses s where s.user_id is null and s.created_at > now() - interval '1 hour') >= 60 then
    raise exception 'too_many';
  end if;

  insert into public.survey_responses (user_id, lang, experience, game, scores, nps, good, bad, wish)
  values (uid,
          case when p_lang = 'ko' then 'ko' else 'zh' end,
          case when p_experience in ('none', 'sometimes', 'regular') then p_experience else '' end,
          btrim(coalesce(p_game, '')), clean, p_nps,
          btrim(coalesce(p_good, '')), btrim(coalesce(p_bad, '')), btrim(coalesce(p_wish, '')))
  returning id into new_id;
  return new_id;
end;
$$;

-- ── 관리 페이지 「数据」: 집계 ───────────────────────────
-- p_all = true 면 테스트·내부 계정의 응답도 센다. 추천 점수(NPS) = 9~10점 비율 − 0~6점 비율 (−100~100)
create or replace function public.manage_survey(p_token text, p_all boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r   text := public.manage_role(p_token);
  out jsonb;
begin
  with rows as (
    select s.*, sp.who, coalesce(sp.is_test, false) as is_test
      from public.survey_responses s
      left join public.stats_people() sp on sp.user_id = s.user_id
  ),
  kept as (select * from rows where p_all or not is_test),
  np as (select count(*) as n,
                count(*) filter (where nps >= 9) as pro,
                count(*) filter (where nps <= 6) as det
           from kept where nps is not null)
  select jsonb_build_object(
    'n', (select count(*) from kept),
    'signed', (select count(*) from kept where user_id is not null),
    'anon', (select count(*) from kept where user_id is null),
    'hidden', (select count(*) from rows where is_test and not p_all),
    'ko', (select count(*) from kept where lang = 'ko'),
    'items', (select jsonb_agg(jsonb_build_object(
                       'id', i.id,
                       'n', (select count(*) from kept where kept.scores ? i.id),
                       'avg', (select round(avg((kept.scores ->> i.id)::int), 2) from kept where kept.scores ? i.id))
                     order by i.ord)
                from unnest(public.survey_items()) with ordinality as i(id, ord)),
    'nps', (select jsonb_build_object('n', n, 'pro', pro, 'det', det,
                                      'score', case when n > 0 then round(100.0 * (pro - det) / n) end) from np),
    'experience', (select jsonb_build_object(
                     'none', count(*) filter (where experience = 'none'),
                     'sometimes', count(*) filter (where experience = 'sometimes'),
                     'regular', count(*) filter (where experience = 'regular'),
                     'blank', count(*) filter (where experience = '')) from kept),
    'said', coalesce((select jsonb_agg(x order by x.at desc) from (
               select k.created_at as at, k.who, k.is_test as test, k.lang, k.game, k.nps, k.good, k.bad, k.wish
                 from kept k
                where k.good <> '' or k.bad <> '' or k.wish <> ''
                order by k.created_at desc
                limit 40) x), '[]'::jsonb)
  ) into out;
  return out;
end;
$$;

-- ── 관리 페이지 「数据」: CSV (모든 응답, test 칸으로 구분. 이메일은 넣지 않는다) ──
create or replace function public.manage_survey_export(p_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r text := public.manage_role(p_token);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', s.id,
             'at', to_char(s.created_at at time zone 'Asia/Shanghai', 'YYYY-MM-DD HH24:MI:SS'),
             'user', coalesce(sp.who, ''),
             'test', coalesce(sp.is_test, false)::int,
             'lang', s.lang, 'experience', s.experience, 'game', s.game,
             'trends', s.scores -> 'trends', 'plan', s.scores -> 'plan', 'storyboard', s.scores -> 'storyboard',
             'film', s.scores -> 'film', 'ease', s.scores -> 'ease', 'speed', s.scores -> 'speed', 'price', s.scores -> 'price',
             'nps', s.nps, 'good', s.good, 'bad', s.bad, 'wish', s.wish)
           order by s.created_at, s.id)
      from public.survey_responses s
      left join public.stats_people() sp on sp.user_id = s.user_id), '[]'::jsonb);
end;
$$;

-- ── 권한 ──
revoke execute on function public.survey_items(), public.submit_survey(text, text, text, jsonb, int, text, text, text),
  public.manage_survey(text, boolean), public.manage_survey_export(text)
  from public, anon, authenticated, service_role;
grant execute on function public.submit_survey(text, text, text, jsonb, int, text, text, text) to anon, authenticated;
grant execute on function public.manage_survey(text, boolean), public.manage_survey_export(text) to anon, authenticated;
