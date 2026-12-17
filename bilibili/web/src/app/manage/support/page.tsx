import type { Metadata } from "next";
import { cookies } from "next/headers";
import { ManageLogin } from "@/components/Manage";
import { ManageTabs } from "@/components/ManageTabs";
import { ManageTickets } from "@/components/ManageTickets";
import { T } from "@/components/T";
import { manageRead, manageRole } from "@/lib/manage-admin";
import { MANAGE_COOKIE } from "@/lib/site-texts";
import { hasSupabase } from "@/lib/supabase/env";
import type { ManageTicket } from "@/lib/support";

// 2026-12-17: 문의 게시판 (017_support.sql). 사용자가 /support 에서 남긴 문의에 답변하고, 내부 메모를 적는다
export const metadata: Metadata = {
  title: "SUPPORT | CUTSCENE BILIBILI",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function ManageSupportPage() {
  const tok = (await cookies()).get(MANAGE_COOKIE)?.value;
  const [tickets, role] = hasSupabase
    ? await Promise.all([manageRead<ManageTicket[]>("manage_tickets", tok), manageRole(tok)])
    : (["failed", null] as const);
  const isAdmin = role === "admin";
  const list = Array.isArray(tickets) ? tickets : [];
  const waiting = list.filter((t) => t.status !== "answered").length;

  return (
    <main className="page manage">
      <header className="page-head">
        <p className="page-head__kicker">
          <T zh="管理" ko="관리" />
        </p>
        <h1 className="page-head__title">SUPPORT</h1>
        <p className="page-head__meta">
          <T
            zh="用户在 /support 留下的咨询。回复会显示给用户本人，内部备注只在这里显示。还没回复的排在上面。"
            ko="사용자가 /support 에 남긴 문의입니다. 답변은 그 사용자에게 보이고, 내부 메모는 여기서만 보입니다. 아직 답변하지 않은 문의가 위에 있습니다."
          />
        </p>
      </header>
      {tickets === "signed_out" || (tickets !== "failed" && !role) ? (
        <ManageLogin />
      ) : tickets === "failed" ? (
        <p className="note">
          <T zh="读不到咨询。数据库里可能还没有加这个功能（017_support.sql）。" ko="문의를 읽지 못했습니다. DB에 이 기능(017_support.sql)이 아직 없을 수 있습니다." />
        </p>
      ) : (
        <>
          <ManageTabs on="support" role={role!} />
          <div className="mdata">
            <div className="mdata__bar">
              <p>
                <T
                  zh={`共 ${list.length} 条咨询，其中 ${waiting} 条还没回复。时间是北京时间。`}
                  ko={`문의 ${list.length}건, 그중 ${waiting}건은 아직 답변하지 않았습니다. 시간은 베이징 시간입니다.`}
                />
              </p>
            </div>
            {list.length === 0 ? (
              <p className="note">
                <T zh="还没有咨询。" ko="아직 문의가 없습니다." />
              </p>
            ) : (
              <ManageTickets tickets={list} admin={isAdmin} />
            )}
            <p className="note">
              <T
                zh="用户只写编号（和「用户」栏一样），测试和内部账号标了「测试」。邮箱只给管理员看前两个字，只读模式下不显示。用户不会收到邮件，回复只显示在他自己的 /support 页面。"
                ko="사람은 번호(「사용자」 칸과 같음)로만 적고, 테스트·내부 계정에는 「테스트」 표시가 있습니다. 이메일은 관리자에게만 앞 두 글자가 보이고, 읽기 전용에서는 보이지 않습니다. 사용자에게 메일은 가지 않으며, 답변은 그 사람의 /support 페이지에만 보입니다."
              />
            </p>
          </div>
        </>
      )}
    </main>
  );
}
