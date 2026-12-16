import { T } from "./T";

type Text = { zh: string; ko: string };

// 사이트 전체 구조를 한 장으로: 세 단계 × (데이터 출처 · 에이전트가 하는 일 · 받는 것).
// 자세한 구조는 B站 저장소 docs/architecture.md. 프롬프트 원문·비용·키는 싣지 않는다.
// 2026-12-16 사용자: 에이전트 번호는 빼고, 데이터 출처는 구체적인 곳 대신 넓은 말로만 쓴다.
const ROWS: Text[] = [
  { zh: "数据从哪来", ko: "데이터 출처" },
  { zh: "智能体做什么", ko: "에이전트가 하는 일" },
  { zh: "你拿到什么", ko: "결과물" },
];

const STAGES: { word: string; cells: Text[] }[] = [
  {
    word: "TRENDS",
    cells: [
      { zh: "B站平台热度数据", ko: "빌리빌리 플랫폼 인기 데이터" },
      { zh: "收集、认游戏、打分、分析", ko: "수집·게임 식별·채점·분석" },
      { zh: "今日趋势榜", ko: "오늘의 트렌드 순위" },
    ],
  },
  {
    word: "PLAN",
    cells: [
      { zh: "公开的游戏资料", ko: "공개된 게임 자료" },
      { zh: "查资料、写稿、AI 评审、写分镜", ko: "자료 조사·원고 작성·AI 평가·콘티 작성" },
      { zh: "策划案和分镜", ko: "기획안과 콘티" },
    ],
  },
  {
    word: "FILM",
    cells: [
      { zh: "公开的图片和游戏画面", ko: "공개 이미지와 게임 화면" },
      { zh: "找图、导演、挑画面，再配音合成", ko: "이미지 찾기·연출·화면 선택, 더빙과 합성" },
      { zh: "能下载的成片", ko: "다운로드할 수 있는 영상" },
    ],
  },
];

// 단계 사이 화살표에 붙는 사람의 차례
const HANDS: Text[] = [
  { zh: "你选游戏", ko: "게임 선택" },
  { zh: "你点「批准」", ko: "「승인」" },
];

export function Engine() {
  return (
    <figure className="arch" data-reveal>
      <p className="arch__boss">
        <b>SUPERVISOR</b>
        <T zh="总调度：给每一段分派智能体，结果都交回它" ko="총괄: 단계마다 에이전트에게 일을 맡기고 결과를 돌려받습니다" />
      </p>
      <div className="arch__flow">
        {STAGES.map((s, i) => (
          <div className="arch__pair" key={s.word}>
            {i > 0 && (
              <p className="arch__hand" aria-hidden="true">
                <span>
                  <T zh={HANDS[i - 1].zh} ko={HANDS[i - 1].ko} />
                </span>
                <i>→</i>
              </p>
            )}
            <section className="arch__stage">
              <h3>{s.word}</h3>
              <dl>
                {s.cells.map((c, j) => (
                  <div key={j} className={j === 2 ? "is-out" : ""}>
                    <dt>
                      <T zh={ROWS[j].zh} ko={ROWS[j].ko} />
                    </dt>
                    <dd>
                      <T zh={c.zh} ko={c.ko} />
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          </div>
        ))}
      </div>
    </figure>
  );
}
