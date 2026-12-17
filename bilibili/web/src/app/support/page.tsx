import type { Metadata } from "next";
import Link from "next/link";
import { Decode } from "@/components/Decode";
import { Faq } from "@/components/Faq";
import { SupportForm } from "@/components/SupportForm";
import { T } from "@/components/T";
import { Txt } from "@/components/Txt";
import { STATUSES, category, status, type MyTicket } from "@/lib/support";
import { serverSupabase } from "@/lib/supabase/server";

// 2026-12-17 사용자: YouTube 쪽처럼 support 페이지와 문의 게시판을 둔다 (supabase/017_support.sql).
// 위에는 자주 묻는 질문(홈의 4개는 관리 페이지 글을 그대로 쓰고, 고객 문의에 자주 나올 것을 더한다),
// 아래는 문의 게시판: 로그인한 사람이 남기고, 자기 문의와 팀 답변만 본다.
export const metadata: Metadata = {
  title: "帮助与咨询 | CUTSCENE BILIBILI",
  description: "CUTSCENE B站版的常见问题和咨询板。",
};
export const dynamic = "force-dynamic";

const HOME_FAQ = [1, 2, 3, 4].map((n) => ({ q: <Txt k={`bili.home.faq${n}_q`} />, a: <Txt k={`bili.home.faq${n}_a`} /> }));
const MORE_FAQ = [
  {
    q: { zh: "积分什么时候会退回？", ko: "크레딧은 언제 돌려받나요?" },
    a: {
      zh: "策划案、分镜或成片没有做成，积分会自动退回。策划案没通过检查时选「放弃」也会退回；已经通过检查再放弃，就不退。每一笔增减都能在账户页的积分记录里看到。",
      ko: "기획안·콘티·영상을 완성하지 못하면 크레딧이 자동으로 돌아옵니다. 검사를 통과하지 못한 기획안을 「포기」해도 돌려드리지만, 검사를 통과한 뒤 포기하면 돌려드리지 않습니다. 모든 증감은 계정 페이지의 크레딧 기록에서 볼 수 있습니다.",
    },
  },
  {
    q: { zh: "会员可以换档吗？", ko: "멤버십 등급을 바꿀 수 있나요?" },
    a: {
      zh: "会员期内只能往上升级：补上两档的差价，差的积分马上到账，到期日不变。不能降级，到期后可以重新选择。",
      ko: "멤버십 기간에는 위 등급으로만 바꿀 수 있습니다. 두 등급의 가격 차이를 내면 차이만큼의 크레딧이 바로 들어오고, 끝나는 날은 그대로입니다. 낮은 등급으로는 바꿀 수 없고, 기간이 끝난 뒤 다시 고를 수 있습니다.",
    },
  },
  {
    q: { zh: "做好的成片能保存多久？", ko: "완성된 영상은 얼마나 보관되나요?" },
    a: {
      zh: "成片页面会写明保存到哪一天。过了这一天，文件会自动删除，请在那之前下载。策划案和分镜的文字不会删除。",
      ko: "영상 페이지에 보관 마감일이 적혀 있습니다. 그날이 지나면 파일이 자동으로 삭제되니 그 전에 다운로드해 주세요. 기획안과 콘티 글은 삭제되지 않습니다.",
    },
  },
  {
    q: { zh: "怎么注销账号？", ko: "회원 탈퇴는 어떻게 하나요?" },
    a: {
      zh: "在账户页的「账号设置」里注销。邮箱、密码和登录记录会马上删除；生成和付款记录只留下匿名编号，不再能看出是谁的。",
      ko: "계정 페이지의 「계정 설정」에서 탈퇴할 수 있습니다. 이메일·비밀번호·로그인 기록은 바로 삭제되고, 생성·결제 기록은 누구 것인지 알 수 없는 번호로만 남습니다.",
    },
  },
  {
    q: { zh: "团队回复了会通知我吗？", ko: "답변이 달리면 알림이 오나요?" },
    a: {
      zh: "不会发邮件。回复会显示在本页下方的「我的咨询」里，已回复的咨询会自动展开。",
      ko: "메일은 보내지 않습니다. 답변은 이 페이지 아래 「내 문의」에 보이고, 답변이 달린 문의는 펼쳐진 채로 보입니다.",
    },
  },
].map((f) => ({ q: <T zh={f.q.zh} ko={f.q.ko} />, a: <T zh={f.a.zh} ko={f.a.ko} /> }));

function when(iso: string): string {
  return new Date(iso).toLocaleString("sv-SE", { timeZone: "Asia/Shanghai", hour12: false }).slice(0, 16);
}

