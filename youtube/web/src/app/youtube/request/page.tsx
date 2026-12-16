// 결제로 받은 크레딧을 실제로 쓰는 신청 폼. admin_page_requirements.md #4의
// 고객 쪽 입구 — 12/15: 결제 완료 화면에 "쓸 곳"이 없다는 지적 반영.
// 로그인 기능은 아직 없어서, 신청 때 적은 이메일로 본인 신청만 나중에 조회한다
// (/youtube/my). 제출되면 Admin 큐에 올라가고, 실제 쇼츠 제작·승인은 사람이
// yt_pipeline으로 직접 한다 (AGENTS.md "사람이 정할 것").
import Link from "next/link";
import RequestForm from "./RequestForm";
import { PageHead } from "@/components/PageHead";
import { REQUEST_COST, getCurrentAccount } from "@/lib/account";

// searchParams를 읽는 라우트라 prerender가 안 됨 (checkout/success와 동일 이유).
export const instant = false;

export default async function RequestPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const sp = await searchParams;
  const ref = typeof sp.ref === "string" ? sp.ref : "";
  const account = await getCurrentAccount();
  const enough = !!account && account.balance >= REQUEST_COST;

  return (
    <main className="page">
      <PageHead kicker="/ YOUTUBE / MAKE A SHORT" word="MAKE">
        어떤 게임으로 만들까요? 영상 한 건에 크레딧 {REQUEST_COST}개를 씁니다. 녹화 영상을 올리면 컷과 자막을 잡아 세로
        쇼츠를 만들고, 끝나면 MY SHORTS 에서 내려받거나 편집할 수 있습니다.
      </PageHead>

      <div className="page-body" lang="ko">
        <div className="page-body__side">
          {account ? (
            <ul className="acct__prices">
              <li>
                <span>계정</span>
                <span>{account.email}</span>
              </li>
              <li>
                <span>남은 크레딧</span>
                <span>{account.balance.toLocaleString()}개</span>
              </li>
              <li>
                <span>이번 신청</span>
                <span>−{REQUEST_COST}개</span>
              </li>
            </ul>
          ) : (
            <p>이메일만 적으면 바로 시작할 수 있고, 처음에 20 크레딧을 받습니다.</p>
          )}
        </div>
        <div>
          {!account ? (
            <Link href="/youtube/account" className="go">
              이메일로 시작 →
            </Link>
          ) : !enough ? (
            <div style={{ display: "grid", gap: 16, justifyItems: "start" }}>
              <p className="msg msg--err">
                크레딧이 모자랍니다. 남은 크레딧 {account.balance}개, 필요한 크레딧 {REQUEST_COST}개.
              </p>
              <Link href="/youtube#credits" className="go">
                크레딧 충전하기 →
              </Link>
            </div>
          ) : (
            <RequestForm email={account.email} paymentRef={ref} />
          )}
        </div>
      </div>
    </main>
  );
}
