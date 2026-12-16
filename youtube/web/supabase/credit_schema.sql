-- 유튜브 쪽 결제/크레딧 전용 스키마. ../../db/schema.sql(기획안 13장, 팀 공용 DB)와는
-- 별개다 — 12/4 교수님 피드백: "공동 DB 필요 없음, 각자 Supabase 쓰면 됨"에 따라
-- 유튜브 파트 전용 Supabase 프로젝트에만 적용한다.
--
-- 적용 전 체크:
-- - pgcrypto 확장 (BYOK 키 암호화용): create extension if not exists pgcrypto;
-- - service role 키는 서버에서만 쓴다 (AGENTS.md 14번 규칙과 동일).

create table if not exists users (
  id          uuid primary key default gen_random_uuid(),
  email       text unique not null,
  display_name text,
  created_at  timestamptz not null default now()
);

create table if not exists pricing_tiers (
  id          text primary key,              -- 'free' | 'plus' | 'pro'
  name        text not null,
  price_krw   integer,                       -- null = 무료
  credits     integer not null,
  created_at  timestamptz not null default now()
);

create table if not exists credit_balances (
  user_id     uuid primary key references users(id) on delete cascade,
  tier_id     text not null references pricing_tiers(id),
  balance     integer not null default 0,
  updated_at  timestamptz not null default now()
);

create table if not exists credit_usage_log (
  id            bigserial primary key,
  user_id       uuid not null references users(id) on delete cascade,
  action        text not null check (action in ('video_edit', 'thumbnail_gen', 'script_gen')),
  credits_used  integer not null,
  run_id        text,                        -- runs/<run_id> 와 연결 (있으면)
  created_at    timestamptz not null default now()
);

-- 결제(토큰/크레딧 충전) 기록. 실제 PG 웹훅이 여기에 insert 한다.
create table if not exists payments (
  id            bigserial primary key,
  -- 12/15: 아직 로그인이 없어 결제 시점에 user_id를 채울 방법이 없다(app/db.ts의
  -- recordVirtualPayment가 user_id 없이 insert함). nullable로 바꿔 실 삽입이
  -- not-null 제약에 막히지 않게 한다 — 로그인 붙이면 다시 not null로.
  user_id       uuid references users(id) on delete cascade,
  provider      text not null check (provider in ('google_pay_link', 'alipay', 'wechat_pay', 'kakao_pay')),
  amount_krw    integer not null,
  credits_granted integer not null,
  provider_ref  text,                        -- PG사 거래 ID
  status        text not null default 'pending' check (status in ('pending', 'succeeded', 'failed')),
  -- 12/15: 월 구독인지 추가 크레딧 구매인지, 무엇을 샀는지(요금제 id 또는 팩 id).
  kind          text check (kind in ('subscription', 'topup')),
  item          text,
  created_at    timestamptz not null default now()
);

-- BYOK 폴백용 사용자 API 키. 반드시 암호화해서 저장 (평문 금지).
create table if not exists user_api_keys (
  user_id       uuid primary key references users(id) on delete cascade,
  encrypted_key bytea not null,              -- pgp_sym_encrypt(key, app_secret) 로 저장
  provider      text not null default 'openai',
  created_at    timestamptz not null default now()
);

-- 결제 후 "이 게임으로 쇼츠 만들어주세요" 신청. admin_page_requirements.md #4
-- (사용자별 생성물 갤러리·다운로드)의 고객 쪽 입구 — 12/15: 결제가 끝난 뒤
-- 실제로 쓸 수 있는 경로가 없다는 지적 반영. 로그인 없이 결제 때 적은 이메일로
-- 본인 신청만 조회한다. 실제 생성·최종본 공개 승인은 사람이 한다(AGENTS.md).
create table if not exists service_requests (
  id               bigserial primary key,
  email            text not null,
  game             text not null,
  note             text,
  credits_reserved integer not null default 0,
  status           text not null default '접수됨' check (status in ('접수됨', '작업중', '완료')),
  video_url        text,
  -- 12/15: 고객이 신청할 때 직접 올린 원본 녹화 — Storage(yt-recordings, 비공개)의
  -- 객체 경로. video_url도 완성본을 그 버킷에 올리면 같은 방식(경로)으로 저장된다.
  recording_path   text,
  -- 12/15: 신청 폼에서 "녹화 영상을 올릴 건가요?" 질문의 답. 'no'인데 그대로
  -- 진행하면(화질 경고 확인 후) 녹화 대신 이미지로 제작 — image_paths에 담는다.
  wants_recording  text check (wants_recording in ('yes', 'no')),
  image_paths      jsonb,  -- 녹화 없이 진행할 때 올린 이미지들의 Storage 경로 배열
  -- 12/15: 자동 제작 워커(youtube/auto/worker.py) 상태·결과.
  auto_status      text check (auto_status in ('running', 'done', 'failed')),
  auto_error       text,
  auto_cost_krw    numeric,  -- 이 신청에 쓴 Claude API 비용(원, 추정)
  edit_path        text,     -- 편집 기준 파일(edit.json)의 Storage 경로
  -- 12/15: 고객이 편집 화면에서 내보내기를 누르면 수정본 경로가 들어가고, 워커가 다시
  -- 렌더한 뒤 비운다.
  rerender_edit_path text,
  created_at       timestamptz not null default now()
);

-- 긴급 생성중지 플래그. Admin 페이지의 "전체 생성 중지" 버튼이 여기를 갱신.
create table if not exists service_status (
  id                 int primary key default 1 check (id = 1),  -- 싱글턴 행
  generation_stopped boolean not null default false,
  updated_by         text,
  updated_at         timestamptz not null default now()
);

insert into pricing_tiers (id, name, price_krw, credits) values
  ('free', 'Free', null, 20),
  ('plus', 'Plus', 9900, 300),
  ('pro',  'Pro',  29900, 1200)
on conflict (id) do nothing;

insert into service_status (id, generation_stopped) values (1, false)
on conflict (id) do nothing;

-- 12/16: 문의 게시판 (교수님 피드백). 상태: 접수 → 처리 중 → 답변 완료.
-- admin_memo 는 관리자만 보는 내부 메모다(사용자 화면으로 내보내지 않는다).
create table if not exists support_tickets (
  id bigint generated always as identity primary key,
  email text not null,
  category text not null default '기타',
  title text not null,
  body text not null,
  status text not null default '접수',
  admin_reply text,
  admin_memo text,
  created_at timestamptz not null default now(),
  replied_at timestamptz
);
create index if not exists support_tickets_email_idx on support_tickets (email);
alter table support_tickets enable row level security;

-- 12/16: 사용자 설문(VOC). scores 는 문항 id → 1~5 점, nps 는 0~10.
create table if not exists survey_responses (
  id bigint generated always as identity primary key,
  email text,
  experience text not null default '',
  game text not null default '',
  scores jsonb not null default '{}'::jsonb,
  nps int,
  good text not null default '',
  bad text not null default '',
  wish text not null default '',
  created_at timestamptz not null default now()
);
alter table survey_responses enable row level security;

-- 12/17: 기획안을 먼저 확인하고 확정한 뒤 영상을 만들지(기본 true), 바로 영상까지 만들지(false).
alter table service_requests add column if not exists wants_review boolean not null default true;
-- 자동 제작 상태에 planned(기획안 확정 대기)·confirmed(확정, 제작 대기)를 추가한다.
alter table service_requests drop constraint if exists service_requests_auto_status_check;
alter table service_requests add constraint service_requests_auto_status_check
  check (auto_status in ('running', 'planned', 'confirmed', 'done', 'failed'));
