"use client";

import { useEffect, useState } from "react";
import { T } from "@/components/T";

// "기타(직접 입력)"를 골라도 입력창이 안 나와서 못 쓰던 문제(12/15) 수정 —
// select 자체는 name 없이 선택만 맡고, 실제 제출값(name="game")은 이 컴포넌트가
// 상황에 따라 선택값 또는 직접 입력한 텍스트로 채워서 넘긴다.
// 12/17: 게임을 늘리고 플랫폼별로 묶었다. 로블록스 안의 게임은 이름 뒤에 "· 로블록스"를 붙인다.
const ROBLOX = [
  "라이벌 (Rivals)",
  "알 훔치기 (Steal a Brainrot)",
  "브룩헤이븐 (Brookhaven RP)",
  "왁뿌타 (Wax ASMR Tower)",
  "블록스 프루츠 (Blox Fruits)",
  "입양하세요 (Adopt Me!)",
  "정원 키우기 (Grow a Garden)",
  "숲에서의 99일 밤 (99 Nights in the Forest)",
  "드레스 투 임프레스 (Dress to Impress)",
  "머더 미스터리 2 (Murder Mystery 2)",
  "타워 오브 헬 (Tower of Hell)",
  "도어즈 (DOORS)",
  "펫 시뮬레이터 99 (Pet Simulator 99)",
  "비 스웜 시뮬레이터 (Bee Swarm Simulator)",
  "로얄 하이 (Royale High)",
  "블레이드 볼 (Blade Ball)",
  "피쉬 (Fisch)",
  "데드 레일스 (Dead Rails)",
  "자연재해 서바이벌 (Natural Disaster Survival)",
].map((g) => `${g} · 로블록스`);
const GROUPS: { ko: string; games: string[] }[] = [
  { ko: "로블록스 게임", games: ROBLOX },
  {
    ko: "PC · 콘솔",
    games: [
      "마인크래프트 (Minecraft)",
      "리그 오브 레전드 (LoL)",
      "배틀그라운드 (PUBG: Battlegrounds)",
      "발로란트 (Valorant)",
      "오버워치 2 (Overwatch 2)",
      "포트나이트 (Fortnite)",
      "GTA 5 (Grand Theft Auto V)",
      "GTA 6 (Grand Theft Auto VI)",
      "메이플스토리 (MapleStory)",
      "로스트아크 (Lost Ark)",
      "던전앤파이터 (Dungeon & Fighter)",
      "FC 온라인 (FC Online)",
      "서든어택 (Sudden Attack)",
      "스타크래프트 (StarCraft)",
      "이터널 리턴 (Eternal Return)",
      "에이펙스 레전드 (Apex Legends)",
      "어몽 어스 (Among Us)",
      "언더테일 (Undertale)",
      "지오메트리 대시 (Geometry Dash)",
      "빔엔지 드라이브 (BeamNG.drive)",
      "파피 플레이타임 (Poppy Playtime)",
    ],
  },
  {
    ko: "모바일",
    games: [
      "원신 (Genshin Impact)",
      "붕괴: 스타레일 (Honkai: Star Rail)",
      "명조: 워더링 웨이브 (Wuthering Waves)",
      "브롤스타즈 (Brawl Stars)",
      "프리 파이어 (Garena Free Fire)",
      "모바일 레전드 (Mobile Legends: Bang Bang)",
      "배틀그라운드 모바일 (PUBG Mobile)",
      "쿠키런: 킹덤 (Cookie Run: Kingdom)",
    ],
  },
  {
    ko: "닌텐도",
    games: [
      "닌텐도 (Nintendo)",
      "포켓몬스터 (Pokémon)",
      "모여봐요 동물의 숲 (Animal Crossing)",
      "젤다의 전설 (The Legend of Zelda)",
      "슈퍼 마리오 (Super Mario)",
      "슈퍼 마리오 메이커 2 (Super Mario Maker 2)",
      "스플래툰 3 (Splatoon 3)",
    ],
  },
];
const ALL = GROUPS.flatMap((g) => g.games);
const CUSTOM = "__custom__";

export default function GameField() {
  const [choice, setChoice] = useState("");
  const [custom, setCustom] = useState("");
  const isCustom = choice === CUSTOM;

  // 왼쪽 순위에서 게임을 누르면 여기로 들어온다. 목록에 있으면 그 항목을, 없으면 직접 입력으로 채운다.
  useEffect(() => {
    const onPick = (e: Event) => {
      const name = String((e as CustomEvent<string>).detail ?? "");
      if (!name) {
        setChoice(""); // "로블록스"는 안의 게임을 골라야 해서 선택을 비워 둔다
      } else {
        const hit = ALL.find((g) => g === name || g.endsWith(`(${name.replace(/^.*\((.*)\)$/, "$1")})`));
        setChoice(hit ?? CUSTOM);
        if (!hit) setCustom(name);
      }
      document.getElementById("game-select")?.focus();
    };
    window.addEventListener("cutscene-pick-game", onPick);
    return () => window.removeEventListener("cutscene-pick-game", onPick);
  }, []);

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <div className="field">
        <label className="field__label" htmlFor="game-select">
          <T ko="게임" en="Game" />
        </label>
        <select id="game-select" required value={choice} onChange={(e) => setChoice(e.target.value)}>
          <option value="" disabled>
            선택하세요 / Choose a game
          </option>
          {GROUPS.map((grp) => (
            <optgroup key={grp.ko} label={grp.ko}>
              {grp.games.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </optgroup>
          ))}
          <option value={CUSTOM}>기타(직접 입력) / Other</option>
        </select>
        <p className="field__hint">
          <T ko="로블록스 안의 게임은 이름 뒤에 '· 로블록스'가 붙어 있습니다. 목록에 없으면 '기타'를 골라 직접 적어 주세요." en="Games inside Roblox end with '· 로블록스'. If yours isn't listed, choose Other and type it." />
        </p>
      </div>

      {isCustom && (
        <div className="field">
          <label className="field__label">
            <T ko="게임 이름 직접 입력 (로블록스 게임이면 뒤에 '로블록스'라고 적어 주세요)" en="Game name (add 'Roblox' if it's a Roblox game)" />
          </label>
          <input type="text" required value={custom} onChange={(e) => setCustom(e.target.value)} />
        </div>
      )}

      <input type="hidden" name="game" value={isCustom ? custom : choice} />
    </div>
  );
}
