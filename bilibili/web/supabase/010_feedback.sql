-- 2026-12-15: 사이트 안 고객 의견(VoC) (다시 돌려도 안전)
-- 교수님 과제 「실제 사용자 테스트 보고서와 고객 의견(VoC): 생성 완료율, 소요 시간, 결과물 활용 여부」
-- 사용자 결정: 테스트 참가자에게 따로 설문을 돌리지 않고, 사이트 안에서 결과가 나온 자리에서 바로 묻는다.
--
-- 기획안(콘티까지 끝난 것, jobs.status = 'done') 이나 자동 영상(films.status = 'done') 아래에 세 가지를 묻는다.
--   1) 만족도 1~5
--   2) 쓸 건가: as_is(그대로 쓴다) / edited(고쳐서 쓴다) / no(안 쓴다)  ← 「결과물 활용 여부」
--   3) 한 줄 의견 (선택, 300자까지)
-- 기획안 하나, 영상 하나에 한 줄. 다시 내면 그 줄을 고친다(updated_at).

create table if not exists public.feedback (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  job_id     uuid not null references public.jobs (id) on delete cascade,
  film_id    uuid references public.films (id) on delete cascade,  -- 비어 있으면 기획안에 대한 의견
  rating     int not null check (rating between 1 and 5),
  would_use  text not null check (would_use in ('as_is', 'edited', 'no')),
  comment    text not null default '' check (char_length(comment) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists feedback_one_plan on public.feedback (job_id) where film_id is null;
create unique index if not exists feedback_one_film on public.feedback (film_id) where film_id is not null;

alter table public.feedback enable row level security;
revoke all on table public.feedback from anon, authenticated;
grant select on public.feedback to authenticated;  -- 자기가 낸 답만 (다시 열었을 때 채워 보이려고)
drop policy if exists "own feedback" on public.feedback;
create policy "own feedback" on public.feedback for select to authenticated using ((select auth.uid()) = user_id);

-- 의견 내기 (또는 고치기). 자기 것이고 다 끝난 결과에만
create or replace function public.submit_feedback(p_job uuid, p_film uuid, p_rating int, p_use text, p_comment text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  uid  uuid := auth.uid();
  note text := btrim(coalesce(p_comment, ''));
begin
  if uid is null then raise exception 'not_signed_in'; end if;
  if p_rating is null or p_rating not between 1 and 5 then raise exception 'bad_rating'; end if;
  if p_use is null or p_use not in ('as_is', 'edited', 'no') then raise exception 'bad_use'; end if;
  if char_length(note) > 300 then raise exception 'too_long'; end if;

  if p_film is null then
    if not exists (select 1 from public.jobs j where j.id = p_job and j.user_id = uid and j.status = 'done') then
      raise exception 'not_found';
    end if;
    update public.feedback f set rating = p_rating, would_use = p_use, comment = note, updated_at = now()
     where f.job_id = p_job and f.film_id is null;
    if not found then
      insert into public.feedback (user_id, job_id, rating, would_use, comment) values (uid, p_job, p_rating, p_use, note);
    end if;
  else
    if not exists (select 1 from public.films f where f.id = p_film and f.job_id = p_job and f.user_id = uid and f.status = 'done') then
      raise exception 'not_found';
    end if;
    update public.feedback f set rating = p_rating, would_use = p_use, comment = note, updated_at = now()
     where f.film_id = p_film;
    if not found then
      insert into public.feedback (user_id, job_id, film_id, rating, would_use, comment) values (uid, p_job, p_film, p_rating, p_use, note);
    end if;
  end if;
end;
$$;

revoke execute on function public.submit_feedback(uuid, uuid, int, text, text) from public, anon, authenticated, service_role;
grant execute on function public.submit_feedback(uuid, uuid, int, text, text) to authenticated;
