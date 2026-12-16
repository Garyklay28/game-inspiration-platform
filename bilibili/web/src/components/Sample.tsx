"use client";

import { useRef, useState } from "react";
import raw from "@/data/sample.json";
import { mmss } from "@/lib/shots";
import { T } from "./T";

// 실제로 만든 영상과 그 영상의 실측값(컷·카드). 구간을 누르면 그 자리부터 튼다.
// 2026-12-16 사용자: 「幕后」(에이전트 기록)는 뺐다. 소재를 어디서 얻는지 잠재 사용자에게 다 보일 필요가 없다.
export function Sample() {
  const video = useRef<HTMLVideoElement>(null);
  const [now, setNow] = useState(-1);
  const at = raw.parts.findIndex((p) => now >= p.start && now < p.end);

  const go = (t: number) => {
    const v = video.current;
    if (!v) return;
    v.currentTime = t + 0.05;
    setNow(t + 0.05);
    v.play().catch(() => {});
    if (v.getBoundingClientRect().top < 0) v.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  return (
    <div className="smp" data-reveal>
      <div className="smp__top">
        <video
          ref={video}
          className="smp__video"
          src={raw.file}
          poster={raw.poster}
          controls
          playsInline
          preload="none"
          onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)}
        />
        <div className="smp__side">
          <p className="title">{raw.title}</p>
          <dl className="smp__facts">
            <div>
              <dt>
                <T zh="时长" ko="길이" />
              </dt>
              <dd>{mmss(raw.length)}</dd>
            </div>
            <div>
              <dt>
                <T zh="镜头" ko="컷" />
              </dt>
              <dd>{raw.shots}</dd>
            </div>
            <div>
              <dt>
                <T zh="游戏录像" ko="게임 녹화" />
              </dt>
              <dd>
                {raw.clips}
                <small>
                  <T zh={`段 · 占 ${Math.round(raw.clip_share * 100)}%`} ko={`개 · ${Math.round(raw.clip_share * 100)}%`} />
                </small>
              </dd>
            </div>
            <div>
              <dt>
                <T zh="图片 / 信息卡" ko="이미지 / 정보 카드" />
              </dt>
              <dd>
                {raw.pictures} / {raw.cards}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      <h3 className="smp__h">
        <T zh="案例拆解 · 点一段就从那里播放" ko="구간별 분석 · 누르면 그 구간부터 재생" />
      </h3>

      <div className="tl" aria-hidden="true">
        {raw.parts.map((p, i) => (
          <i key={i} className={i === 0 ? "is-hook" : ""} style={{ flexGrow: p.end - p.start }}>
            <b>{i + 1}</b>
          </i>
        ))}
      </div>
      <div className="tl__axis" aria-hidden="true">
        <span>00:00</span>
        <span>{mmss(raw.length)}</span>
      </div>
      <ol className="segs smp__segs">
        {raw.parts.map((p, i) => (
          <li key={i} className={i === at ? "is-now" : ""}>
            <button type="button" onClick={() => go(p.start)} aria-current={i === at}>
              <span className="segs__n">{i + 1}</span>
              <span className="segs__role">
                <T zh={p.zh} ko={p.ko} />
              </span>
              <span className="segs__t">
                {mmss(p.start)}–{mmss(p.end)}
              </span>
              <span className="smp__what">
                <T zh={p.what_zh} ko={p.what_ko} />
                <small>
                  {p.clips > 0 && <T zh={`录像 ${p.clips} 段`} ko={`녹화 ${p.clips}개`} />}
                  {p.clips > 0 && p.pictures > 0 && " · "}
                  {p.pictures > 0 && <T zh={`图片 ${p.pictures} 张`} ko={`이미지 ${p.pictures}장`} />}
                </small>
              </span>
            </button>
          </li>
        ))}
      </ol>

      {/* CC BY 가 요구하는 것만 (작가·제목·링크·라이선스), 기본은 접어 둔다.
          2026-12-16 사용자: 소재를 어디서 얻는지 늘어놓지 않는다. 그림 출처와 편집 과정은 빼고, 영상 안에도 출처가 찍혀 있다 */}
      <details className="smp__lic">
        <summary>
          <T zh="授权说明" ko="라이선스 안내" />
        </summary>
        <p>
          <T zh="片中录像片段改编自：" ko="영상 속 녹화 장면은 다음 작품을 편집해 사용했습니다: " />
          {raw.recordings.map((v, i) => (
            <span key={v.url}>
              {i > 0 && "、"}
              <a href={v.url} target="_blank" rel="noopener noreferrer">
                {v.channel}《{v.title}》
              </a>
            </span>
          ))}{" "}
          <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener noreferrer">
            CC BY 3.0 ↗
          </a>
        </p>
        <p>
          <T zh="音乐：" ko="음악: " />“Crypto” Kevin MacLeod (incompetech.com)，
          <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">
            CC BY 4.0 ↗
          </a>
        </p>
      </details>
    </div>
  );
}
