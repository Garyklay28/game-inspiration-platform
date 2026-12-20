import Link from "next/link";
import { getRequests, getSignedVideoUrl } from "@/lib/db";
import { currentEmail } from "@/lib/account";
import { PageHead } from "@/components/PageHead";
import { T } from "@/components/T";

const STATUS_LABEL: Record<string, { ko: string; en: string }> = {
  접수됨: { ko: "접수됨 · 순서대로 처리", en: "Queued" },
  작업중: { ko: "작업중", en: "In progress" },
  완료: { ko: "완료", en: "Done" },
};

// 고객용 "내 신청" 대시보드 — admin_page_requirements.md #4(사용자별 생성물
// 갤러리·다운로드)의 최소 구현. 로그인이 없어서 신청 때 적은 이메일로만 조회한다
// (보안이 필요한 민감정보는 아니라서 지금은 이 수준으로 충분하다고 보고,
// 실제 서비스로 갈 때는 users 테이블 기반 로그인으로 바꿔야 함).
// searchParams를 읽는 라우트라 prerender가 안 됨 (checkout/success와 동일 이유).
export const instant = false;

export default async function MyRequestsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const sp = await searchParams;
  const email = typeof sp.email === "string" ? sp.email : ((await currentEmail()) ?? "");
  const submitted = sp.submitted === "1";

  const requests = email ? await getRequests(email) : [];
  const downloadUrls = await Promise.all(
    requests.map((r) => (r.status === "완료" ? getSignedVideoUrl(r.videoUrl) : Promise.resolve(null))),
  );

  return (
    <main className="page">
      <PageHead kicker="/ YOUTUBE / MY SHORTS" word="SHORTS">
        <T ko="신청한 영상의 진행 상태를 보고, 끝난 영상은 내려받거나 편집 화면에서 고칩니다." en="Track your requests. Download finished videos or fine-tune them in the editor." />
      </PageHead>

      <div>
        {submitted && (
          <p className="msg msg--ok" style={{ marginBottom: 28 }}>
            <T ko="신청이 접수됐습니다. 보통 몇 분 안에 끝나며, 상태가 바뀌면 이 화면에서 확인할 수 있습니다." en="Request received. It usually finishes in a few minutes. Check this page for updates." />
          </p>
        )}

        {requests.some((r) => r.status === "완료") && (
          <p className="msg msg--ok" style={{ marginBottom: 28 }}>
            <T ko="영상을 써 보셨다면 2분 설문으로 의견을 남겨 주세요. " en="Tried a video? Tell us how it went in a two-minute survey. " />
            <Link href="/youtube/survey" style={{ textDecoration: "underline", textUnderlineOffset: 3 }}>
              <T ko="설문 하러 가기 →" en="Take the survey →" />
            </Link>
          </p>
        )}

        <form action="/youtube/my" method="get" className="lookup">
          <div className="field">
            <label className="field__label" htmlFor="my-email">
              <T ko="계정 이메일" en="Account email" />
            </label>
            <input id="my-email" type="email" name="email" defaultValue={email} required placeholder="you@example.com" />
          </div>
          <button type="submit" className="go go--line">
            <T ko="조회" en="Look up" />
          </button>
        </form>

        {email && requests.length === 0 && (
          <div style={{ display: "grid", gap: 16, justifyItems: "start", marginTop: 34 }}>
            <p className="note">
              <T ko="이 이메일로 된 신청이 아직 없습니다." en="No requests under this email yet." />
            </p>
            <Link href="/youtube/request" className="go">
              <T ko="첫 쇼츠 만들기 →" en="Make your first Short →" />
            </Link>
          </div>
        )}

        <div style={{ marginTop: 34, borderTop: requests.length ? "1px solid var(--line)" : undefined }}>
          {requests.map((r, i) => (
            <article key={r.id} className="rowcard">
              <h2 className="rowcard__name">
                {r.game}
                <small>
                  NO. {String(r.id).padStart(3, "0")} · {new Date(r.createdAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })} ·{" "}
                  {r.creditsReserved} CR
                </small>
              </h2>
              <div className="rowcard__side">
                <span className={"tag" + (r.status === "완료" || r.autoStatus === "planned" ? " tag--hot" : "")}>
                  {r.autoStatus === "planned" ? (
                    <T ko="기획안 확인 필요" en="Plan to review" />
                  ) : r.autoStatus === "confirmed" ? (
                    <T ko="작업중" en="In progress" />
                  ) : STATUS_LABEL[r.status] ? (
                    <T ko={STATUS_LABEL[r.status].ko} en={STATUS_LABEL[r.status].en} />
                  ) : (
                    r.status
                  )}
                </span>
                {r.note && <p>{r.note}</p>}
                {r.autoStatus === "planned" && (
                  <p>
                    <T ko="기획안이 나왔습니다. 확인하고 확정하면 영상을 만듭니다." en="Your plan is ready. Review and confirm it to start the video." />
                  </p>
                )}
                {r.autoStatus === "confirmed" && (
                  <p>
                    <T ko="기획안을 확정했습니다. 영상을 만드는 중입니다(보통 2~4분)." en="Plan confirmed. The video is rendering (usually 2 to 4 minutes)." />
                  </p>
                )}
                <div className="rowcard__acts">
                  {r.autoStatus === "planned" && r.editPath && (
                    <Link href={`/youtube/plan?id=${r.id}&email=${encodeURIComponent(email)}`} className="go">
                      <T ko="기획안 확인하고 확정 →" en="Review & confirm plan →" />
                    </Link>
                  )}
                  {r.status === "완료" && downloadUrls[i] && (
                    <a href={downloadUrls[i]!} target="_blank" rel="noreferrer" className="go go--line">
                      <T ko="영상 내려받기 ↓" en="Download ↓" />
                    </a>
                  )}
                  {r.status === "완료" && downloadUrls[i] && (
                    <Link href={`/youtube/publish?id=${r.id}&email=${encodeURIComponent(email)}`} className="go">
                      <T ko="올리기 준비 →" en="Get ready to post →" />
                    </Link>
                  )}
                  {r.status === "완료" && r.editPath && (
                    <Link href={`/youtube/plan?id=${r.id}&email=${encodeURIComponent(email)}`} className="go go--line">
                      <T ko="기획안 보기 →" en="View plan →" />
                    </Link>
                  )}
                  {r.status === "완료" && r.editPath && r.recordingPath && (
                    <Link href={`/youtube/edit?id=${r.id}&email=${encodeURIComponent(email)}`} className="go go--line go--cream">
                      {r.rerenderEditPath ? <T ko="내보내는 중… (편집 화면)" en="Exporting… (open editor)" /> : <T ko="편집하기 →" en="Edit →" />}
                    </Link>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </main>
  );
}
