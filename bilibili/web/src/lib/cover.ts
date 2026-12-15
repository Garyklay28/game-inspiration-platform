import type { Plan } from "./jobs";

// 사람에게 하는 말(출처를 밝혀라·갈무리를 써라)은 생图 모델에 넣지 않는다
const FOR_PEOPLE = /截图|来源|出处|标注|授权|版权|录屏/;

/** 생图 모델에 붙여 넣을 封面 提示词. 작성 담당이 쓴 것(2026-12-15 부터)을 쓰고, 그 전 기획안은 封面 설명으로 만든다 */
export function coverPrompt(plan: Plan): string {
  const tb = plan.thumbnail_brief ?? {};
  if (tb.image_prompt_zh?.trim()) return tb.image_prompt_zh.trim();
  const look = (tb.style_zh ?? "")
    .split(/[，。；;]/)
    .map((s) => s.trim())
    .filter((s) => s && !FOR_PEOPLE.test(s))
    .join("，");
  return [
    `${plan.game ?? "游戏"}视频封面`,
    look,
    tb.text_zh && `画面上用醒目的粗体大字写「${tb.text_zh}」`,
    `${tb.aspect_ratio || "16:9"} 横版构图，主体清晰，高对比，高清，不要水印和多余文字`,
  ]
    .filter(Boolean)
    .join("。") + "。";
}
