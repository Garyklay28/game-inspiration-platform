import { mmss, type Shot } from "@/lib/showcase";
import { T } from "./T";

/** 콘티: 컷 카드를 옆으로 넘긴다 (홈 예시와 생성 결과가 같이 쓴다) */
export function Shots({ shots }: { shots: Shot[] }) {
  return (
    <>
      <div className="shots" tabIndex={0} aria-label="Storyboard">
        {shots.map((s) => (
          <article className="shot" key={s.no}>
            <div className="shot__screen">
              <span className="shot__no">#{String(s.no).padStart(2, "0")}</span>
              <span className="shot__src">{s.source}</span>
              {s.screen_text_zh && <span className="shot__cap">{s.screen_text_zh}</span>}
            </div>
            <p className="shot__time">
              {mmss(s.start_sec)}–{mmss(s.end_sec)}
            </p>
            <p className="shot__visual">{s.visual_zh}</p>
            {s.line_zh && <p className="shot__line">“{s.line_zh}”</p>}
            {s.audio_zh && <p className="shot__audio">♪ {s.audio_zh}</p>}
          </article>
        ))}
      </div>
      <p className="shots__hint">
        <T zh={`← 左右滑动查看全部 ${shots.length} 个镜头 →`} ko={`← 옆으로 넘겨 컷 ${shots.length}개 모두 보기 →`} />
      </p>
    </>
  );
}
