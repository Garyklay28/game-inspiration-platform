import Link from "next/link";
import { getRequests, getSignedVideoUrl } from "@/lib/db";
import { currentEmail } from "@/lib/account";

const STATUS_LABEL: Record<string, string> = {
  접수됨: "접수됨 — 순서대로 처리돼요",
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
    <main className="mx-auto max-w-2xl px-6 py-16">
      <p className="text-[.68rem] tracking-[.1em] text-dim mb-2">/ 내 신청</p>
      <h1 className="text-2xl font-bold mb-6">신청 내역</h1>

      {submitted && (
        <p className="border border-accent text-accent text-sm px-4 py-3 mb-8 normal-case">
          신청이 접수됐습니다. 상태가 바뀌면 이 페이지에서 다시 확인하세요.
        </p>
      )}

      <form action="/youtube/my" method="get" className="flex gap-2 mb-10">
        <input
          type="email"
          name="email"
          defaultValue={email}
          required
          placeholder="신청할 때 적은 이메일"
          className="flex-1 border border-line bg-panel px-3 py-2 text-sm normal-case"
        />
        <button type="submit" className="border border-line px-4 py-2 text-sm hover:text-accent">
          조회
        </button>
      </form>

      {email && requests.length === 0 && (
        <p className="text-sm text-dim normal-case">이 이메일로 된 신청이 없습니다.</p>
      )}

      <div className="space-y-4">
        {requests.map((r, i) => (
          <div key={r.id} className="border border-line bg-panel p-5">
            <div className="flex items-center justify-between mb-1">
              <h3 className="font-semibold">{r.game}</h3>
              <span className={r.status === "완료" ? "text-accent text-xs" : "text-dim text-xs"}>
                {STATUS_LABEL[r.status] ?? r.status}
              </span>
            </div>
            {r.note && <p className="text-sm text-dim normal-case mb-2">{r.note}</p>}
            <p className="text-xs text-dim mb-3">
              크레딧 {r.creditsReserved}개 · {new Date(r.createdAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}
            </p>
            {r.status === "완료" && downloadUrls[i] && (
              <a
                href={downloadUrls[i]!}
                target="_blank"
                rel="noreferrer"
                className="inline-block bg-accent text-background px-4 py-2 text-sm font-semibold tracking-wide hover:opacity-90"
              >
                영상 다운로드 →
              </a>
            )}
            {r.status === "완료" && r.editPath && r.recordingPath && (
              <Link
                href={`/youtube/edit?id=${r.id}&email=${encodeURIComponent(email)}`}
                className="inline-block ml-2 border border-line px-4 py-2 text-sm hover:text-accent"
              >
                {r.rerenderEditPath ? "내보내는 중… (편집 화면)" : "편집하기"}
              </Link>
            )}
          </div>
        ))}
      </div>

      <p className="mt-10 text-xs text-dim normal-case">
        <Link href="/youtube" className="hover:text-accent">
          ← 요금제로 돌아가기
        </Link>
      </p>
    </main>
  );
}
