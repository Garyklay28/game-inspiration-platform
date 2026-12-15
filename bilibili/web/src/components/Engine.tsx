"use client";

import { useRef, useState } from "react";
import { T } from "./T";

type Text = { zh: string; ko: string };
type Node = { n: string; name: Text; kind: "ai" | "code" | "human"; opt?: Text; does: Text; stop?: Text };

// B站 저장소 README·docs/architecture.md 의 구조를 줄여 옮긴 것. 프롬프트 원문·비용·키는 싣지 않는다.
const LANES: { word: string; name: Text; nodes: Node[] }[] = [
  {
    word: "TRENDS",
    name: { zh: "找选题", ko: "주제 찾기" },
    nodes: [
      {
        n: "01", name: { zh: "收集", ko: "수집" }, kind: "ai",
        does: { zh: "读每天抓下来的 B站游戏区热门、排行榜、热搜和官方活动。", ko: "매일 모은 B站 게임 분야 인기·랭킹 영상, 인기 검색어, 공식 이벤트를 읽습니다." },
        stop: { zh: "文件坏了或超过 48 小时，就换前一天的文件或公开接口，并写明用的是哪份。", ko: "파일이 깨졌거나 48시간이 지났으면 전날 파일이나 공개 API 로 바꾸고, 무엇을 썼는지 적습니다." },
      },
      {
        n: "02", name: { zh: "认游戏", ko: "게임 인식" }, kind: "ai",
        does: { zh: "把同一款游戏的简称、英文名、话题标签统一成一个名字。", ko: "같은 게임의 줄임말·영어 이름·화제 태그를 하나의 이름으로 묶습니다." },
        stop: { zh: "拿不准的新叫法不自动加，列出来等人确认。", ko: "확실하지 않은 새 이름은 바로 넣지 않고 후보로 적어 사람이 확인합니다." },
      },
      {
        n: "03", name: { zh: "打分", ko: "점수" }, kind: "code",
        does: { zh: "按需求、互动率、新鲜度和竞争度给每款游戏算分。", ko: "수요·반응률·신선도·경쟁도로 게임마다 점수를 계산합니다." },
        stop: { zh: "这一步只用程序，不用 AI：同样的数据永远算出同样的分。", ko: "AI 없이 프로그램만 씁니다. 같은 데이터면 언제나 같은 점수가 나옵니다." },
      },
      {
        n: "04", name: { zh: "分析", ko: "분석" }, kind: "ai",
        does: { zh: "看这款游戏最近的热门视频：多长、标题怎么起、观众反应如何。", ko: "그 게임의 최근 인기 영상을 봅니다: 길이, 제목 짓는 법, 시청자 반응." },
        stop: { zh: "样本太少就直说「只当参考」，不硬下结论。", ko: "표본이 적으면 「참고만」이라고 밝히고 억지로 결론 내지 않습니다." },
      },
    ],
  },
  {
    word: "PLAN",
    name: { zh: "写策划", ko: "기획" },
    nodes: [
      {
        n: "08", name: { zh: "拆爆款", ko: "인기 영상 해부" }, kind: "ai", opt: { zh: "可选", ko: "선택" },
        does: { zh: "把这款游戏最近的爆款视频拆开，看开头、节奏、互动怎么做，写成做法手册给 05。", ko: "그 게임의 최근 인기 영상을 뜯어 도입·리듬·참여 유도를 보고, 做法手册으로 정리해 05 에 넘깁니다." },
      },
      {
        n: "05", name: { zh: "策划", ko: "기획안" }, kind: "ai",
        does: { zh: "先上网查资料，每条结论都要对得上原文；再写稿、交给 AI 评审；你批准后再写分镜。", ko: "먼저 자료를 찾고 결론마다 원문과 맞춰 봅니다. 그다음 원고를 써서 AI 평가에 넘기고, 사용자가 승인하면 콘티를 씁니다." },
        stop: { zh: "程序先查：必填项不能漏，不许预测播放量。AI 评审按 7 项打分，不过就改。方向由你定，查不到资料就停下、退积分，不换题。", ko: "프로그램이 먼저 검사합니다: 빠진 항목이 없어야 하고 조회수 예측은 안 됩니다. AI 평가가 7개 항목으로 점수를 매기고, 못 넘으면 고칩니다. 방향은 사용자가 정하며, 자료가 없으면 멈추고 크레딧을 돌려줍니다." },
      },
      {
        n: "07", name: { zh: "你来批准", ko: "사람 승인" }, kind: "human",
        does: { zh: "策划案要你点「批准」才往下写分镜，这一步不用 AI。", ko: "기획안은 사용자가 「승인」해야 콘티로 넘어갑니다. 이 단계에는 AI 가 없습니다." },
        stop: { zh: "打回时写的意见会记进编辑规范，下次写稿参考。", ko: "돌려보낼 때 남긴 의견은 편집 규칙에 쌓여 다음 원고에 반영됩니다." },
      },
    ],
  },
  {
    word: "FILM",
    name: { zh: "做成片", ko: "영상" },
    nodes: [
      {
        n: "09", name: { zh: "找图", ko: "그림" }, kind: "ai",
        does: { zh: "给每个镜头写要找什么画面，上网搜图，再挑出最合适的。", ko: "컷마다 찾을 그림을 적고 웹에서 찾아 가장 맞는 것을 고릅니다." },
        stop: { zh: "带水印的、别的游戏的、和台词对不上的图，程序会退回重选。", ko: "워터마크가 있거나, 다른 게임이거나, 대사와 맞지 않는 그림은 프로그램이 돌려보냅니다." },
      },
      {
        n: "10", name: { zh: "导演", ko: "연출" }, kind: "ai",
        does: { zh: "决定每个镜头用哪张图、看图的哪一块、哪句台词出哪种信息卡；镜头运动、转场、字幕由程序按它的决定生成。", ko: "컷마다 어떤 그림의 어느 부분을 볼지, 어느 대사에 어떤 정보 카드를 띄울지 정합니다. 카메라 움직임·전환·자막은 그 결정대로 프로그램이 만듭니다." },
        stop: { zh: "卡片标的出现位置必须能在台词里找到，否则退回。", ko: "카드가 나올 자리는 대사 안에서 찾을 수 있어야 하며, 아니면 돌려보냅니다." },
      },
      {
        n: "11", name: { zh: "录像", ko: "녹화" }, kind: "ai",
        does: { zh: "只找注明 CC BY 的游戏录像：先确认是这个任务，再挑候选，按每秒一帧判断是不是同一件事，只剪要用的几秒。", ko: "CC BY 로 공개된 게임 녹화만 찾습니다. 이 임무가 맞는지 보고, 후보를 고른 뒤, 1초에 한 장씩 펼쳐 같은 장면인지 판정하고 필요한 몇 초만 자릅니다." },
        stop: { zh: "许可证查两次；不登录、不绕过限制；和台词矛盾的画面不用。", ko: "라이선스를 두 번 확인하고, 로그인·우회는 하지 않으며, 대사와 반대되는 화면은 쓰지 않습니다." },
      },
      {
        n: "▶", name: { zh: "配音 · 渲染", ko: "음성 · 렌더" }, kind: "code",
        does: { zh: "AI 配音、配乐、合成 MP4，都在我们自己的电脑上跑。", ko: "AI 음성·배경 음악·MP4 합성을 모두 우리 컴퓨터에서 돌립니다." },
        stop: { zh: "片子里标明「AI 配音」，图片和录像的出处都写在画面上。", ko: "영상에 「AI 配音」을 표시하고, 그림·녹화의 출처를 화면에 적습니다." },
      },
      {
        n: "06", name: { zh: "复盘", ko: "성과 기록" }, kind: "ai", opt: { zh: "发布后", ko: "업로드 후" },
        does: { zh: "视频发出去以后读回播放和互动，对照当初的打分提出调整建议。", ko: "영상을 올린 뒤 조회·반응을 읽고, 처음 점수와 견줘 보정안을 냅니다." },
        stop: { zh: "改不改由人决定，智能体只提建议。", ko: "바꿀지는 사람이 정하고, 에이전트는 제안만 합니다." },
      },
    ],
  },
];

