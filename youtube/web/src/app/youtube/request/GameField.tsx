"use client";

import { useState } from "react";

// "기타(직접 입력)"를 골라도 입력창이 안 나와서 못 쓰던 문제(12/15) 수정 —
// select 자체는 name 없이 선택만 맡고, 실제 제출값(name="game")은 이 컴포넌트가
// 상황에 따라 선택값 또는 직접 입력한 텍스트로 채워서 넘긴다.
const GAMES = [
  "라이벌 (Rivals)",
  "알 훔치기 (Steal a Brainrot)",
  "브룩헤이븐 (Brookhaven RP)",
  "마인크래프트 (Minecraft)",
  "왁뿌타 (Wax ASMR Tower)",
  "리그 오브 레전드 (LoL)",
  "배틀그라운드 (PUBG: Battlegrounds)",
  "닌텐도 (Nintendo)",
];
const CUSTOM = "__custom__";

export default function GameField() {
  const [choice, setChoice] = useState("");
  const [custom, setCustom] = useState("");
  const isCustom = choice === CUSTOM;

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <div className="field">
        <label className="field__label">게임</label>
        <select
          required
          value={choice}
          onChange={(e) => setChoice(e.target.value)}
        >
          <option value="" disabled>
            선택하세요
          </option>
          {GAMES.map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
          <option value={CUSTOM}>기타(직접 입력)</option>
        </select>
      </div>

      {isCustom && (
        <div className="field">
          <label className="field__label">게임 이름 직접 입력</label>
          <input
            type="text"
            required
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            placeholder="게임 이름을 입력하세요"
            />
        </div>
      )}

      <input type="hidden" name="game" value={isCustom ? custom : choice} />
    </div>
  );
}
