import type { ReactNode } from "react";
import { cleanPlan, type Plan } from "@/lib/jobs";
import { coverPrompt } from "@/lib/cover";
import { CoverPrompt } from "./CoverPrompt";
import { mmss } from "@/lib/shots";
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

/** 기획안 본문 (내용은 AI 가 쓴 중국어 원문).
 * 2026-12-15 사용자: 选题依据·要准备的素材·版权检查 은 창작자에게 보이지 않는다(데이터에는 남는다). AI 声明 은 成片 화면에 있다 */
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
          {(plan.hooks ?? []).map((h) => {
            const picked = h.type === plan.selected_hook;
            return (
              <li key={h.type + h.line_zh} className={"doc__row" + (picked ? " is-picked" : "")}>
                <span className={"tag" + (picked ? " tag--pink" : "")}>
                  {h.type}
                  {picked && <T zh=" · 采用" ko=" · 채택" />}
                </span>
                <p>{h.line_zh}</p>
              </li>
            );
          })}
        </ul>
      </Block>

      <Block zh="分段脚本" ko="구간별 대본">
        <ol>
          {(plan.script_sections ?? []).map((s) => (
            <li key={s.start_sec} className="doc__row">
              <span className="doc__time">
                {mmss(s.start_sec)}–{mmss(s.end_sec)}
              </span>
              <div>
                <b>{s.section}</b>
                <p>{s.points_zh}</p>
              </div>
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
          <p className="doc__strong">“{thumb.text_zh}”</p>
          <CoverPrompt text={coverPrompt(plan)} />
        </Block>
      )}

      {(plan.interaction_points ?? []).length > 0 && (
        <Block zh="互动设计" ko="시청자 참여">
          <ul>
            {plan.interaction_points!.map((p) => (
              <li key={p.kind + p.line_zh} className="doc__row">
                <span className="tag">{p.kind}</span>
                <p>{p.line_zh}</p>
              </li>
            ))}
          </ul>
        </Block>
      )}

      {(plan.reference_videos ?? []).length > 0 && (
        <Block zh="参考视频" ko="참고 영상">
          <ul>
            {plan.reference_videos!.map((v) => (
              <li key={v.bvid} className="doc__row">
                <span className="doc__time">
                  <Video bvid={v.bvid} />
                </span>
                <div>
                  <p>
                    <T zh="学：" ko="배울 점: " />
                    {v.learned_zh}
                  </p>
                  <p>
                    <T zh="不照搬：" ko="따라 하지 않을 점: " />
                    {v.not_copied_zh}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </Block>
      )}

      {(plan.facts ?? []).length > 0 && (
        <Block zh="事实和出处" ko="사실과 출처">
          <ul>
            {plan.facts!.map((f) => (
              <li key={f.id} className="doc__row">
                <span className="doc__time">
                  {isHttp(f.url) ? (
                    <a href={f.url} target="_blank" rel="noopener noreferrer">
                      <T zh="原文" ko="원문" /> ↗
                    </a>
                  ) : (
                    <Video bvid={f.source_ref} />
                  )}
                </span>
                <p>{f.claim_zh}</p>
              </li>
            ))}
          </ul>
        </Block>
      )}
    </article>
  );
}
