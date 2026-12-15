// 결제로 받은 크레딧을 실제로 쓰는 신청 폼. admin_page_requirements.md #4의
// 고객 쪽 입구 — 12/15: 결제 완료 화면에 "쓸 곳"이 없다는 지적 반영.
// 로그인 기능은 아직 없어서, 신청 때 적은 이메일로 본인 신청만 나중에 조회한다
// (/youtube/my). 제출되면 Admin 큐에 올라가고, 실제 쇼츠 제작·승인은 사람이
// yt_pipeline으로 직접 한다 (AGENTS.md "사람이 정할 것").
const GAMES = ["라이벌 (Rivals)", "알 훔치기 (Steal a Brainrot)", "브룩헤이븐 (Brookhaven RP)", "기타(직접 입력)"];

// searchParams를 읽는 라우트라 prerender가 안 됨 (checkout/success와 동일 이유).
export const instant = false;

export default async function RequestPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const sp = await searchParams;
  const credits = typeof sp.credits === "string" ? sp.credits : "";
  const ref = typeof sp.ref === "string" ? sp.ref : "";

  return (
    <main className="mx-auto max-w-lg px-6 py-16">
      <p className="text-[.68rem] tracking-[.1em] text-dim mb-2">/ 쇼츠 제작 신청</p>
      <h1 className="text-2xl font-bold mb-2">어떤 게임으로 만들까요?</h1>
      <p className="text-dim mb-8 normal-case leading-relaxed">
        {credits ? `보유 크레딧 ${credits}개로 ` : ""}
        신청을 넣으면 Admin 큐에 올라가고, 실제 쇼츠는 운영자가 녹화 영상을
        받아 직접 편집·검수한 뒤 완료 처리합니다. 완료되면 아래 &quot;내 신청 보기&quot;
        페이지에서 다운로드 링크를 확인할 수 있어요.
      </p>

      <form action="/api/requests" method="post" className="space-y-5">
        <input type="hidden" name="credits" value={credits} />
        {ref && <p className="text-xs text-dim">결제 거래번호: {ref}</p>}

        <div>
          <label className="block text-sm mb-1">이메일 (신청 조회용)</label>
          <input
            type="email"
            name="email"
            required
            placeholder="you@example.com"
            className="w-full border border-line bg-panel px-3 py-2 text-sm normal-case"
          />
        </div>

        <div>
          <label className="block text-sm mb-1">게임</label>
          <select
            name="game"
            required
            defaultValue=""
            className="w-full border border-line bg-panel px-3 py-2 text-sm normal-case"
          >
            <option value="" disabled>
              선택하세요
            </option>
            {GAMES.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm mb-1">요청 사항 (선택)</label>
          <textarea
            name="note"
            rows={4}
            placeholder="원하는 각도, 참고하고 싶은 영상, 녹화본 보관 위치 등"
            className="w-full border border-line bg-panel px-3 py-2 text-sm normal-case"
          />
        </div>

        <button
          type="submit"
          className="w-full bg-accent text-background py-3 text-sm font-semibold tracking-wide hover:opacity-90"
        >
          신청하기
        </button>
      </form>
    </main>
  );
}
