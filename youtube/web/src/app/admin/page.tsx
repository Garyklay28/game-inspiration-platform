import { getPaymentLog, getRequests, getServiceStopped, getUsageLog, isUsingRealDb } from "@/lib/db";
import StopButton from "./StopButton";
import ByokForm from "./ByokForm";
import LogoutButton from "./LogoutButton";
import RequestRow from "./RequestRow";

// 매 요청마다 최신 결제·신청·사용 내역을 봐야 하는 페이지라 정적 셸로 구워지면
// 안 된다 — connection()을 쓰는 db.ts 읽기 함수들과 맞춰 블로킹 렌더로 둔다.
export const instant = false;

// Admin 페이지 — 장유림 담당, 12/4 회의에서 가장 어렵다고 짚은 부분.
// docs/admin_page_requirements.md 의 4개 요구사항을 이 페이지가 담는다:
// 1) 사용자별 크레딧 사용 로그  2) 긴급 생성중지 버튼
// 3) 장애 시 BYOK 폴백 입력    4) 대시보드(사용 내역 + 신청 큐/생성물)
// 12/15: 수익화 검증(가상 결제 로그 + CSV 내보내기) + 신청 큐(결제 후 실제로
// 쓰는 경로가 없다는 지적 반영) 추가. 메인 사이트와 같은 팔레트·글꼴로 맞춤.
export default async function AdminPage() {
  const [usageLog, paymentLog, requests, stopped, realDb] = await Promise.all([
    getUsageLog(),
    getPaymentLog(),
    getRequests(),
    getServiceStopped(),
    Promise.resolve(isUsingRealDb()),
  ]);
  const totalCredits = usageLog.reduce((sum, e) => sum + e.creditsUsed, 0);
  const totalRevenue = paymentLog
    .filter((p) => p.status === "succeeded")
    .reduce((sum, p) => sum + p.amountKrw, 0);
  const openRequests = requests.filter((r) => r.status !== "완료").length;

  return (
    <main className="mx-auto max-w-4xl px-6 py-12 space-y-10">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Admin</h1>
          <p className="text-sm text-dim normal-case">
            {realDb
              ? "Supabase에 연결됨 — 실 데이터입니다."
              : "SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY 미설정 — 목(mock) 데이터입니다."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`text-xs px-3 py-1 border ${
              realDb ? "border-accent text-accent" : "border-line text-dim"
            }`}
          >
            {realDb ? "LIVE" : "MOCK"}
          </span>
          <LogoutButton />
        </div>
      </header>

      <section className="border border-line bg-panel p-5">
        <h2 className="font-semibold mb-2">긴급 생성중지</h2>
        <p className="text-sm text-dim mb-3 normal-case">
          서비스 장애가 감지되면 이 버튼으로 전체 생성 요청을 즉시 멈춥니다.
        </p>
        <StopButton initialStopped={stopped} />
      </section>

      <section className="border border-line bg-panel p-5">
        <h2 className="font-semibold mb-2">BYOK 폴백 (장애 시 자기 API 키 사용)</h2>
        <p className="text-sm text-dim mb-3 normal-case">
          서비스 장애 중에도 사용자가 자기 API 키를 넣으면 계속 쓸 수 있게 합니다.
          (아직 저장은 안 함 — 암호화 저장 설계 전 단계)
        </p>
        <ByokForm />
      </section>

      <section>
        <div className="flex items-center justify-between mb-1">
          <h2 className="font-semibold">
            신청 큐 {openRequests > 0 && <span className="text-accent">({openRequests}건 대기)</span>}
          </h2>
        </div>
        <p className="text-xs text-dim normal-case mb-3">
          결제한 고객이 /youtube/request 에서 넣은 신청입니다. 녹화 영상을 받아 실제
          yt_pipeline으로 제작한 뒤, 완성 영상 링크를 넣고 상태를 &quot;완료&quot;로 바꾸면
          고객이 /youtube/my 에서 바로 다운로드할 수 있습니다.
        </p>
        {requests.length === 0 ? (
          <p className="text-sm text-dim normal-case">아직 신청이 없습니다.</p>
        ) : (
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-line text-left text-dim">
                <th className="py-2 font-normal">이메일</th>
                <th className="py-2 font-normal">게임</th>
                <th className="py-2 font-normal">요청사항</th>
                <th className="py-2 font-normal">크레딧</th>
                <th className="py-2 font-normal">상태</th>
                <th className="py-2 font-normal">원본 녹화</th>
                <th className="py-2 font-normal">완성 영상</th>
                <th className="py-2 font-normal">신청일</th>
                <th className="py-2 font-normal"></th>
              </tr>
            </thead>
            <tbody>
              {requests.map((r) => (
                <RequestRow key={r.id} request={r} />
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold">사용 내역 (총 {totalCredits} 크레딧)</h2>
          <a
            href="/api/admin/export/usage"
            className="text-xs border border-line px-3 py-1.5 hover:text-accent"
          >
            CSV 다운로드
          </a>
        </div>
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="border-b border-line text-left text-dim">
              <th className="py-2 font-normal">사용자</th>
              <th className="py-2 font-normal">작업</th>
              <th className="py-2 font-normal">크레딧</th>
              <th className="py-2 font-normal">시각</th>
            </tr>
          </thead>
          <tbody>
            {usageLog.map((e) => (
              <tr key={e.id} className="border-b border-line">
                <td className="py-2 normal-case">{e.userName}</td>
                <td className="py-2 normal-case">{e.action}</td>
                <td className="py-2">{e.creditsUsed}</td>
                <td className="py-2 text-dim">
                  {new Date(e.createdAt).toLocaleString("ko-KR")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section>
        <div className="flex items-center justify-between mb-1">
          <h2 className="font-semibold">가상 결제 로그 (총 ₩{totalRevenue.toLocaleString()})</h2>
          <a
            href="/api/admin/export/payments"
            className="text-xs border border-line px-3 py-1.5 hover:text-accent"
          >
            CSV 다운로드
          </a>
        </div>
        <p className="text-xs text-accent mb-3 normal-case">
          실제 PG 연동 전 — provider_ref가 VIRTUAL-로 시작하는 결제는 전부 가상 결제입니다.
        </p>
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="border-b border-line text-left text-dim">
              <th className="py-2 font-normal">요금제</th>
              <th className="py-2 font-normal">결제수단</th>
              <th className="py-2 font-normal">금액</th>
              <th className="py-2 font-normal">크레딧</th>
              <th className="py-2 font-normal">거래번호</th>
              <th className="py-2 font-normal">상태</th>
              <th className="py-2 font-normal">시각</th>
            </tr>
          </thead>
          <tbody>
            {paymentLog.map((p) => (
              <tr key={p.id} className="border-b border-line">
                <td className="py-2 normal-case">{p.tierName}</td>
                <td className="py-2 normal-case">{p.provider}</td>
                <td className="py-2">₩{p.amountKrw.toLocaleString()}</td>
                <td className="py-2">{p.creditsGranted}</td>
                <td className="py-2 text-xs">{p.providerRef}</td>
                <td className="py-2 normal-case">{p.status}</td>
                <td className="py-2 text-dim">
                  {new Date(p.createdAt).toLocaleString("ko-KR")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}
