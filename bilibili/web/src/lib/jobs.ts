// 작업(기획안 생성) 공통 타입과 문구. 상태는 supabase/002_jobs.sql 의 jobs 표와 같다.
import type { Shot } from "./shots";

export type Text = { zh: string; ko: string };
export type Status = "queued" | "running" | "awaiting" | "done" | "stopped" | "failed" | "cancelled";
export type Action = "approve" | "rewrite" | "stop";

export type Plan = {
  game?: string; // 게임 중국어 이름 (작업자가 보낸다)
  content_type?: string;
  target_duration_sec?: number;
  audience_promise_zh?: string;
  titles?: string[];
  hooks?: { type: string; line_zh: string }[];
  selected_hook?: string;
  script_sections?: { section: string; start_sec: number; end_sec: number; points_zh: string }[];
  rationale_zh?: string;
  reference_videos?: { bvid: string; learned_zh: string; not_copied_zh: string }[];
  facts?: { id: string; claim_zh: string; source_kind: string; source_ref: string; url?: string; quote?: string }[];
  interaction_points?: { kind: string; line_zh: string }[];
  thumbnail_brief?: { aspect_ratio?: string; text_zh?: string; style_zh?: string; image_prompt_zh?: string };
  copyright_checklist?: string[];
  platform_extras?: { tags_zh?: string[] };
  shots?: Shot[];
  assets_needed?: { asset_zh: string; source: string; how_to_get_zh: string; license_zh?: string }[];
  ai_use?: { disclosure_zh?: string };
};

/** 창작자의 방향을 조사한 기록 (site_worker.py research_for_site). 방향 없이 만든 작업은 questions 가 비어 있다 */
export type Research = {
  direction: string;
  topic_zh: string;
  facts: number;
  enough: boolean;
  questions: { question_zh: string; status: string; sites: number; missing_zh: string; facts: { claim_zh: string; url: string }[] }[];
  corrections: string[];
  overruled?: { claim_zh: string; url: string; why_zh: string }[]; // 자료가 엇갈려 믿지 않기로 한 것. 영상에는 쓰이지 않는다
  alternatives_zh: string[];
  searches: string[];
  pages: { title: string; url: string }[];
};

export type Review = {
  review_id: string;
  passed?: boolean; // AI 评审까지 모두 통과했는가 (점수만 낮으면 can_approve 는 true 다)
  can_approve: boolean; // 기계 검사가 통과시켰는가. false 여도 사람은 승인할 수 있고, 放弃 하면 크레딧을 돌려준다
  kept_previous?: boolean; // 打回 했지만 고친 내용이 없어 지난 원고를 그대로 보여 주는가
  can_rewrite: boolean;
  rewrites_left: number;
  drafts: number;
  scores: { name: string; score: number | null; reason_zh: string | null }[];
  problems: { where: string | null; problem: string | null }[];
  minor: string[];
  research?: Research | null; // 자료가 없어 멈춘 작업(failed)에는 이것만 들어 있다
};

export type Job = {
  id: string;
  game_id: string;
  idea: string;
  status: Status;
  progress: string[];
  plan: Plan | null;
  review: Review | null;
  decision: { action: Action; comment: string } | null;
  error: string | null;
  created_at: string;
  games: { zh: string; ko: string } | null;
};

export const JOB_COLUMNS = "id, game_id, idea, status, progress, plan, review, decision, error, created_at, games(zh, ko)";

