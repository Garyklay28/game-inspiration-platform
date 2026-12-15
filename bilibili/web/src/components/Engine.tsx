import { T } from "./T";

type Text = { zh: string; ko: string };

// 사이트 전체 구조를 한 장으로: 세 단계 × (데이터 출처 · 에이전트가 하는 일 · 받는 것).
// 자세한 구조는 B站 저장소 docs/architecture.md. 프롬프트 원문·비용·키는 싣지 않는다.
const ROWS: Text[] = [
  { zh: "数据从哪来", ko: "데이터 출처" },
  { zh: "智能体做什么", ko: "에이전트가 하는 일" },
  { zh: "你拿到什么", ko: "받는 것" },
];

const STAGES: { word: string; cells: Text[] }[] = [
  {
    word: "TRENDS",
    cells: [
      { zh: "B站游戏区热门、热搜、排行榜", ko: "B站 게임 분야 인기 영상·검색어·랭킹" },
      { zh: "01–04 收集、认游戏、打分、分析", ko: "01–04 수집·게임 인식·점수·분석" },
      { zh: "今日趋势榜", ko: "오늘의 트렌드 순위" },
    ],
  },
  {
    word: "PLAN",
    cells: [
      { zh: "网上的攻略和资料，每条记下出处", ko: "웹 공략·자료 (출처를 함께 기록)" },
      { zh: "05 查资料、写稿、AI 评审、写分镜", ko: "05 자료 조사·원고·AI 평가·콘티" },
      { zh: "策划案和分镜", ko: "기획안과 콘티" },
    ],
  },
  {
    word: "FILM",
    cells: [
      { zh: "网上图片和 CC BY 游戏录像", ko: "웹 그림과 CC BY 게임 녹화" },
      { zh: "09–11 找图、导演、挑录像，再配音合成", ko: "09–11 그림·연출·녹화 고르기, 음성·합성" },
      { zh: "能下载的成片", ko: "내려받을 수 있는 영상" },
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
