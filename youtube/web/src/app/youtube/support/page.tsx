import Link from "next/link";
import { PageHead } from "@/components/PageHead";
import { T } from "@/components/T";
import { getCurrentAccount } from "@/lib/account";
import { TICKET_CATEGORIES, getTickets } from "@/lib/support";
import { FAQS } from "@/lib/faq";

// 12/16 교수님 피드백: 문의 게시판. 문의를 남기면 접수 → 처리 중 → 답변 완료로 바뀌고,
// 팀이 관리자 화면에서 단 답변이 여기에 보인다. 내 문의만 보인다(계정 이메일 기준).
export const instant = false;

const when = (iso: string) => new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" });
const STATUS_EN: Record<string, string> = { 접수: "Received", "처리 중": "In progress", "답변 완료": "Answered" };
const CAT_EN: Record<string, string> = { "영상 제작": "Video", "결제·크레딧": "Billing & credits", 계정: "Account", "오류 신고": "Bug report", 기타: "Other" };

export default async function SupportPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const sp = await searchParams;
  const account = await getCurrentAccount();
  const tickets = account ? await getTickets(account.email) : [];

  return (
    <main className="page">
      <PageHead kicker="/ YOUTUBE / SUPPORT" word="SUPPORT">
        <T
          ko="자주 묻는 질문을 먼저 확인하고, 없으면 아래 문의 게시판에 남겨 주세요. 팀이 확인하고 이 화면에 답변을 답니다."
          en="Check the FAQ first. If your question isn't there, post it on the board below and the team replies right here."
        />
      </PageHead>

      <section id="faq" style={{ marginBottom: "clamp(40px, 5vw, 80px)" }}>
        <h2 className="ledger__title">
          <T ko="자주 묻는 질문" en="Frequently asked questions" />
        </h2>
        <div style={{ marginTop: 14 }}>
          {FAQS.map((f, i) => (
            <details key={f.q.ko} className="faq__item">
              <summary>
                <span className="faq__num">{String(i + 1).padStart(2, "0")}</span>
                <span className="faq__qt">
                  <T ko={f.q.ko} en={f.q.en} />
                </span>
                <span className="faq__plus" aria-hidden="true" />
              </summary>
              <p>
                <T ko={f.a.ko} en={f.a.en} />
              </p>
            </details>
          ))}
        </div>
      </section>

      <h2 className="ledger__title" id="board" style={{ marginBottom: 22 }}>
        <T ko="문의 게시판" en="Support board" />
      </h2>
      <div className="page-body">
        <div className="page-body__side">
          <ul className="acct__prices">
            <li>
              <span>
                <T ko="접수" en="Received" />
              </span>
              <span>
                <T ko="문의가 들어온 상태" en="We got your message" />
              </span>
            </li>
            <li>
              <span>
                <T ko="처리 중" en="In progress" />
              </span>
              <span>
                <T ko="팀이 확인하는 중" en="The team is looking into it" />
              </span>
            </li>
            <li>
              <span>
                <T ko="답변 완료" en="Answered" />
              </span>
              <span>
                <T ko="아래 목록에서 답변 확인" en="Read the reply in the list below" />
              </span>
            </li>
          </ul>
        </div>

        <div>
          {!account ? (
            <Link href="/youtube/account" className="go">
              <T ko="이메일로 시작하고 문의하기 →" en="Start with your email to ask →" />
            </Link>
          ) : (
            <form action="/api/support" method="post" style={{ display: "grid", gap: 22, maxWidth: 620 }}>
              {sp.sent === "1" && (
                <p className="msg msg--ok">
                  <T ko="문의가 접수됐습니다. 답변이 달리면 아래 목록에 보입니다." en="Your message was received. The reply will show up in the list below." />
                </p>
              )}
              {sp.error && (
                <p className="msg msg--err">
                  <T ko="문의를 저장하지 못했습니다. 제목과 내용을 확인하고 다시 보내 주세요." en="We couldn't save your message. Check the title and details, then try again." />
                </p>
              )}
              <div className="field">
                <label className="field__label" htmlFor="sp-cat">
                  <T ko="종류" en="Topic" />
                </label>
                <select id="sp-cat" name="category" defaultValue="영상 제작">
                  {TICKET_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c} / {CAT_EN[c]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label className="field__label" htmlFor="sp-title">
                  <T ko="제목" en="Title" />
                </label>
                <input id="sp-title" type="text" name="title" required maxLength={120} />
              </div>
              <div className="field">
                <label className="field__label" htmlFor="sp-body">
                  <T ko="내용" en="Details" />
                </label>
                <textarea id="sp-body" name="body" rows={6} required maxLength={4000} />
                <p className="field__hint">
                  <T
                    ko={`${account.email} 계정으로 남깁니다. 신청 번호(NO.)를 적어 주시면 더 빨리 확인할 수 있습니다.`}
                    en={`Posting as ${account.email}. Include the request number (NO.) so we can find it faster.`}
                  />
                </p>
              </div>
              <button type="submit" className="go">
                <T ko="문의 보내기 →" en="Send →" />
              </button>
            </form>
          )}
        </div>
      </div>

      {account && (
        <section style={{ marginTop: "clamp(40px, 5vw, 80px)" }}>
          <h2 className="ledger__title">
            <T ko={`내 문의 ${tickets.length}건`} en={`My messages (${tickets.length})`} />
          </h2>
          <div style={{ marginTop: 14, borderTop: "1px solid var(--line)" }}>
            {tickets.length === 0 && (
              <p className="note" style={{ padding: "22px 0" }}>
                <T ko="아직 남긴 문의가 없습니다." en="No messages yet." />
              </p>
            )}
            {tickets.map((t) => (
              <details key={t.id} className="ticket" open={t.status === "답변 완료"}>
                <summary>
                  <span className={"tag" + (t.status === "답변 완료" ? " tag--hot" : "")}>
                    <T ko={t.status} en={STATUS_EN[t.status] ?? t.status} />
                  </span>
                  <span className="ticket__title">{t.title}</span>
                  <span className="ticket__meta">
                    <T ko={t.category} en={CAT_EN[t.category] ?? t.category} /> · {when(t.createdAt)}
                  </span>
                </summary>
                <div className="ticket__body">
                  <p>{t.body}</p>
                  {t.adminReply ? (
                    <div className="ticket__reply">
                      <p className="ticket__who">
                        CUTSCENE TEAM{t.repliedAt ? ` · ${when(t.repliedAt)}` : ""}
                      </p>
                      <p>{t.adminReply}</p>
                    </div>
                  ) : (
                    <p className="field__hint">
                      <T ko="아직 답변이 없습니다." en="No reply yet." />
                    </p>
                  )}
                </div>
              </details>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