const KIND: Record<Node["kind"], Text> = {
  ai: { zh: "AI", ko: "AI" },
  code: { zh: "程序", ko: "프로그램" },
  human: { zh: "人", ko: "사람" },
};

const STATS: { v: string; t: Text }[] = [
  { v: "11", t: { zh: "个智能体", ko: "개 에이전트" } },
  { v: "20", t: { zh: "份提示词", ko: "개 프롬프트" } },
  { v: "504", t: { zh: "项自动测试", ko: "개 자동 테스트" } },
  { v: "12", t: { zh: "种信息卡", ko: "종 정보 카드" } },
];

export function Engine() {
  const all = LANES.flatMap((l) => l.nodes);
  const [sel, setSel] = useState("05");
  const node = all.find((x) => x.n === sel) ?? all[0];
  const detail = useRef<HTMLDivElement>(null);
  // 휴대폰에서는 칸이 한 줄로 길게 늘어서 설명이 화면 밖에 있으니, 누르면 설명으로 내려 준다
  const pick = (n: string) => {
    setSel(n);
    if (window.matchMedia("(max-width: 990px)").matches) detail.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  return (
    <div className="eng" data-reveal>
      <p className="eng__boss">
        <b>SUPERVISOR</b>
        <T
          zh="总调度把活儿分给下面的智能体；智能体之间不直接对话，结果都交回总调度，再交给下一个。"
          ko="총괄이 아래 에이전트에게 일을 나눠 줍니다. 에이전트끼리는 직접 대화하지 않고, 결과를 총괄에 돌려주면 총괄이 다음으로 넘깁니다."
        />
      </p>

      <div className="eng__lanes">
        {LANES.map((l) => (
          <section className="eng__lane" key={l.word}>
            <h3>
              <b>{l.word}</b> <T zh={l.name.zh} ko={l.name.ko} />
            </h3>
            <ol>
              {l.nodes.map((x) => (
                <li key={x.n}>
                  <button
                    type="button"
                    className={`eng__node is-${x.kind}` + (x.opt ? " is-opt" : "")}
                    aria-pressed={sel === x.n}
                    onClick={() => pick(x.n)}
                  >
                    <span className="eng__n">{x.n}</span>
                    <span className="eng__name">
                      <T zh={x.name.zh} ko={x.name.ko} />
                    </span>
                    <span className="eng__kind">
                      {x.opt ? <T zh={x.opt.zh} ko={x.opt.ko} /> : <T zh={KIND[x.kind].zh} ko={KIND[x.kind].ko} />}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>

      <div className="eng__detail" aria-live="polite" ref={detail}>
        <p className="eng__dname">
          <span>{node.n}</span> <T zh={node.name.zh} ko={node.name.ko} />
        </p>
        <dl>
          <div>
            <dt>
              <T zh="做什么" ko="하는 일" />
            </dt>
            <dd>
              <T zh={node.does.zh} ko={node.does.ko} />
            </dd>
          </div>
          {node.stop && (
            <div>
              <dt>
                <T zh="怎么把关" ko="어떻게 거르나" />
              </dt>
              <dd>
                <T zh={node.stop.zh} ko={node.stop.ko} />
              </dd>
            </div>
          )}
        </dl>
      </div>

      <div className="eng__foot">
        <ul className="eng__stats">
          {STATS.map((s) => (
            <li key={s.v}>
              <b>{s.v}</b>
              <T zh={s.t.zh} ko={s.t.ko} />
            </li>
          ))}
        </ul>
        <p className="eng__links">
          <a href="#bts" className="go go--line">
            <T zh="看样片的幕后记录 ↓" ko="샘플 영상 비하인드 보기 ↓" />
          </a>
          <a
            href="https://github.com/Garyklay28/bilibili-supervisor-agent/blob/main/docs/architecture.md"
            target="_blank"
            rel="noopener noreferrer"
            className="go go--line go--blue"
          >
            <T zh="完整结构图（GitHub，韩文）↗" ko="전체 구조도 (GitHub) ↗" />
          </a>
        </p>
      </div>
    </div>
  );
}
