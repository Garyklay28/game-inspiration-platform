// 관리 페이지(/manage)에서 고칠 수 있는 글과 그 원래 글 (2026-12-15 사용자 결정: 첫 단계는 메인 사이트와 B站 홈)
// - DB 에는 고친 글만 있다(008_site_texts.sql). 없거나 DB 가 안 되면 여기 글을 그대로 보인다.
// - "main." 은 메인 사이트(web/js/i18n.js)의 복사본이다. 그 파일을 고치면 여기도 맞춘다 (supabase/008_site_texts.test.mjs 가 확인).
//   메인 사이트의 <br> 은 여기서 줄바꿈(\n)으로 적는다.
// - 다른 파일을 import 하지 않는다 (node 시험이 이 파일을 바로 읽는다).

export type TextPair = { zh: string; ko: string };
export type TextMap = Record<string, TextPair>;
export type PageId = "main" | "bili.home";
export type TextEntry = TextPair & { page: PageId; label: TextPair };

export const PAGES: (TextPair & { id: PageId })[] = [
  { id: "main", zh: "主网站", ko: "메인 사이트" },
  { id: "bili.home", zh: "B站 首页", ko: "B站 홈" },
];

export const TEXTS: Record<string, TextEntry> = {
  "main.hero.copy": { page: "main", label: { zh: "第一屏 · 介绍", ko: "첫 화면 · 소개" }, zh: "给游戏视频创作者的灵感平台。\n拆解正在火的视频，\n做出你下一期的策划案。", ko: "게임 영상 크리에이터를 위한 영감 플랫폼.\n지금 뜨는 영상을 해부해\n다음 영상의 기획안을 만든다." },
  "main.soon": { page: "main", label: { zh: "「即将上线」提示", ko: "「준비 중」 안내" }, zh: "即将上线", ko: "준비 중" },
  "main.offer.1": { page: "main", label: { zh: "WHAT WE DO · 1 趋势", ko: "WHAT WE DO · 1 트렌드" }, zh: "实时收集热搜、排行榜和新视频，\n找出这周值得做的游戏选题。", ko: "인기 검색어·랭킹·신규 영상을 실시간으로 모아\n이번 주 만들 만한 게임 주제를 찾는다." },
  "main.offer.2": { page: "main", label: { zh: "WHAT WE DO · 2 拆解", ko: "WHAT WE DO · 2 해부" }, zh: "拆解爆款视频的开头、节奏、标题和封面，\n总结成你能直接照着用的做法。", ko: "뜨는 영상의 오프닝·리듬·제목·썸네일을 해부해\n바로 따라 쓸 수 있는 방법으로 정리한다." },
  "main.offer.3": { page: "main", label: { zh: "WHAT WE DO · 3 策划案", ko: "WHAT WE DO · 3 기획안" }, zh: "投一枚积分，拿到一份带分镜的策划案：\n台词、画面、素材和出处都写好。", ko: "크레딧 하나를 넣으면 콘티가 담긴 기획안이 나온다.\n대사·화면·소재·출처까지 모두." },
  "main.offer.4": { page: "main", label: { zh: "WHAT WE DO · 4 成片", ko: "WHAT WE DO · 4 영상" }, zh: "策划案定稿后，\n自动剪辑成片。", ko: "기획안이 정해지면\n자동으로 편집해 영상을 만든다." },
  "main.plat.bili": { page: "main", label: { zh: "平台卡片 · B站", ko: "플랫폼 카드 · B站" }, zh: "B站游戏视频。从热搜和排行榜找选题，拆解爆款，\n生成带分镜的策划案，再自动做成视频。", ko: "B站(빌리빌리) 게임 영상. 인기 검색어·랭킹에서 주제를 찾고 뜨는 영상을 해부해 \n콘티가 담긴 기획안을 쓰고 영상까지 자동으로 만든다." },
  "main.plat.yt": { page: "main", label: { zh: "平台卡片 · YouTube", ko: "플랫폼 카드 · YouTube" }, zh: "YouTube 游戏短视频。以 Roblox 短视频为主，\n从趋势分析做到剪辑和封面。", ko: "YouTube 게임 쇼츠. 로블록스 쇼츠를 중심으로 \n트렌드 분석부터 편집·썸네일까지." },
  "main.faq.q1": { page: "main", label: { zh: "FAQ 1 · 问题", ko: "FAQ 1 · 질문" }, zh: "CUTSCENE 是什么？", ko: "CUTSCENE은 무엇인가요?" },
  "main.faq.a1": { page: "main", label: { zh: "FAQ 1 · 回答", ko: "FAQ 1 · 답" }, zh: "给游戏视频创作者的灵感平台。我们收集正在火的视频和热搜，拆解爆款的做法，帮你做出下一期视频的策划案。", ko: "게임 영상 크리에이터를 위한 영감 플랫폼입니다. 지금 뜨는 영상과 인기 검색어를 모으고, 잘 된 영상의 방법을 해부해 다음 영상의 기획안을 만들어 드립니다." },
  "main.faq.q2": { page: "main", label: { zh: "FAQ 2 · 问题", ko: "FAQ 2 · 질문" }, zh: "B站版和 YouTube 版有什么不同？", ko: "B站 버전과 YouTube 버전은 무엇이 다른가요?" },
  "main.faq.a2": { page: "main", label: { zh: "FAQ 2 · 回答", ko: "FAQ 2 · 답" }, zh: "它们是两个独立的网站。B站版看 B站 的热搜和排行榜，生成中文策划案，并自动做成带配音和字幕的视频；YouTube 版以 Roblox 游戏短视频为主，从趋势分析做到剪辑。两边的账号和积分分开。", ko: "서로 독립된 두 개의 사이트입니다. B站 버전은 B站의 인기 검색어와 랭킹을 보고 중국어 기획안을 쓴 뒤 음성과 자막이 든 영상까지 자동으로 만들고, YouTube 버전은 로블록스 게임 쇼츠를 중심으로 트렌드 분석부터 편집까지 합니다. 계정과 크레딧은 따로입니다." },
  "main.faq.q3": { page: "main", label: { zh: "FAQ 3 · 问题", ko: "FAQ 3 · 질문" }, zh: "怎么收费？", ko: "요금은 어떻게 되나요?" },
  "main.faq.a3": { page: "main", label: { zh: "FAQ 3 · 回答", ko: "FAQ 3 · 답" }, zh: "按积分计费，生成策划案、剪辑等操作会消耗积分。新用户可以免费试用，之后可以开通月度会员，各平台的档位和价格见各自网站。", ko: "크레딧제입니다. 기획안 생성·편집 같은 작업마다 크레딧이 차감됩니다. 처음에는 무료로 써 볼 수 있고 이후 월 멤버십에 가입할 수 있으며, 플랫폼별 등급과 가격은 각 사이트에 있습니다." },
  "main.faq.q4": { page: "main", label: { zh: "FAQ 4 · 问题", ko: "FAQ 4 · 질문" }, zh: "策划案里的素材可以直接用吗？", ko: "기획안에 나온 소재를 그대로 써도 되나요?" },
  "main.faq.a4": { page: "main", label: { zh: "FAQ 4 · 回答", ko: "FAQ 4 · 답" }, zh: "策划案会写明每段素材的出处。游戏画面和音乐的版权属于原作者，发布前请遵守平台规则和游戏厂商的二次创作规定。", ko: "기획안에는 소재마다 출처가 적혀 있습니다. 게임 화면과 음악의 저작권은 원작자에게 있으니, 업로드 전에 플랫폼 규칙과 게임사의 2차 창작 가이드를 지켜 주세요." },
  "bili.home.hero": { page: "bili.home", label: { zh: "第一屏 · 介绍", ko: "첫 화면 · 소개" }, zh: "B站游戏区今天在火什么？\n看热搜和排行榜，拆解爆款，\n生成你下一期视频的策划案和分镜。", ko: "지금 B站 게임 분야에서 뜨는 것은?\n인기 검색어와 랭킹을 보고 잘 된 영상을 해부해\n다음 영상의 기획안과 콘티를 만들어 드립니다." },
  "bili.home.go_trends": { page: "bili.home", label: { zh: "第一屏 · 按钮「今日趋势」", ko: "첫 화면 · 「오늘의 트렌드」 버튼" }, zh: "今日趋势", ko: "오늘의 트렌드" },
  "bili.home.go_plan": { page: "bili.home", label: { zh: "第一屏 · 按钮「生成策划案」", ko: "첫 화면 · 「기획안 만들기」 버튼" }, zh: "生成策划案", ko: "기획안 만들기" },
  "bili.home.step1": { page: "bili.home", label: { zh: "HOW IT WORKS · 1 TRENDS", ko: "HOW IT WORKS · 1 TRENDS" }, zh: "每天收集 B站热搜、排行榜和游戏区热门视频，按需求、互动率、新鲜度和竞争度给每款游戏打分。", ko: "매일 B站 인기 검색어·랭킹·게임 분야 인기 영상을 모아, 수요·반응률·신선도·경쟁도로 게임마다 점수를 매깁니다." },
  "bili.home.step2": { page: "bili.home", label: { zh: "HOW IT WORKS · 2 PLAN", ko: "HOW IT WORKS · 2 PLAN" }, zh: "选一款游戏，代理分析它的热门视频数据，查资料写策划案，经过硬标准检查和评审，最后由你批准。", ko: "게임을 고르면 에이전트가 인기 영상 데이터를 분석하고, 자료를 찾아 기획안을 쓴 뒤 기준 검사와 평가를 거쳐 사람이 승인합니다." },
  "bili.home.step3": { page: "bili.home", label: { zh: "HOW IT WORKS · 3 PREVIEW", ko: "HOW IT WORKS · 3 PREVIEW" }, zh: "批准后生成分镜：每个镜头的时间、画面、台词和素材来源都写清楚。再点一下，就能自动做成带配音和字幕的视频，不用自己录。", ko: "승인되면 콘티를 만듭니다. 장면마다 시간·화면·대사·소재 출처를 적습니다. 한 번 더 누르면 녹화 없이 AI 음성과 자막이 든 영상을 자동으로 만듭니다." },
  "bili.home.film_title": { page: "bili.home", label: { zh: "FILM · 标题", ko: "FILM · 제목" }, zh: "样片和案例分析", ko: "샘플 영상과 사례 분석" },
  "bili.home.film_note": { page: "bili.home", label: { zh: "FILM · 说明", ko: "FILM · 설명" }, zh: "用一份 GTA6 策划案做出来的真实成片，含剧情剧透。策划案、分镜、配音、字幕、信息卡和剪辑由程序自动完成；这是开发时的测试片，录像片段是手动挑选的。", ko: "GTA6 기획안 하나로 실제로 만든 영상입니다(스포일러 있음). 기획안·콘티·음성·자막·정보 카드·편집은 프로그램이 자동으로 했고, 개발 중 시험 영상이라 녹화 조각은 손으로 골랐습니다." },
  "bili.home.today_title": { page: "bili.home", label: { zh: "TODAY · 标题", ko: "TODAY · 제목" }, zh: "今日趋势", ko: "오늘의 트렌드" },
  "bili.home.today_more": { page: "bili.home", label: { zh: "TODAY · 「查看全部趋势」", ko: "TODAY · 「전체 트렌드 보기」" }, zh: "查看全部趋势 →", ko: "전체 트렌드 보기 →" },
  "bili.home.faq1_q": { page: "bili.home", label: { zh: "FAQ 1 · 问题", ko: "FAQ 1 · 질문" }, zh: "数据从哪里来？", ko: "데이터는 어디서 오나요?" },
  "bili.home.faq1_a": { page: "bili.home", label: { zh: "FAQ 1 · 回答", ko: "FAQ 1 · 답" }, zh: "来自 B站公开的热搜、排行榜和游戏区热门视频。我们只统计公开数据，不需要你的 B站账号。每个页面都写着数据日期。", ko: "B站에 공개된 인기 검색어·랭킹·게임 분야 인기 영상입니다. 공개 데이터만 집계하며 B站 계정은 필요 없습니다. 페이지마다 데이터 날짜를 적어 둡니다." },
  "bili.home.faq2_q": { page: "bili.home", label: { zh: "FAQ 2 · 问题", ko: "FAQ 2 · 질문" }, zh: "分数是怎么算的？", ko: "점수는 어떻게 계산하나요?" },
  "bili.home.faq2_a": { page: "bili.home", label: { zh: "FAQ 2 · 回答", ko: "FAQ 2 · 답" }, zh: "分数 = 需求 + 互动率 + 新鲜度 − 竞争度，每项 0 到 1。它只用来给游戏排序，不是播放量预测。", ko: "점수 = 수요 + 반응률 + 신선도 − 경쟁도이며, 각 항목은 0~1입니다. 게임 순서를 정하는 참고값일 뿐 조회수 예측이 아닙니다." },
  "bili.home.faq3_q": { page: "bili.home", label: { zh: "FAQ 3 · 问题", ko: "FAQ 3 · 질문" }, zh: "策划案是谁写的？", ko: "기획안은 누가 쓰나요?" },
  "bili.home.faq3_a": { page: "bili.home", label: { zh: "FAQ 3 · 回答", ko: "FAQ 3 · 답" }, zh: "由多个 AI 代理分工完成：分析热门视频数据、查资料、写策划案、用代码检查硬标准、评审打分。最后必须经过你批准，才会生成分镜。", ko: "여러 AI 에이전트가 나눠서 합니다. 인기 영상 데이터 분석, 자료 조사, 기획안 작성, 코드로 기준 검사, 평가까지 거친 뒤 사람이 승인해야 콘티를 만듭니다." },
  "bili.home.faq4_q": { page: "bili.home", label: { zh: "FAQ 4 · 问题", ko: "FAQ 4 · 질문" }, zh: "怎么收费？", ko: "요금은 어떻게 되나요?" },
  "bili.home.faq4_a": { page: "bili.home", label: { zh: "FAQ 4 · 回答", ko: "FAQ 4 · 답" }, zh: "按积分计费：注册送 30 积分，一份策划案 10 积分，批准后写分镜再扣 5 积分，自动成片 10 积分，换声音或音乐重做 3 积分，没做成会退回。也可以开通月度会员（三个档位，价格见「MEMBERSHIP」页），目前为模拟支付，不会真的扣钱。B站版的账号和积分与 YouTube 版分开。", ko: "크레딧제입니다. 가입하면 30 크레딧을 드리고, 기획안 하나에 10, 승인 뒤 콘티에 5, 자동 영상에 10, 목소리나 음악만 바꿔 다시 만들면 3 크레딧이 차감되며 완성하지 못하면 돌려드립니다. 월 멤버십(세 등급, 가격은 「MEMBERSHIP」 페이지)도 있으며, 지금은 가상 결제라 실제로 돈이 나가지 않습니다. B站 버전의 계정과 크레딧은 YouTube 버전과 따로입니다." },
};

/** DB 에서 온 값 중 지금 코드에 있는 키만, 비어 있지 않은 것만 */
export function known(map: unknown): TextMap {
  const out: TextMap = {};
  if (!map || typeof map !== "object") return out;
  for (const [k, v] of Object.entries(map as Record<string, unknown>)) {
    const p = v as Partial<TextPair> | null;
    if (TEXTS[k] && typeof p?.zh === "string" && typeof p?.ko === "string" && p.zh && p.ko) out[k] = { zh: p.zh, ko: p.ko };
  }
  return out;
}
