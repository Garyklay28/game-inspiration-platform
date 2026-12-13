import type { ReactNode } from "react";
import { cleanPlan, type Plan } from "@/lib/jobs";
import { mmss } from "@/lib/showcase";
import { Shots } from "./Shots";
import { T } from "./T";

const isBvid = (s: string) => /^BV[0-9A-Za-z]{10}$/.test(s);
const isHttp = (s: string | undefined): s is string => /^https?:\/\//.test(s ?? "");

function Block({ zh, ko, children }: { zh: string; ko: string; children: ReactNode }) {
  return (
    <section className="doc__block">
      <h3>
        <T zh={zh} ko={ko} />
      </h3>
      <div>{children}</div>
    </section>
  );
}

function Video({ bvid }: { bvid: string }) {
  if (!isBvid(bvid)) return <>{bvid}</>;
  return (
    <a href={`https://www.bilibili.com/video/${bvid}`} target="_blank" rel="noopener noreferrer">
      {bvid} ↗
    </a>
  );
}

/** 기획안 본문 (내용은 AI 가 쓴 중국어 원문) */
export function PlanDoc({ plan: raw }: { plan: Plan }) {
  const plan = cleanPlan(raw);
  const [title, ...others] = plan.titles ?? [];
  const thumb = plan.thumbnail_brief;
  return (
    <article className="doc">
      <header className="doc__head">
        <h2>{title}</h2>
        <p className="doc__tags">
          {plan.content_type && <span className="tag">{plan.content_type}</span>}
          {plan.target_duration_sec ? <span className="tag">{mmss(plan.target_duration_sec)}</span> : null}
          {(plan.platform_extras?.tags_zh ?? []).map((t) => (
            <span className="tag" key={t}>
              #{t}
            </span>
          ))}
        </p>
        {plan.audience_promise_zh && <p className="doc__lead">{plan.audience_promise_zh}</p>}
      </header>

      {plan.shots?.length ? (
        <section className="doc__shots">
          <h3>
            <T zh="分镜" ko="콘티" />
          </h3>
          <Shots shots={plan.shots} />
        </section>
      ) : null}

      <Block zh="开场钩子" ko="시작 훅">
        <ul>
          {(plan.hooks ?? []).map((h) => (
            <li key={h.type + h.line_zh} className={h.type === plan.selected_hook ? "is-picked" : ""}>
              <span className={"tag" + (h.type === plan.selected_hook ? " tag--pink" : "")}>
                {h.type}
                {h.type === plan.selected_hook && <T zh=" · 采用" ko=" · 채택" />}
              </span>{" "}
              {h.line_zh}
            </li>
          ))}
        </ul>
      </Block>

      <Block zh="分段脚本" ko="구간별 대본">
        <ol className="doc__script">
          {(plan.script_sections ?? []).map((s) => (
            <li key={s.start_sec}>
              <span className="doc__time">
                {mmss(s.start_sec)}–{mmss(s.end_sec)}
              </span>
              <b>{s.section}</b>
              <p>{s.points_zh}</p>
            </li>
          ))}
        </ol>
      </Block>

      {others.length > 0 && (
        <Block zh="其他标题" ko="다른 제목 후보">
          <ul>
            {others.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </Block>
      )}

      {thumb && (
        <Block zh="封面" ko="썸네일">
          <p>
            <b>“{thumb.text_zh}”</b> {thumb.aspect_ratio}
          </p>
          <p>{thumb.style_zh}</p>
        </Block>
      )}

      {(plan.interaction_points ?? []).length > 0 && (
        <Block zh="互动设计" ko="시청자 참여">
          <ul>
            {plan.interaction_points!.map((p) => (
              <li key={p.kind + p.line_zh}>
                <span className="tag">{p.kind}</span> {p.line_zh}
              </li>
            ))}
          </ul>
        </Block>
      )}

      {(plan.assets_needed ?? []).length > 0 && (
        <Block zh="要准备的素材" ko="준비할 소재">
          <ul>
            {plan.assets_needed!.map((a) => (
              <li key={a.asset_zh}>
                <span className="tag">{a.source}</span> <b>{a.asset_zh}</b>
                <p>
                  {a.how_to_get_zh}
                  {a.license_zh ? `（${a.license_zh}）` : ""}
                </p>
              </li>
            ))}
          </ul>
        </Block>
      )}

      <Block zh="选题依据" ko="주제를 고른 이유">
        <p>{plan.rationale_zh}</p>
      </Block>

      <Block zh="参考视频" ko="참고 영상">
        <ul>
          {(plan.reference_videos ?? []).map((v) => (
            <li key={v.bvid}>
              <Video bvid={v.bvid} />
              <p>
                <T zh="学：" ko="배울 점: " />
                {v.learned_zh}
              </p>
              <p>
                <T zh="不照搬：" ko="따라 하지 않을 점: " />
                {v.not_copied_zh}
              </p>
            </li>
          ))}
        </ul>
      </Block>

      {(plan.facts ?? []).length > 0 && (
        <Block zh="事实和出处" ko="사실과 출처">
          <ul>
            {plan.facts!.map((f) => (
              <li key={f.id}>
                {f.claim_zh}{" "}
                {isHttp(f.url) ? (
                  <a href={f.url} target="_blank" rel="noopener noreferrer">
                    <T zh="原文" ko="원문" /> ↗
                  </a>
                ) : (
                  <Video bvid={f.source_ref} />
                )}
              </li>
            ))}
          </ul>
        </Block>
      )}

      <Block zh="版权检查" ko="저작권 점검">
        <ul>
          {(plan.copyright_checklist ?? []).map((c) => (
            <li key={c}>{c}</li>
          ))}
          {plan.ai_use?.disclosure_zh && <li>{plan.ai_use.disclosure_zh}</li>}
        </ul>
      </Block>
    </article>
  );
}
