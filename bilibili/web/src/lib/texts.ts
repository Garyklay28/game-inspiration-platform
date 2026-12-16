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
  { id: "bili.home", zh: "B站首页", ko: "빌리빌리 홈" },
];

export const TEXTS: Record<string, TextEntry> = {
  "main.hero.copy": { page: "main", label: { zh: "第一屏 · 介绍", ko: "첫 화면 · 소개" }, zh: "下期做什么，还没想好？\n先看看最近什么游戏在火，\n再拿一份能直接开拍的策划案。", ko: "다음 영상, 뭘 만들지 아직 못 정했다면\n요즘 뜨는 게임부터 보고\n바로 찍을 수 있는 기획안을 받아 가세요." },
  "main.soon": { page: "main", label: { zh: "「即将上线」提示", ko: "「준비 중」 안내" }, zh: "即将上线", ko: "준비 중" },
  "main.offer.1": { page: "main", label: { zh: "WHAT WE DO · 1 趋势", ko: "WHAT WE DO · 1 트렌드" }, zh: "热搜、排行榜和热门视频，我们每天替你盯着，\n最近哪款游戏值得做，一看就知道。", ko: "인기 검색어·랭킹·인기 영상은 저희가 매일 대신 살펴봅니다.\n요즘 어떤 게임을 만들 만한지 한눈에 보여 드립니다." },
  "main.offer.2": { page: "main", label: { zh: "WHAT WE DO · 2 拆解", ko: "WHAT WE DO · 2 해부" }, zh: "同一款游戏，别人的视频凭什么火？\n策划案会附上参考视频：哪里值得学，哪里别照搬。", ko: "같은 게임인데 저 영상은 왜 떴을까?\n기획안에 참고 영상을 붙여 배울 점과 따라 하지 않을 점을 알려 드립니다." },
  "main.offer.3": { page: "main", label: { zh: "WHAT WE DO · 3 策划案", ko: "WHAT WE DO · 3 기획안" }, zh: "选好游戏，拿到一份带分镜的策划案：\n每个镜头说什么、放什么画面、素材从哪来，都写清楚。", ko: "게임을 고르면 콘티가 담긴 기획안이 나옵니다.\n컷마다 무슨 말을 하고 어떤 화면을 넣을지, 소재 출처까지 적어 드립니다." },
  "main.offer.4": { page: "main", label: { zh: "WHAT WE DO · 4 成片", ko: "WHAT WE DO · 4 영상" }, zh: "定稿以后不用自己剪，\n点一下就出成片。", ko: "기획안이 정해지면 직접 편집할 필요 없이\n버튼 한 번이면 영상이 완성됩니다." },
  "main.plat.bili": { page: "main", label: { zh: "平台卡片 · B站", ko: "플랫폼 카드 · B站" }, zh: "做 B站游戏区的 UP 主看这里。\n从热搜和排行榜挑选题，写完分镜直接出片。", ko: "빌리빌리 게임 분야 크리에이터라면 여기로.\n인기 검색어와 랭킹에서 주제를 고르고, 콘티부터 완성 영상까지." },
  "main.plat.yt": { page: "main", label: { zh: "平台卡片 · YouTube", ko: "플랫폼 카드 · YouTube" }, zh: "做 YouTube 游戏 Shorts 的看这里。\n主攻 Roblox：上传你录的游戏画面，从找趋势到剪辑、做封面都包了。", ko: "YouTube 게임 쇼츠를 만든다면 여기로.\n로블록스 중심: 직접 녹화한 플레이 영상을 올리면 트렌드 분석부터 편집·썸네일까지." },
  "main.faq.q1": { page: "main", label: { zh: "FAQ 1 · 问题", ko: "FAQ 1 · 질문" }, zh: "CUTSCENE 是什么？", ko: "CUTSCENE은 무엇인가요?" },
  "main.faq.a1": { page: "main", label: { zh: "FAQ 1 · 回答", ko: "FAQ 1 · 답" }, zh: "一个帮做游戏视频的人选题、写策划、出成片的网站。我们看平台上正在火的视频和热搜，把爆款的做法拆出来，再按你选的游戏写成下一期的策划案，还能直接做成视频。", ko: "게임 영상을 만드는 사람이 주제를 고르고, 기획안을 쓰고, 영상까지 완성하도록 돕는 사이트입니다. 플랫폼에서 지금 뜨는 영상과 인기 검색어를 보고 잘 된 영상의 공식을 분석한 뒤, 고른 게임으로 다음 영상의 기획안을 써 드리고 영상으로도 만들어 드립니다." },
  "main.faq.q2": { page: "main", label: { zh: "FAQ 2 · 问题", ko: "FAQ 2 · 질문" }, zh: "B站版和 YouTube 版有什么不同？", ko: "빌리빌리 버전과 YouTube 버전은 무엇이 다른가요?" },
  "main.faq.a2": { page: "main", label: { zh: "FAQ 2 · 回答", ko: "FAQ 2 · 답" }, zh: "是两个独立的网站，账号和积分不通用。B站版看 B站的热搜和排行榜，写中文策划案，还能自动做成带配音和字幕的视频；YouTube 版专做 Roblox 游戏 Shorts，用你上传的游戏录屏，从趋势分析一直做到剪辑和封面。", ko: "서로 독립된 사이트이고 계정과 크레딧도 별개입니다. 빌리빌리 버전은 빌리빌리 인기 검색어와 랭킹을 보고 중국어 기획안을 쓴 뒤 더빙과 자막이 들어간 영상까지 자동으로 만들고, YouTube 버전은 로블록스 게임 쇼츠를 중심으로 직접 올린 플레이 영상을 트렌드 분석부터 편집·썸네일까지 맡습니다." },
  "main.faq.q3": { page: "main", label: { zh: "FAQ 3 · 问题", ko: "FAQ 3 · 질문" }, zh: "怎么收费？", ko: "요금은 어떻게 되나요?" },
  "main.faq.a3": { page: "main", label: { zh: "FAQ 3 · 回答", ko: "FAQ 3 · 답" }, zh: "按积分算，写策划案、剪片都会扣积分。新用户可以先免费试，用着顺手再开月度会员。两个平台的价格不一样，以各自网站为准。", ko: "크레딧으로 이용합니다. 기획안 작성이나 영상 제작에 크레딧이 차감됩니다. 처음에는 무료로 써 보고, 마음에 들면 월 멤버십에 가입하세요. 두 플랫폼의 가격이 다르니 각 사이트에서 확인해 주세요." },
  "main.faq.q4": { page: "main", label: { zh: "FAQ 4 · 问题", ko: "FAQ 4 · 질문" }, zh: "策划案里的素材可以直接用吗？", ko: "기획안에 나온 소재를 그대로 써도 되나요?" },
  "main.faq.a4": { page: "main", label: { zh: "FAQ 4 · 回答", ko: "FAQ 4 · 답" }, zh: "策划案和分镜里都写了出处。游戏画面和音乐的版权归版权方，发视频前请看一下平台规则和游戏厂商的二创规定。", ko: "기획안과 콘티에 출처가 적혀 있습니다. 게임 화면과 음악의 저작권은 권리자에게 있으니, 업로드하기 전에 플랫폼 규칙과 게임사의 2차 창작 가이드를 확인해 주세요." },
  "bili.home.hero": { page: "bili.home", label: { zh: "第一屏 · 介绍", ko: "첫 화면 · 소개" }, zh: "B站游戏区今天在火什么？\n看热搜和排行榜，拆解爆款，\n生成你下一期视频的策划案和分镜。", ko: "지금 빌리빌리 게임 분야에서 뜨는 것은?\n인기 검색어와 랭킹을 보고 잘 된 영상을 분석해\n다음 영상의 기획안과 콘티를 만들어 드립니다." },
  "bili.home.go_trends": { page: "bili.home", label: { zh: "第一屏 · 按钮「今日趋势」", ko: "첫 화면 · 「오늘의 트렌드」 버튼" }, zh: "今日趋势", ko: "오늘의 트렌드" },
  "bili.home.go_plan": { page: "bili.home", label: { zh: "第一屏 · 按钮「生成策划案」", ko: "첫 화면 · 「기획안 만들기」 버튼" }, zh: "生成策划案", ko: "기획안 만들기" },
  "bili.home.step1": { page: "bili.home", label: { zh: "HOW IT WORKS · 1 TRENDS", ko: "HOW IT WORKS · 1 TRENDS" }, zh: "每天抓一次 B站热搜、排行榜和游戏区热门视频，给每款游戏打分：想看的人多不多、互动好不好、够不够新、做的人多不多。", ko: "매일 한 번 빌리빌리 인기 검색어·랭킹·게임 분야 인기 영상을 모아 게임마다 점수를 매깁니다. 보려는 사람이 많은지, 반응이 좋은지, 새로운지, 이미 만든 사람이 많은지를 봅니다." },
  "bili.home.step2": { page: "bili.home", label: { zh: "HOW IT WORKS · 2 PLAN", ko: "HOW IT WORKS · 2 PLAN" }, zh: "选一款游戏，AI 智能体先看它最近的热门视频，再查资料写策划案。写完要过自动检查和 AI 评审，最后你点「批准」才算定稿。", ko: "게임을 고르면 AI 에이전트가 최근 인기 영상을 보고 자료를 찾아 기획안을 씁니다. 다 쓰면 자동 검사와 AI 평가를 거치고, 마지막에 직접 「승인」해야 확정됩니다." },
  "bili.home.step3": { page: "bili.home", label: { zh: "HOW IT WORKS · 3 FILM", ko: "HOW IT WORKS · 3 FILM" }, zh: "定稿后写分镜：每个镜头几秒、放什么画面、说什么、素材从哪来。再点一下，AI 配音、字幕和剪辑自动完成，不用自己录。", ko: "확정되면 콘티를 씁니다. 컷마다 몇 초인지, 어떤 화면에 무슨 말을 넣는지, 소재 출처까지 적습니다. 한 번 더 누르면 AI 더빙·자막·편집이 자동으로 완성되어 직접 녹음할 필요가 없습니다." },
  "bili.home.engine_title": { page: "bili.home", label: { zh: "ENGINE · 标题", ko: "ENGINE · 제목" }, zh: "一个总调度，三段流水线", ko: "총괄 하나, 세 단계" },
  "bili.home.engine_note": { page: "bili.home", label: { zh: "ENGINE · 说明", ko: "ENGINE · 설명" }, zh: "从数据到成片分三段，每段由不同的智能体完成。中间要你做的，是选游戏和批准策划案。", ko: "데이터에서 영상까지 세 단계로 나뉘고, 단계마다 다른 에이전트가 일합니다. 사용자는 중간에 게임을 고르고 기획안을 승인하면 됩니다." },
  "bili.home.film_title": { page: "bili.home", label: { zh: "FILM · 标题", ko: "FILM · 제목" }, zh: "样片：从策划案到成片", ko: "샘플: 기획안에서 영상까지" },
  "bili.home.film_note": { page: "bili.home", label: { zh: "FILM · 说明", ko: "FILM · 설명" }, zh: "这条是开发时用一份 GTA6 策划案做的测试片（有剧透）。策划、找图、导演、挑录像都由智能体完成，人只点了一次「批准」。", ko: "개발 중인 GTA6의 기획안 하나로 만든 테스트 영상입니다(스포일러 있음). 기획, 이미지 찾기, 연출, 녹화 장면 선택을 모두 에이전트가 맡았고, 사람은 「승인」을 한 번 눌렀을 뿐입니다." },
  "bili.home.today_title": { page: "bili.home", label: { zh: "TODAY · 标题", ko: "TODAY · 제목" }, zh: "今日趋势", ko: "오늘의 트렌드" },
  "bili.home.today_more": { page: "bili.home", label: { zh: "TODAY · 「查看全部趋势」", ko: "TODAY · 「전체 트렌드 보기」" }, zh: "查看全部趋势 →", ko: "전체 트렌드 보기 →" },
  "bili.home.faq1_q": { page: "bili.home", label: { zh: "FAQ 1 · 问题", ko: "FAQ 1 · 질문" }, zh: "数据从哪里来？", ko: "데이터는 어디서 오나요?" },
  "bili.home.faq1_a": { page: "bili.home", label: { zh: "FAQ 1 · 回答", ko: "FAQ 1 · 답" }, zh: "都是 B站上公开能看到的：热搜、排行榜、游戏区热门视频。不用登录你的 B站账号，每页都标了数据是哪天的。", ko: "모두 빌리빌리에 공개된 데이터(인기 검색어·랭킹·게임 분야 인기 영상)입니다. 빌리빌리 계정으로 로그인할 필요가 없고, 페이지마다 데이터 날짜를 표시해 두었습니다." },
  "bili.home.faq2_q": { page: "bili.home", label: { zh: "FAQ 2 · 问题", ko: "FAQ 2 · 질문" }, zh: "分数是怎么算的？", ko: "점수는 어떻게 계산하나요?" },
  "bili.home.faq2_a": { page: "bili.home", label: { zh: "FAQ 2 · 回答", ko: "FAQ 2 · 답" }, zh: "分数 = 需求 + 互动率 + 新鲜度 − 竞争度，每项 0 到 1。只是用来给游戏排个先后，不代表你的视频能有多少播放。", ko: "점수 = 수요 + 반응률 + 신선도 − 경쟁도이고, 각 항목은 0~1입니다. 게임 순서를 정하는 데만 쓰며, 조회수를 예측하는 값은 아닙니다." },
  "bili.home.faq3_q": { page: "bili.home", label: { zh: "FAQ 3 · 问题", ko: "FAQ 3 · 질문" }, zh: "策划案是谁写的？", ko: "기획안은 누가 쓰나요?" },
  "bili.home.faq3_a": { page: "bili.home", label: { zh: "FAQ 3 · 回答", ko: "FAQ 3 · 답" }, zh: "几个 AI 智能体分工写：有的看热门视频数据，有的查资料、写策划案，有的打分评审；中间还有程序检查有没有漏项、有没有预测播放量这类说法。你点了「批准」，才会往下写分镜。", ko: "여러 AI 에이전트가 나눠서 씁니다. 인기 영상 데이터를 보는 쪽, 자료를 찾아 기획안을 쓰는 쪽, 평가하는 쪽이 있고, 중간에 프로그램이 빠진 항목이나 조회수 예측 같은 말이 없는지 검사합니다. 직접 「승인」을 눌러야 콘티로 넘어갑니다." },
  "bili.home.faq4_q": { page: "bili.home", label: { zh: "FAQ 4 · 问题", ko: "FAQ 4 · 질문" }, zh: "怎么收费？", ko: "요금은 어떻게 되나요?" },
  "bili.home.faq4_a": { page: "bili.home", label: { zh: "FAQ 4 · 回答", ko: "FAQ 4 · 답" }, zh: "用积分。注册送 30 积分；写一份策划案 10 积分，批准后写分镜 5 积分，自动成片 10 积分，只换声音、音乐或画面风格重做 3 积分，没做成都会退回。也可以开月度会员（三档，价格见会员页）。现在是模拟支付，不会真的扣钱。B站版和 YouTube 版的账号、积分分开。", ko: "크레딧으로 이용합니다. 가입하면 30 크레딧을 드리고, 기획안 10, 승인 뒤 콘티 5, 자동 영상 10, 목소리·음악·화면 스타일만 바꿔 다시 만들면 3 크레딧이 들며, 완성하지 못하면 돌려드립니다. 월 멤버십(세 등급, 가격은 멤버십 페이지)도 있고, 지금은 가상 결제라 실제로 돈이 나가지 않습니다. 빌리빌리 버전과 YouTube 버전의 계정·크레딧은 별개입니다." },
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
