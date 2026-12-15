"use client";

import { useState } from "react";
import { T } from "./T";

/** 封面 提示词과 복사 버튼. 글은 서버에서 만들어 넘긴다(기획안 전체를 브라우저로 보내지 않게) */
export function CoverPrompt({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      },
      () => {},
    );
  return (
    <div className="cover">
      <pre className="cover__prompt">{text}</pre>
      <div className="cover__row">
        <button className="btn" onClick={copy}>
          {copied ? <T zh="已复制" ko="복사했습니다" /> : <T zh="复制生图提示词" ko="이미지 프롬프트 복사" />}
        </button>
        <p className="cover__tip">
          <T
            zh="粘贴到即梦、豆包、Midjourney 等生图工具。想让角色更像，可以同时上传一张官方图作参考图。"
            ko="即梦·豆包·Midjourney 같은 이미지 생성 도구에 붙여 넣으세요. 캐릭터를 더 비슷하게 하려면 공식 이미지를 참고 이미지로 함께 올리세요."
          />
        </p>
      </div>
    </div>
  );
}
