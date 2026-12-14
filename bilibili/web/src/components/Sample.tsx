"use client";

import { useRef, useState } from "react";
import raw from "@/data/sample.json";
import { mmss } from "@/lib/showcase";
import { T } from "./T";

// 실제로 만든 영상과 그 영상의 실측값(컷·카드·출처). 구간을 누르면 그 자리부터 튼다.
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
          <p className="sbd__title">{raw.title}</p>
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
                <T zh="图片 / 信息卡" ko="그림 / 정보 카드" />
              </dt>
              <dd>
                {raw.pictures} / {raw.cards}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      <p className="smp__h">
        <T zh="案例拆解 · 点一段就从那里播放" ko="구간별 해부 · 누르면 그 자리부터 재생" />
      </p>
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
              <span className="segs__t">
                {mmss(p.start)}–{mmss(p.end)}
              </span>
              <span className="segs__role">
                <T zh={p.zh} ko={p.ko} />
              </span>
              <span className="smp__what">
                <T zh={p.what_zh} ko={p.what_ko} />
                <small>
                  {p.clips > 0 && <T zh={`录像 ${p.clips} 段`} ko={`녹화 ${p.clips}개`} />}
                  {p.clips > 0 && p.pictures > 0 && " · "}
                  {p.pictures > 0 && <T zh={`图片 ${p.pictures} 张`} ko={`그림 ${p.pictures}장`} />}
                </small>
              </span>
            </button>
          </li>
        ))}
      </ol>

      <div className="smp__credits">
        <p>
          <T
            zh="录像来源（CC BY 3.0，已剪辑、裁切、调亮，去掉原声）："
            ko="녹화 출처(CC BY 3.0, 자르고 밝게 했으며 원래 소리는 뺐음): "
          />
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
          <T zh={`图片来源：${raw.sites.join("、")}。游戏画面版权归原权利方所有。`} ko={`그림 출처: ${raw.sites.join(", ")}. 게임 화면의 저작권은 원래 권리자에게 있습니다.`} />
        </p>
        <p>
          <T zh="配音：AI 合成。音乐：" ko="음성: AI 합성. 음악: " />“Crypto” Kevin MacLeod (incompetech.com)，
          <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">
            CC BY 4.0 ↗
          </a>
        </p>
      </div>
    </div>
  );
}