export default async function SupportPage() {
  const supabase = await serverSupabase();
  const claims = supabase ? (await supabase.auth.getClaims()).data?.claims : null;
  let tickets: MyTicket[] = [];
  let readFailed = false;
  if (supabase && claims) {
    const { data, error } = await supabase.rpc("my_tickets");
    if (error) readFailed = true;
    else tickets = (data ?? []) as MyTicket[];
  }

  return (
    <main className="page">
      <header className="page-head">
        <p className="page-head__kicker">/ BILIBILI · SUPPORT</p>
        <Decode as="h1" className="page-head__title" text="SUPPORT" stagger={0.05} />
        <p className="page-head__meta">
          <T
            zh="先看看常见问题。没有找到答案的话，在下面的咨询板留言，团队会在这一页回复你。"
            ko="먼저 자주 묻는 질문을 확인해 주세요. 답을 찾지 못했다면 아래 문의 게시판에 남겨 주시면 팀이 이 페이지에서 답변합니다."
          />
        </p>
      </header>

      <section className="sup__sec" id="faq">
        <h2 className="title">
          <T zh="常见问题" ko="자주 묻는 질문" />
        </h2>
        <Faq items={[...HOME_FAQ, ...MORE_FAQ]} />
      </section>

      <section className="sup__sec" id="board">
        <div>
          <h2 className="title">
            <T zh="咨询板" ko="문의 게시판" />
          </h2>
          <p className="note">
            <T zh="只有你自己和团队能看到你的咨询。" ko="내 문의는 나와 팀만 볼 수 있습니다." />
          </p>
          <ul className="sup__steps">
            {STATUSES.map((s) => (
              <li key={s.id}>
                <span className={"tag" + (s.id === "answered" ? " tag--pink" : "")}>
                  <T zh={s.zh} ko={s.ko} />
                </span>
                <span>
                  <T zh={s.hint.zh} ko={s.hint.ko} />
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          {!supabase ? (
            <p className="note">
              <T zh="咨询功能还没开通。" ko="문의 기능이 아직 열리지 않았습니다." />
            </p>
          ) : !claims ? (
            <div className="sup__login">
              <p className="note">
                <T zh="登录后就能提交咨询，也能在这里看到团队的回复。" ko="로그인하면 문의를 남기고, 팀의 답변도 여기서 볼 수 있습니다." />
              </p>
              <Link href="/login?next=/support" className="go">
                <T zh="登录后咨询 →" ko="로그인하고 문의하기 →" />
              </Link>
            </div>
          ) : (
            <SupportForm email={String(claims.email ?? "")} />
          )}
        </div>
      </section>

      {claims && (
        <section className="ledger" id="mine">
          <h2 className="ledger__title">
            <T zh={`我的咨询（${tickets.length}）`} ko={`내 문의 (${tickets.length})`} />
          </h2>
          <div className="sup__list">
            {readFailed ? (
              <p className="note">
                <T zh="暂时读不到你的咨询，请稍后刷新。" ko="지금은 문의를 불러오지 못했습니다. 잠시 뒤 새로고침해 주세요." />
              </p>
            ) : tickets.length === 0 ? (
              <p className="note">
                <T zh="还没有提交过咨询。" ko="아직 남긴 문의가 없습니다." />
              </p>
            ) : (
              tickets.map((t) => {
                const st = status(t.status);
                const cat = category(t.category);
                return (
                  <details key={t.id} className="sup__item" open={t.status === "answered"}>
                    <summary>
                      <span className={"tag" + (t.status === "answered" ? " tag--pink" : "")}>
                        <T zh={st.zh} ko={st.ko} />
                      </span>
                      <span className="sup__title">{t.title}</span>
                      <span className="sup__meta">
                        <T zh={cat.zh} ko={cat.ko} /> · {when(t.created_at)}
                      </span>
                    </summary>
                    <div className="sup__body">
                      <p className="sup__text">{t.body}</p>
                      {t.reply ? (
                        <div className="sup__reply">
                          <p className="sup__who">CUTSCENE TEAM{t.replied_at ? ` · ${when(t.replied_at)}` : ""}</p>
                          <p className="sup__text">{t.reply}</p>
                        </div>
                      ) : (
                        <p className="sup__hint">
                          <T zh="还没有回复。" ko="아직 답변이 없습니다." />
                        </p>
                      )}
                    </div>
                  </details>
                );
              })
            )}
          </div>
        </section>
      )}
    </main>
  );
}
