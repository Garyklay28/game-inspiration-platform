import Link from "next/link";
import { PageHead } from "@/components/PageHead";
import { T } from "@/components/T";
import { EXPERIENCE, LIKERT } from "@/lib/survey-types";

// 12/16 교수님 피드백: 사용자 테스트 설문(VOC). 써 본 사람에게 이 주소를 보내 답을 받는다.
// 결과는 관리자 화면의 "설문 · VOC" 구간에서 평균과 주관식 답으로 본다.
export const instant = false;

export default async function SurveyPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const sp = await searchParams;

  if (sp.sent === "1") {
    return (
      <main className="page">
        <PageHead kicker="/ YOUTUBE / SURVEY" word="THANKS">
          <T ko="답해 주셔서 고맙습니다. 남겨 주신 의견은 다음 수정에 반영합니다." en="Thank you. Your answers go straight into the next round of fixes." />
        </PageHead>
        <div className="rowcard__acts">
          <Link href="/youtube" className="go">
            HOME →
          </Link>
          <Link href="/youtube/support" className="go go--line">
            <T ko="더 할 말이 있으면 문의로" en="More to say? Open a ticket" />
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="page">
      <PageHead kicker="/ YOUTUBE / SURVEY" word="SURVEY">
        <T
          ko="써 보신 느낌을 알려 주세요. 2분이면 됩니다. 이름은 받지 않습니다."
          en="Tell us how it went. It takes about two minutes, and we don't ask for your name."
        />
      </PageHead>

      <form action="/api/survey" method="post" className="survey">
        {sp.error && (
          <p className="msg msg--err">
            <T ko="저장하지 못했습니다. 점수 문항을 3개 이상 고르고 다시 보내 주세요." en="We couldn't save it. Answer at least three of the rating questions and send again." />
          </p>
        )}

        <fieldset className="survey__q">
          <legend>
            <span>01</span>
            <T ko="게임 영상을 올려 본 적이 있나요?" en="Have you uploaded gameplay videos before?" />
          </legend>
          <div className="survey__opts">
            {EXPERIENCE.map((e) => (
              <label key={e.id} className="survey__opt">
                <input type="radio" name="experience" value={e.id} />
                <span>
                  <T ko={e.ko} en={e.en} />
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="survey__q field">
          <label htmlFor="sv-game">
            <span>02</span>
            <T ko="어떤 게임 영상으로 써 보셨나요?" en="Which game did you try it with?" />
          </label>
          <input id="sv-game" type="text" name="game" maxLength={80} />
        </div>

        <p className="survey__scale">
          <T ko="아래 문항은 1(전혀 아니다)부터 5(매우 그렇다)까지 고릅니다." en="Rate the next items from 1 (not at all) to 5 (very much)." />
        </p>
        {LIKERT.map((q, i) => (
          <fieldset key={q.id} className="survey__q">
            <legend>
              <span>{String(i + 3).padStart(2, "0")}</span>
              <T ko={q.ko} en={q.en} />
            </legend>
            <div className="survey__opts survey__opts--5">
              {[1, 2, 3, 4, 5].map((n) => (
                <label key={n} className="survey__opt">
                  <input type="radio" name={`q_${q.id}`} value={n} />
                  <span>{n}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}

        <fieldset className="survey__q">
          <legend>
            <span>09</span>
            <T ko="다른 크리에이터에게 추천하고 싶은 정도 (0 = 전혀, 10 = 꼭)" en="How likely are you to recommend it to another creator? (0 = not at all, 10 = definitely)" />
          </legend>
          <div className="survey__opts survey__opts--11">
            {Array.from({ length: 11 }, (_, n) => (
              <label key={n} className="survey__opt">
                <input type="radio" name="nps" value={n} />
                <span>{n}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {[
          { id: "good", n: "10", ko: "좋았던 점", en: "What worked well" },
          { id: "bad", n: "11", ko: "불편했거나 막혔던 점", en: "What was confusing or got in your way" },
          { id: "wish", n: "12", ko: "있었으면 하는 기능", en: "What you wish it could do" },
        ].map((q) => (
          <div key={q.id} className="survey__q field">
            <label htmlFor={`sv-${q.id}`}>
              <span>{q.n}</span>
              <T ko={q.ko} en={q.en} />
            </label>
            <textarea id={`sv-${q.id}`} name={q.id} rows={3} maxLength={2000} />
          </div>
        ))}

        <button type="submit" className="go">
          <T ko="설문 보내기 →" en="Send →" />
        </button>
      </form>
    </main>
  );
}
