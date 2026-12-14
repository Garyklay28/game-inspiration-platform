import Link from "next/link";
import type { ReactNode } from "react";
import type { Research as Data } from "@/lib/jobs";
import { T } from "./T";

const FOUND = "查到了";
const isHttp = (s: string) => /^https?:\/\//.test(s);
const host = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return u;
  }
};

function Source({ url, children }: { url: string; children: ReactNode }) {
  if (!isHttp(url)) return <>{children}</>;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer">
      {children} ↗
    </a>
  );
}

const STATUS_KO: Record<string, string> = { 查到了: "찾음", 只查到一部分: "일부만 찾음", 没查到: "못 찾음" };

/** 창작자의 방향을 어떻게 조사했는가: 질문별 결과, 검색어, 읽은 페이지, 못 찾은 것. 사실은 코드가 원문과 대조한 것만 온다 */
export function Research({ data, gameId, stopped }: { data: Data; gameId: string; stopped: boolean }) {
  const open = data.questions.filter((q) => q.status !== FOUND);
  const weak = data.questions.filter((q) => q.status !== "没查到" && q.sites === 1);
  const overruled = data.overruled ?? [];
  return (
    <section className="look" aria-label="Research">
      <h2 className="look__title">
        <T zh="资料是怎么查的" ko="자료를 어떻게 찾았나" />
      </h2>
      {data.direction && (
        <p className="look__dir">
          <T zh="你的方向" ko="정한 방향" />
          <b>{data.direction}</b>
        </p>
      )}
      <ul className="look__nums">
        <li>
          <b>{data.facts}</b>
          <T zh="条核对过原文的事实" ko="원문과 대조한 사실" />
        </li>
        <li>
          <b>{data.searches.length}</b>
          <T zh="次搜索" ko="번 검색" />
        </li>
        <li>
          <b>{data.pages.length}</b>
          <T zh="个读过的网页" ko="개 페이지 읽음" />
        </li>
      </ul>

      {data.corrections.length > 0 && (
        <div className="look__note">
          <T zh="和你写的不一样的地方" ko="적어 주신 내용과 다른 점" />
          <ul>
            {data.corrections.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
      )}

      {overruled.length > 0 && (
        <div className="look__note">
          <T zh="资料说法不同，没有采用的（视频里不会提）" ko="자료가 엇갈려 쓰지 않은 내용 (영상에는 나오지 않음)" />
          <ul>
            {overruled.map((o) => (
              <li key={o.claim_zh + o.url}>
                {o.claim_zh} <Source url={o.url}>{host(o.url)}</Source>
                <p>
                  <T zh="没采用：" ko="쓰지 않은 이유: " />
                  {o.why_zh}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {weak.length > 0 && (
        <div className="look__note">
          <T
            zh="只有一个网站写到，台词会当事实讲。发布前最好在游戏里确认"
            ko="사이트 한 곳에만 있는 내용입니다. 대사는 사실로 말하니, 올리기 전에 게임에서 확인해 보세요"
          />
          <ul>
            {weak.map((q) => (
              <li key={q.question_zh}>{q.question_zh}</li>
            ))}
          </ul>
        </div>
      )}

      {open.length > 0 && (
        <div className="look__note">
          <T zh="没有查全的问题" ko="다 찾지 못한 질문" />
          <ul>
            {open.map((q) => (
              <li key={q.question_zh}>
                <b>{q.question_zh}</b> <span className="tag"><T zh={q.status} ko={STATUS_KO[q.status] ?? q.status} /></span>
                {q.missing_zh && (
                  <p>
                    <T zh="还缺：" ko="없는 것: " />
                    {q.missing_zh}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {stopped && data.alternatives_zh.length > 0 && (
        <div className="look__note">
          <T zh="可以试试这些相近的方向" ko="이런 가까운 방향은 어떤가요" />
          <div className="look__alts">
            {data.alternatives_zh.map((a) => (
              <Link className="btn" key={a} href={`/plan?game=${encodeURIComponent(gameId)}&idea=${encodeURIComponent(a)}`}>
                {a} →
              </Link>
            ))}
          </div>
        </div>
      )}

      {data.questions.length > 0 && (
        <details className="look__more">
          <summary>
            <T zh={`拆成 ${data.questions.length} 个问题，逐个看查到了什么`} ko={`질문 ${data.questions.length}개로 나눠 찾은 내용 보기`} />
          </summary>
          <ol>
            {data.questions.map((q) => (
              <li key={q.question_zh}>
                <p>
                  <b>{q.question_zh}</b>{" "}
                  <span className="tag">
                    <T zh={q.status} ko={STATUS_KO[q.status] ?? q.status} />
                    {q.sites > 0 && <T zh={` · ${q.sites} 个网站`} ko={` · 사이트 ${q.sites}곳`} />}
                  </span>
                </p>
                <ul>
                  {q.facts.map((f) => (
                    <li key={f.claim_zh + f.url}>
                      {f.claim_zh} <Source url={f.url}>{host(f.url)}</Source>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </details>
      )}

      {data.searches.length + data.pages.length > 0 && (
        <details className="look__more">
          <summary>
            <T zh="搜过的词和读过的网页" ko="검색어와 읽은 페이지" />
          </summary>
          <p className="look__words">
            {data.searches.map((s) => (
              <span className="tag" key={s}>
                {s}
              </span>
            ))}
          </p>
          <ul>
            {data.pages.map((p) => (
              <li key={p.url}>
                <Source url={p.url}>{p.title || host(p.url)}</Source> <small>{host(p.url)}</small>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