/** 검사용 내부 표시((G1), [做法#c009], get_plan_context… )는 창작자에게 뜻이 없으므로 화면에서만 지운다 */
const clean = (s: string) =>
  s
    .replace(/\s*\[(?:做法|复盘)#[^\]]*\]\s*/g, "")
    .replace(/[（(][^（()）]*(?:get_\w+|playbook|lessons)[^（()）]*[）)]/g, "")
    .replace(/[（(]\s*G\d+(?:\s*[、,，/–~-]\s*G?\d+)*\s*[）)]/g, "")
    .replace(/game_research/g, "查到的游戏资料");

export const cleanPlan = (p: Plan): Plan => JSON.parse(JSON.stringify(p), (_, v) => (typeof v === "string" ? clean(v) : v));

/** 화면이 스스로 새로 고쳐야 하는 상태 */
export const isLive = (s: Status) => s === "queued" || s === "running";

export const STATUS: Record<Status, Text> = {
  queued: { zh: "排队中", ko: "대기 중" },
  running: { zh: "生成中", ko: "생성 중" },
  awaiting: { zh: "等你决定", ko: "결정 대기" },
  done: { zh: "已完成", ko: "완료" },
  stopped: { zh: "已放弃", ko: "포기함" },
  failed: { zh: "失败", ko: "실패" },
  cancelled: { zh: "已取消", ko: "취소됨" },
};

/** 작업자가 보내는 단계 이름(site_worker.py stages) → 화면 문구 */
export const STAGE: Record<string, Text> = {
  collect: { zh: "收集 B站数据", ko: "빌리빌리 데이터 수집" },
  score: { zh: "给游戏打分", ko: "게임 점수 계산" },
  analyze: { zh: "分析热门视频", ko: "인기 영상 분석" },
  research: { zh: "查游戏资料", ko: "게임 자료 조사" },
  write: { zh: "写策划案", ko: "기획안 작성" },
  check: { zh: "检查和评审", ko: "기준 검사·평가" },
  storyboard: { zh: "写分镜", ko: "콘티 작성" },
};

/** 이번 실행에서 거칠 단계: 처음 / 打回 뒤 / 批准 뒤 */
export function stepsFor(action: Action | undefined): string[] {
  if (action === "approve") return ["storyboard"];
  if (action === "rewrite") return ["research", "write", "check"];
  return ["collect", "score", "analyze", "research", "write", "check"];
}

/** 작업자가 1분 30초 넘게 신호가 없으면 꺼진 것으로 본다 */
export const workerOffline = (seen: string | null | undefined) => !seen || Date.now() - new Date(seen).getTime() > 90_000;

/** DB 함수가 돌려주는 오류 코드 → 문구 */
const ERRORS: Record<string, Text> = {
  not_signed_in: { zh: "登录已过期，请重新登录。", ko: "로그인이 만료되었습니다. 다시 로그인해 주세요." },
  insufficient_credits: { zh: "积分不够。", ko: "크레딧이 부족합니다." },
  generation_stopped: { zh: "生成功能暂时关闭，请稍后再来。", ko: "생성 기능을 잠시 중단했습니다. 나중에 다시 이용해 주세요." },
  daily_limit: { zh: "今天的生成名额用完了，明天再来。没有扣积分。", ko: "오늘 만들 수 있는 양을 모두 사용했습니다. 내일 다시 이용해 주세요. 크레딧은 차감되지 않았습니다." },
  job_in_progress: { zh: "你已经有一份在生成，等它写完再开始下一份。", ko: "이미 생성 중인 기획안이 있습니다. 끝난 뒤에 다음 것을 시작해 주세요." },
  idea_too_long: { zh: "方向最多 200 字。", ko: "방향은 200자까지 입력할 수 있습니다." },
  comment_required: { zh: "打回时请写明要改什么。", ko: "수정을 요청할 때는 무엇을 고칠지 적어 주세요." },
  comment_too_long: { zh: "意见最多 500 字。", ko: "의견은 500자까지 입력할 수 있습니다." },
  stale_review: { zh: "这份策划案已经更新，请看最新版本再决定。", ko: "기획안이 이미 바뀌었습니다. 최신 버전을 보고 결정해 주세요." },
  film_in_progress: { zh: "你已经有一条成片在制作，等它做完再开始下一条。", ko: "이미 만들고 있는 영상이 있습니다. 끝난 뒤에 다음 것을 시작해 주세요." },
  film_same_choice: { zh: "这个声音、音乐和风格的组合已经做过了，成片还在，不用重做。", ko: "이 목소리·음악·스타일로 만든 영상이 아직 있습니다. 다시 만들지 않아도 됩니다." },
  already_started: { zh: "已经开始生成，不能取消了。", ko: "이미 생성을 시작해 취소할 수 없습니다." },
};

export function errorText(message: string | undefined): Text {
  const code = Object.keys(ERRORS).find((k) => message?.includes(k));
  return code ? ERRORS[code] : { zh: "操作没有成功，请稍后再试。", ko: "처리하지 못했습니다. 잠시 후 다시 시도해 주세요." };
}

/** 실패한 작업에 보일 설명 (환불은 DB 가 이미 했다) */
export function failText(error: string | null): Text {
  if (error === "admin_stopped") return { zh: "管理员停止了这次生成，积分已退回。", ko: "관리자가 이번 생성을 멈췄습니다. 크레딧은 돌려드렸습니다." };
  if (error === "worker_lost" || error === "worker_stopped")
    return { zh: "生成服务中途断开，积分已退回。", ko: "생성 서버가 도중에 끊겼습니다. 크레딧은 돌려드렸습니다." };
  if (error === "no_material")
    return {
      zh: "按你写的方向，没有查到足够的资料。我们没有换成别的题目，直接停下了，积分已全部退回。",
      ko: "적어 주신 방향으로는 자료를 충분히 찾지 못했습니다. 다른 주제로 바꾸지 않고 멈췄으며, 크레딧은 모두 돌려드렸습니다.",
    };
  if (error === "research_failed")
    return { zh: "查资料时出了错，没有写策划案，积分已全部退回，可以重新生成。", ko: "자료를 찾다가 오류가 나서 기획안을 쓰지 않았습니다. 크레딧은 모두 돌려드렸으니 다시 만들 수 있습니다." };
  if (error === "rewrite_failed")
    return { zh: "按意见重写没有成功，积分已退回。下面是重写前的版本。", ko: "의견대로 다시 쓰지 못했습니다. 크레딧은 돌려드렸습니다. 아래는 고치기 전 버전입니다." };
  return { zh: "这次没有写成，积分已退回，可以重新生成。", ko: "이번에는 완성하지 못했습니다. 크레딧은 돌려드렸으니 다시 만들 수 있습니다." };
}

/** 크레딧이 바뀌면 메뉴의 숫자도 다시 읽게 한다 */
export const creditsChanged = () => window.dispatchEvent(new Event("cutscene:credits"));
