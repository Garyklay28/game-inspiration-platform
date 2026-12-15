# 팀 아키텍처 — 총괄 슈퍼바이저 + 플랫폼별 서브 슈퍼바이저

> 분기·에이전트 하나하나까지 내려간 그림은 [structure.md](structure.md) (상세 구조도 30개)에 있습니다.

## 1. 계층

```mermaid
flowchart TD
    U[크리에이터 / Next.js 화면] -->|TeamTask| TS[팀 총괄 슈퍼바이저<br/>team_supervisor · 코드 라우터]
    TS -->|BiliTask| BS[빌리빌리 서브 슈퍼바이저<br/>bilibili/ · Claude API]
    TS -->|YouTubeTask 대응 intent| YT[YouTube 파이프라인<br/>youtube/ · Claude Code]
    U -->|B站 웹사이트에서 직접| SITE[B站 웹사이트 · Supabase<br/>작업용 Mac 의 사이트 작업자]
    SITE -->|사이트 작업| BS
    BS --> BW["1 수집 · 2 정규화 · 3 점수화 코드만 ·<br/>4 분석 · 5 기획안 LangGraph · 6 성과 기록 ·<br/>7 사람 승인·8 영상 해부 선택 · 장기 기억 data/wiki"]
    BS --> BF["자동 영상: 9 소재 · 10 연출 · 11 녹화<br/>→ AI 음성·렌더 → MP4"]
    ASIDE["Aside 브라우저 수집 JSON·CSV"] --> BS
    YT --> YW[trend-analyst · plan-writer · plan-validator ·<br/>script-writer · qa-reviewer · performance-analyst]
    BS -->|BiliReport| TS
    YT -->|runs/id/report.json| TS
    TS -->|TeamReport| U
    BS -. overseas_trend_cards .-> YT
    TP[TikTok 서브 슈퍼바이저<br/>2026-12 중단] -.-> TS
```

## 2. 총괄 슈퍼바이저가 LLM 을 쓰지 않는 이유

- 어느 플랫폼에 보낼지는 팀 intent 표(`contracts.INTENT_MAP`)로 결정된다. 판단할 거리가 없다.
- 판단이 필요한 일(분석·기획·검증)은 각 서브 슈퍼바이저가 이미 한다. 총괄이 다시 LLM 으로 요약하면 비용만 늘고 숫자 전사 오류 위험이 생긴다.
- YouTube 의 LLM 단계는 Claude Code 안에서만 돌아 총괄에서 실행할 수 없다.

## 3. 두 파트의 차이와 흡수 방법

| 항목 | 빌리빌리 | YouTube | 총괄에서 |
|---|---|---|---|
| 에이전트 실행 | Anthropic SDK tool-use 루프 (Python) | Claude Code 서브에이전트 + 스킬 | 빌리빌리는 호출, YouTube 는 실행 결과 읽기 |
| 보고서 | `BiliReport` | `YouTubeReport` | `TeamReport.platforms.<p>.report` 에 원본 보존 |
| 기획안 언어 | 간체 중국어 (`*_zh`) | 한국어 | `team-plan-view-v1` (text + language) |
| 내용 유형 | 攻略·实况·分析·评测 | 공략·실황·분석·리뷰·밈·하이라이트 | guide · lets_play · analysis · review · meme_highlight |
| 훅 | 先看结果·提问·挑战/反转 | 결과 먼저·질문·도전/반전 | result_first · question · challenge_twist |
| 구간 | 开场·问题·正文·CTA·结尾 | 훅·문제·본문·CTA·엔딩 | hook · problem · body · cta · ending |
| 점수 | `score_reference.score` | `score_reference.topic_score` | `score.value` (플랫폼 간 비교 안 함) |
| 썸네일 | 문구·스타일 (`thumbnail_brief`) | 문구·스타일 + 이미지 생성 프롬프트 → 이미지 생성(설정 시 OpenAI, 과금)·문구 합성 | `thumbnail` (`image_prompt` 포함, 없으면 null) |
| 팀 DB 저장 | `bili_agent/tools/team_db.py` (`platform='bilibili'`) | `yt_pipeline/db.py` (`platform='youtube'`) | 같은 13장 테이블, 스키마 원본 `youtube/db/schema.sql` |
| 플랫폼 고유 | 공식 활동 ID, 태그 | 쇼츠 포맷, 해시태그, 샷 리스트, 근거 경로 | `extras` 에 그대로 보존 |

어댑터(`team_supervisor/plan_adapter.py`)는 모르는 유형 이름을 버리지 않고 `unknown:<이름>` 으로 남기고 경고를 낸다.

## 4. 공통 원칙 (두 파트 모두)

- 숫자는 코드가, 해석은 LLM 이. 점수·배수·중앙값은 결정적 코드로 계산.
- 점수는 정렬 참고용, 조회수 예측 아님. 예측 표현은 정규식으로 차단.
- 코드 규칙 검사 + LLM 의미 검토 2단 검증, 수정 횟수 상한.
- 데이터 출처(live / snapshot / sample) 기록. YouTube 샘플 데이터는 총괄 보고서에도 경고로 전달.

## 5. 장애 격리

한 플랫폼이 실패(API 키 없음, 실행 기록 없음, 예외)해도 다른 플랫폼 결과는 그대로 보고한다. 상태: `ok` / `no_run` / `unsupported` / `error`.

## 6. 웹사이트 — 실제 서비스

| 사이트 | 주소 | 코드 |
|---|---|---|
| 팀 메인 | https://cutscene-eight.vercel.app | `web/` |
| B站 버전 | https://cutscene-bilibili.vercel.app | `bilibili/web/` (Next.js + Supabase) |
| YouTube 버전 | https://game-inspiration-platform.vercel.app/youtube | `youtube/web/` |

**B站 사이트의 동작**

- **웹사이트와 DB**
  - 웹사이트(Vercel)는 화면만 맡는다.
  - 크레딧·작업·결제·평가는 Supabase 의 DB 함수가 처리한다. 브라우저에는 publishable key 만 나간다.
- **사이트 작업자(작업용 Mac)**
  - `python main.py site-worker` 가 DB 에서 작업을 가져가 빌리빌리 서브 슈퍼바이저를 그대로 실행한다.
  - 사람 승인은 n8n 대신 사이트 화면에서 받는다.
  - 기획안과 자동 영상은 따로 도는 두 줄에서 동시에 만든다.
  - secret key 는 이 Mac 에만 있다.
- **자동 영상**
  - 승인된 分镜 을 에이전트 9(소재) → AI 음성(로컬) → 10(연출) → 11(CC BY 녹화) → 렌더 순서로 MP4 로 만든다.
  - 에이전트는 무엇을 보여 줄지만 정하고, 움직임·자막·시각은 코드가 만든다.
- **수익화 검증**
  - 월 멤버십 3등급과 가상 결제, 사이트 안 평가(VoC), 관리 페이지 「数据」(완료율·소요 시간·원가·이익률·CSV)가 있다.
  - 결과: [monetization_validation_bilibili.md](monetization_validation_bilibili.md).

그림과 안전장치 표: [structure.md 3-14](structure.md#3-14-b站-웹사이트--사이트-작업자) · [3-15](structure.md#3-15-자동-영상-9-소재--10-연출--11-녹화). YouTube 사이트의 설계와 결과는 [youtube/docs/architecture.md](../youtube/docs/architecture.md) · [monetization_validation.md](monetization_validation.md).
