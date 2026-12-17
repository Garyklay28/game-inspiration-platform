import type { Metadata } from "next";
import { Decode } from "@/components/Decode";
import { SurveyForm } from "@/components/SurveyForm";
import { T } from "@/components/T";
import { serverSupabase } from "@/lib/supabase/server";
import { hasSupabase } from "@/lib/supabase/env";

// 2026-12-17 사용자: YouTube 쪽처럼 설문 페이지를 둔다 (supabase/018_survey.sql).
// 결과 아래 세 가지 평가(010_feedback)는 그대로 두고, 여기서는 서비스 전체를 써 본 느낌을 묻는다.
// 로그인하지 않아도 낼 수 있고, 로그인했으면 계정 번호가 함께 남는다. 결과는 관리 페이지 「数据」에서 본다.
export const metadata: Metadata = {
  title: "用户问卷 | CUTSCENE BILIBILI",
  description: "用过 CUTSCENE B站版后的感受问卷，大约 2 分钟。",
};
export const dynamic = "force-dynamic";

export default async function SurveyPage() {
  const supabase = await serverSupabase();
  const claims = supabase ? (await supabase.auth.getClaims()).data?.claims : null;

  return (
    <main className="page">
      <header className="page-head">
        <p className="page-head__kicker">/ BILIBILI · SURVEY</p>
        <Decode as="h1" className="page-head__title" text="SURVEY" stagger={0.05} />
        <p className="page-head__meta">
          <T
            zh="用过之后感觉怎么样？大约 2 分钟。只想评某一份策划案或成片，可以用结果页下面的评价。"
            ko="써 보니 어떠셨나요? 2분 정도 걸립니다. 기획안이나 영상 하나만 평가하려면 결과 페이지 아래의 평가를 써 주세요."
          />
        </p>
      </header>

      <section className="sup__sec">
        <div>
          <h2 className="title">
            <T zh="用户问卷" ko="사용자 설문" />
          </h2>
          <p className="note">
            <T
              zh="一共 13 题，都可以跳过，只有评分题至少要选 3 题。回答只有团队能看到，用来决定接下来先改什么。"
              ko="모두 13문항이고 건너뛰어도 되지만, 점수 문항은 3개 이상 골라 주세요. 답변은 팀만 보며, 다음에 무엇부터 고칠지 정하는 데 씁니다."
            />
          </p>
        </div>
        <div>
          {hasSupabase ? (
            <SurveyForm signedIn={!!claims} />
          ) : (
            <p className="note">
              <T zh="问卷暂时不能用。" ko="설문을 지금은 쓸 수 없습니다." />
            </p>
          )}
        </div>
      </section>
    </main>
  );
}
