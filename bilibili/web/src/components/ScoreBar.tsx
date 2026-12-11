import type { Components } from "@/lib/trends";

// 점수 구성 막대: 더하는 세 항목을 쌓고(색 3개, dataviz 검사 통과: 파랑·주황·청록),
// 빼는 경쟁도는 아래 줄에 빗금으로, 최종 점수는 세로 표시선으로 보여 준다.
export const POS_PARTS = [
  { key: "demand", zh: "需求", ko: "수요" },
  { key: "outlier", zh: "互动率", ko: "반응률" },
  { key: "freshness", zh: "新鲜度", ko: "신선도" },
] as const;
export const NEG_PART = { key: "competition", zh: "竞争度", ko: "경쟁도" } as const;

export function ScoreBar({ c, score, max, size = "md" }: { c: Components; score: number; max: number; size?: "md" | "lg" }) {
  const pct = (v: number) => `${(Math.max(0, v) / max) * 100}%`;
  const sum = c.demand + c.outlier + c.freshness;
  const at = Math.max(0, score);
  const label =
    POS_PARTS.map((p) => `${p.zh} ${c[p.key].toFixed(2)}`).join(" + ") + ` − ${NEG_PART.zh} ${c.competition.toFixed(2)} = ${score.toFixed(2)}`;

  return (
    <div className={`sb sb--${size}`} role="img" aria-label={label}>
      <div className="sb__lane">
        {POS_PARTS.map((p, i) => (
          <i
            key={p.key}
            className={`sb__seg sb__seg--${i + 1}`}
            style={{ width: pct(c[p.key]) }}
            data-tip-zh={`${p.zh} +${c[p.key].toFixed(2)}`}
            data-tip-ko={`${p.ko} +${c[p.key].toFixed(2)}`}
          />
        ))}
      </div>
      <div className="sb__lane sb__lane--neg">
        <i
          className="sb__neg"
          style={{ left: pct(at), width: pct(Math.min(c.competition, sum)) }}
          data-tip-zh={`${NEG_PART.zh} −${c.competition.toFixed(2)}`}
          data-tip-ko={`${NEG_PART.ko} −${c.competition.toFixed(2)}`}
        />
      </div>
      <span className="sb__mark" style={{ left: pct(at) }} />
    </div>
  );
}

/** 막대 위 범례: 색만으로 항목을 구분하지 않도록 이름을 함께 쓴다 */
export function ScoreLegend() {
  return (
    <ul className="legend">
      {POS_PARTS.map((p, i) => (
        <li key={p.key}>
          <i className={`legend__sw sb__seg--${i + 1}`} />+ <span data-l="zh">{p.zh}</span>
          <span data-l="ko">{p.ko}</span>
        </li>
      ))}
      <li>
        <i className="legend__sw legend__sw--neg" />− <span data-l="zh">{NEG_PART.zh}</span>
        <span data-l="ko">{NEG_PART.ko}</span>
      </li>
      <li>
        <i className="legend__mark" />
        <span data-l="zh">最终分数</span>
        <span data-l="ko">최종 점수</span>
      </li>
    </ul>
  );
}
