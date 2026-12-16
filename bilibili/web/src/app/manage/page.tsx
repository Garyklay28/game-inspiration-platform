import type { Metadata } from "next";
import { cookies } from "next/headers";
import { ManageLogin, ManageRoom } from "@/components/Manage";
import { ManageTabs } from "@/components/ManageTabs";
import { manageRole } from "@/lib/manage-admin";
import { T } from "@/components/T";
import { MAIN_URL } from "@/lib/site";
import { MANAGE_COOKIE, manageTexts } from "@/lib/site-texts";
import { hasSupabase } from "@/lib/supabase/env";

// 2026-12-15 사용자 결정: 두 사이트의 글을 고치는 관리 페이지. 관리 비밀번호 하나로 들어가고, 어디에도 링크하지 않는다
export const metadata: Metadata = {
  title: "MANAGE | CUTSCENE BILIBILI",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

// 미리 보기에 띄울 메인 사이트. 개발할 때는 로컬에서 띄운 메인 사이트
const PREVIEW_MAIN = process.env.NODE_ENV === "development" ? "http://localhost:8770" : MAIN_URL;

export default async function ManagePage() {
  const tok = (await cookies()).get(MANAGE_COOKIE)?.value;
  const [data, role] = hasSupabase ? await Promise.all([manageTexts(tok), manageRole(tok)]) : [null, null];
  return (
    <main className="page manage">
      <header className="page-head">
        <p className="page-head__kicker">
          <T zh="管理" ko="관리" />
        </p>
        <h1 className="page-head__title">MANAGE</h1>
        <p className="page-head__meta">
          <T
            zh="修改主网站和 B站首页上的文字。改完先预览，点「发布」才会上线；每次发布都有记录，可以恢复。"
            ko="메인 사이트와 빌리빌리 홈의 글을 고칩니다. 고친 뒤 미리 보고 「게시」를 눌러야 사이트에 반영됩니다. 게시할 때마다 기록이 남아 되돌릴 수 있습니다."
          />
        </p>
      </header>
      {!hasSupabase ? (
        <p className="note">
          <T zh="这个网站还没有连上数据库。" ko="이 사이트가 아직 데이터베이스에 연결되지 않았습니다." />
        </p>
      ) : data && role ? (
        <>
          <ManageTabs on="texts" role={role} />
          <ManageRoom initial={data} mainUrl={PREVIEW_MAIN} readOnly={role !== "admin"} />
        </>
      ) : (
        <ManageLogin />
      )}
    </main>
  );
}
