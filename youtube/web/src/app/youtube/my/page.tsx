import Link from "next/link";
import { getRequests, getSignedVideoUrl } from "@/lib/db";
import { currentEmail } from "@/lib/account";
import { PageHead } from "@/components/PageHead";

const STATUS_LABEL: Record<string, string> = {
  접수됨: "접수됨 · 순서대로 처리",
  작업중: "작업중",
  완료: "완료",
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
        신청한 영상의 진행 상태를 보고, 끝난 영상은 내려받거나 편집 화면에서 고칩니다.
      </PageHead>

      <div lang="ko">
        {submitted && (
          <p className="msg msg--ok" style={{ marginBottom: 28 }}>
            신청이 접수됐습니다. 보통 몇 분 안에 끝나며, 상태가 바뀌면 이 화면에서 확인할 수 있습니다.
          </p>
        )}

        <form action="/youtube/my" method="get" className="lookup">
          <div className="field">
            <label className="field__label" htmlFor="my-email">
              계정 이메일
            </label>
            <input id="my-email" type="email" name="email" defaultValue={email} required placeholder="you@example.com" />
          </div>
          <button type="submit" className="go go--line">
            조회
          </button>
        </form>

        {email && requests.length === 0 && (
          <div style={{ display: "grid", gap: 16, justifyItems: "start", marginTop: 34 }}>
            <p className="note">이 이메일로 된 신청이 아직 없습니다.</p>
            <Link href="/youtube/request" className="go">
              첫 쇼츠 만들기 →
            </Link>
          </div>
        )}

        <div style={{ marginTop: 34, borderTop: requests.length ? "1px solid var(--line)" : undefined }}>
          {requests.map((r, i) => (
            <article key={r.id} className="rowcard">
              <h2 className="rowcard__name">
                {r.game}
                <small>
                  NO. {String(r.id).padStart(3, "0")} · {new Date(r.createdAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })} · 크레딧{" "}
                  {r.creditsReserved}개
                </small>
              </h2>
              <div className="rowcard__side">
                <span className={"tag" + (r.status === "완료" ? " tag--hot" : "")}>{STATUS_LABEL[r.status] ?? r.status}</span>
                {r.note && <p>{r.note}</p>}
                <div className="rowcard__acts">
                  {r.status === "완료" && downloadUrls[i] && (
                    <a href={downloadUrls[i]!} target="_blank" rel="noreferrer" className="go go--line">
                      영상 내려받기 ↓
                    </a>
                  )}
                  {r.status === "완료" && r.editPath && r.recordingPath && (
                    <Link href={`/youtube/edit?id=${r.id}&email=${encodeURIComponent(email)}`} className="go go--line go--cream">
                      {r.rerenderEditPath ? "내보내는 중… (편집 화면)" : "편집하기 →"}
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
