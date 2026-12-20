import { getPaymentLog, getRequests, getServiceStopped, getUsageLog, isUsingRealDb } from "@/lib/db";
import StopButton from "./StopButton";
import ByokForm from "./ByokForm";
import LogoutButton from "./LogoutButton";
import RequestRow from "./RequestRow";
import TicketRow from "./TicketRow";
import Link from "next/link";
import { PageHead } from "@/components/PageHead";
import { getTickets } from "@/lib/support";
import { getSurveys, summarize } from "@/lib/survey";
import { getAdminAccounts } from "@/lib/account";

// 매 요청마다 최신 결제·신청·사용 내역을 봐야 하는 페이지라 정적 셸로 구워지면
// 안 된다 — connection()을 쓰는 db.ts 읽기 함수들과 맞춰 블로킹 렌더로 둔다.
export const instant = false;

// Admin 페이지 — 장유림 담당, 12/4 회의에서 가장 어렵다고 짚은 부분.
// docs/admin_page_requirements.md 의 4개 요구사항을 이 페이지가 담는다:
// 1) 사용자별 크레딧 사용 로그  2) 긴급 생성중지 버튼
// 3) 장애 시 BYOK 폴백 입력    4) 대시보드(사용 내역 + 신청 큐/생성물)
// 12/15: 수익화 검증(가상 결제 로그 + CSV 내보내기) + 신청 큐(결제 후 실제로
// 쓰는 경로가 없다는 지적 반영) 추가. 메인 사이트와 같은 팔레트·글꼴로 맞춤.
// 12/16: 사용자 화면과 같은 CUTSCENE 디자인으로 다시 짜고, 문의 게시판(답변·내부 메모)을 추가.
export default async function AdminPage() {
  const [usageLog, paymentLog, requests, stopped, realDb, tickets, surveys, accounts] = await Promise.all([
    getUsageLog(),
    getPaymentLog(),
    getRequests(),
    getServiceStopped(),
    Promise.resolve(isUsingRealDb()),
    getTickets(),
    getSurveys(),
    getAdminAccounts(),
  ]);
  const paidAccounts = accounts.filter((a) => a.payCount > 0).length;
  const payRate = accounts.length ? Math.round((paidAccounts / accounts.length) * 100) : 0;
  const boughtAll = accounts.reduce((n, a) => n + a.creditsBought, 0);
  const usedAll = accounts.reduce((n, a) => n + a.creditsUsed, 0);
  const totalCredits = usageLog.reduce((sum, e) => sum + e.creditsUsed, 0);
  const totalRevenue = paymentLog
    .filter((p) => p.status === "succeeded")
    .reduce((sum, p) => sum + p.amountKrw, 0);
  const openRequests = requests.filter((r) => r.status !== "완료").length;

  const voc = summarize(surveys);
  const openTickets = tickets.filter((t) => t.status !== "답변 완료").length;
  const when = (iso: string) => new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" });

  return (
    <div lang="ko">
      <div className="admin-bar">
        <Link href="/youtube" className="nav__logo">
          CUTSCENE
        </Link>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <span className={"tag" + (realDb ? " tag--hot" : "")}>{realDb ? "LIVE" : "MOCK"}</span>
          <a href="/youtube" className="linkbtn">
            문구 고치기 (사용자 화면)
          </a>
          <LogoutButton />
        </div>
      </div>
      <main className="page" style={{ paddingTop: "clamp(30px, 3.4vw, 50px)" }}>
        <PageHead kicker="/ CUTSCENE / YOUTUBE / ADMIN" word="ADMIN">
          {realDb
            ? "Supabase에 연결됨. 실 데이터입니다."
            : "SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY 미설정. 목(mock) 데이터입니다."}
        </PageHead>

        <section className="tiles">
          <div className="tile">
            <p className="tile__label">대기 중인 신청</p>
            <p className="tile__num">{openRequests}</p>
            <p className="tile__sub">전체 {requests.length}건</p>
          </div>
          <div className="tile">
            <p className="tile__label">답변할 문의</p>
            <p className="tile__num">{openTickets}</p>
            <p className="tile__sub">전체 {tickets.length}건</p>
          </div>
          <div className="tile">
            <p className="tile__label">설문 응답</p>
            <p className="tile__num">{voc.n}</p>
            <p className="tile__sub">추천 점수 {voc.nps === null ? "–" : voc.nps} · 사용 크레딧 {totalCredits.toLocaleString()}</p>
          </div>
          <div className="tile">
            <p className="tile__label">가상 결제액</p>
            <p className="tile__num">₩{totalRevenue.toLocaleString()}</p>
            <p className="tile__sub">실제 결제 아님</p>
          </div>
        </section>

        <section className="admin-sec">
          <div className="admin-two">
            <div className="pod">
              <h2 className="pod__name" style={{ marginTop: 0 }}>
                긴급 생성중지
              </h2>
              <p className="note" style={{ marginBottom: 18 }}>
                서비스 장애가 감지되면 이 버튼으로 전체 생성 요청을 즉시 멈춥니다.
              </p>
              <div>
                <StopButton initialStopped={stopped} />
              </div>
            </div>
            <div className="pod">
              <h2 className="pod__name" style={{ marginTop: 0 }}>
                BYOK 폴백
              </h2>
              <p className="note" style={{ marginBottom: 18 }}>
                서비스 장애 중에도 사용자가 자기 API 키를 넣으면 계속 쓸 수 있게 합니다. (아직 저장은 안 함. 암호화 저장 설계 전
                단계)
              </p>
              <ByokForm />
            </div>
          </div>
        </section>

        <section className="admin-sec" id="tickets">
          <div className="admin-sec__head">
            <h2>
              문의 게시판 {openTickets > 0 && <b>({openTickets}건 답변 대기)</b>}
            </h2>
          </div>
          <p className="note" style={{ marginBottom: 14 }}>
            사용자가 /youtube/support 에서 남긴 문의입니다. 답변은 사용자 화면에 보이고, 내부 메모는 관리자만 봅니다.
          </p>
          {tickets.length === 0 ? (
            <p className="note">아직 문의가 없습니다.</p>
          ) : (
            <div style={{ borderTop: "1px solid var(--line)" }}>
              {tickets.map((t) => (
                <TicketRow key={t.id} ticket={t} />
              ))}
            </div>
          )}
        </section>

        <section className="admin-sec" id="voc">
          <div className="admin-sec__head">
            <h2>
              설문 · VOC <b>({voc.n}명 응답)</b>
            </h2>
            <a href="/api/admin/export/survey" className="go go--line">
              CSV 내려받기 ↓
            </a>
          </div>
          <p className="note" style={{ marginBottom: 14 }}>
            사용자가 /youtube/survey 에서 낸 설문입니다. 5점 문항의 평균과, 추천 점수(NPS = 9~10점 비율 − 0~6점 비율)를 봅니다.
          </p>
          {voc.n === 0 ? (
            <p className="note">아직 응답이 없습니다. 써 본 사람에게 설문 주소를 보내 주세요.</p>
          ) : (
            <>
              <div className="scroll-x">
                <table className="ledger__table">
                  <thead>
                    <tr>
                      <th>문항</th>
                      <th>평균 (5점)</th>
                      <th className="num">평균</th>
                      <th className="num">응답</th>
                      <th className="num">1 · 2 · 3 · 4 · 5점 수</th>
                    </tr>
                  </thead>
                  <tbody>
                    {voc.items.map((q) => (
                      <tr key={q.id}>
                        <td style={{ color: "var(--text)" }}>{q.ko}</td>
                        <td>
                          <span className="voc__bar">
                            <i style={{ width: `${((q.mean ?? 0) / 5) * 100}%` }} />
                          </span>
                        </td>
                        <td className="num">{q.mean === null ? "–" : q.mean.toFixed(2)}</td>
                        <td className="num">{q.n}</td>
                        <td className="num">{q.dist.join(" · ")}</td>
                      </tr>
                    ))}
                    <tr>
                      <td style={{ color: "var(--text)" }}>추천 점수 (NPS, −100~100)</td>
                      <td></td>
                      <td className="num">{voc.nps === null ? "–" : voc.nps}</td>
                      <td className="num">{voc.npsN}</td>
                      <td className="num">0~10점 평균 {voc.npsMean === null ? "–" : voc.npsMean.toFixed(1)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div className="voc__quotes">
                {(
                  [
                    ["좋았던 점", "good"],
                    ["불편했던 점", "bad"],
                    ["있었으면 하는 기능", "wish"],
                  ] as const
                ).map(([label, key]) => (
                  <div key={key}>
                    <h3 className="acct__label">{label}</h3>
                    <ul>
                      {surveys.filter((r) => r[key]).length === 0 && <li>–</li>}
                      {surveys
                        .filter((r) => r[key])
                        .slice(0, 30)
                        .map((r) => (
                          <li key={r.id}>{r[key]}</li>
                        ))}
                    </ul>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>

        <section className="admin-sec" id="accounts">
          <div className="admin-sec__head">
            <h2>가입 계정 {accounts.length > 0 && <b>({accounts.length}개)</b>}</h2>
          </div>
          <p className="note" style={{ marginBottom: 14 }}>
            결제율 {payRate}% (결제한 계정 {paidAccounts}개 / 가입 계정 {accounts.length}개). 결제로 받은 크레딧 {boughtAll.toLocaleString()}개,
            쓴 크레딧 {usedAll.toLocaleString()}개. 결제는 가상 결제이고 0원 기록은 세지 않습니다.
          </p>
          {accounts.length === 0 ? (
            <p className="note">아직 가입한 계정이 없습니다.</p>
          ) : (
            <div className="scroll-x">
              <table className="ledger__table ledger__table--wide">
                <thead>
                  <tr>
                    <th>이메일</th>
                    <th>가입 일시</th>
                    <th>요금제</th>
                    <th className="num">결제 횟수</th>
                    <th className="num">결제액</th>
                    <th className="num">받은 크레딧</th>
                    <th className="num">쓴 크레딧</th>
                    <th className="num">남은 크레딧</th>
                    <th className="num">영상(완료/신청)</th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.map((a) => (
                    <tr key={a.email}>
                      <td>{a.email}</td>
                      <td>{when(a.createdAt)}</td>
                      <td>{a.tierId}</td>
                      <td className="num">{a.payCount}</td>
                      <td className="num">₩{a.paidKrw.toLocaleString()}</td>
                      <td className="num">{a.creditsBought.toLocaleString()}</td>
                      <td className="num">{a.creditsUsed.toLocaleString()}</td>
                      <td className="num">{a.balance.toLocaleString()}</td>
                      <td className="num">{a.done} / {a.requests}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="admin-sec" id="requests">
          <div className="admin-sec__head">
            <h2>
              신청 큐 {openRequests > 0 && <b>({openRequests}건 대기)</b>}
            </h2>
          </div>
          <p className="note" style={{ marginBottom: 14 }}>
            사용자가 /youtube/request 에서 넣은 신청입니다. 녹화본이 있으면 자동 제작이 돌고, 직접 만든 완성 영상을 올리고
            상태를 &quot;완료&quot;로 바꾸면 사용자가 /youtube/my 에서 바로 내려받습니다.
          </p>
          {requests.length === 0 ? (
            <p className="note">아직 신청이 없습니다.</p>
          ) : (
            <div className="scroll-x">
              <table className="ledger__table ledger__table--wide">
                <thead>
                  <tr>
                    <th>이메일</th>
                    <th>게임</th>
                    <th>요청사항</th>
                    <th>크레딧</th>
                    <th>상태</th>
                    <th>원본 녹화</th>
                    <th>완성 영상</th>
                    <th>신청일</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {requests.map((r) => (
                    <RequestRow key={r.id} request={r} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="admin-sec">
          <div className="admin-sec__head">
            <h2>사용 내역</h2>
            <a href="/api/admin/export/usage" className="go go--line">
              CSV 내려받기 ↓
            </a>
          </div>
          <div className="scroll-x">
            <table className="ledger__table">
              <thead>
                <tr>
                  <th>사용자</th>
                  <th>작업</th>
                  <th className="num">크레딧</th>
                  <th className="num">시각</th>
                </tr>
              </thead>
              <tbody>
                {usageLog.map((e) => (
                  <tr key={e.id}>
                    <td>{e.userName}</td>
                    <td>{e.action}</td>
                    <td className="num">{e.creditsUsed}</td>
                    <td className="num">{when(e.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="admin-sec" style={{ borderBottom: 0 }}>
          <div className="admin-sec__head">
            <h2>가상 결제 로그</h2>
            <a href="/api/admin/export/payments" className="go go--line">
              CSV 내려받기 ↓
            </a>
          </div>
          <p className="msg msg--ok" style={{ marginBottom: 14 }}>
            실제 PG 연동 전입니다. provider_ref가 VIRTUAL-로 시작하는 결제는 전부 가상 결제입니다.
          </p>
          <div className="scroll-x">
            <table className="ledger__table">
              <thead>
                <tr>
                  <th>요금제</th>
                  <th>결제수단</th>
                  <th>거래번호</th>
                  <th>상태</th>
                  <th className="num">금액</th>
                  <th className="num">크레딧</th>
                  <th className="num">시각</th>
                </tr>
              </thead>
              <tbody>
                {paymentLog.map((p) => (
                  <tr key={p.id}>
                    <td>{p.tierName}</td>
                    <td>{p.provider}</td>
                    <td>{p.providerRef}</td>
                    <td>{p.status}</td>
                    <td className="num">₩{p.amountKrw.toLocaleString()}</td>
                    <td className="num">{p.creditsGranted}</td>
                    <td className="num">{when(p.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}
