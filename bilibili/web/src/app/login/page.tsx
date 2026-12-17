import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/AuthForm";
import { Decode } from "@/components/Decode";
import { T } from "@/components/T";
import { serverSupabase } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "登录 | CUTSCENE BILIBILI",
  description: "登录或注册 CUTSCENE B站版，用积分生成策划案和分镜。",
};

const BACK_TO = ["/support", "/survey"];

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; bye?: string; next?: string }> }) {
  const { error, bye, next: nextRaw } = await searchParams;
  // 로그인한 뒤 돌아갈 곳 (예: /support). 이 사이트 안의 몇 페이지만 받는다
  const next = BACK_TO.includes(nextRaw ?? "") ? nextRaw : undefined;
  const supabase = await serverSupabase();
  let bonus: number | null = null;
  if (supabase) {
    const { data } = await supabase.auth.getClaims();
    if (data?.claims) redirect(next ?? "/account"); // 이미 로그인했으면 계정으로 (또는 돌아갈 곳으로)
    const { data: s } = await supabase.from("app_settings").select("signup_bonus").eq("id", 1).maybeSingle();
    bonus = s?.signup_bonus ?? null;
  }

  return (
    <main className="page page--narrow">
      <header className="page-head">
        <p className="page-head__kicker">/ BILIBILI · ACCOUNT</p>
        <Decode as="h1" className="page-head__title" text="LOGIN" stagger={0.06} />
      </header>
      <div className="auth-wrap">
        <p className="auth-wrap__lead">
          <T
            zh="登录后，就能用积分为你选的游戏生成策划案和分镜。"
            ko="로그인하면 크레딧으로 고른 게임의 기획안과 콘티를 만들 수 있습니다."
          />
        </p>
        {bye && (
          <p className="auth__msg auth__msg--ok" role="status">
            <T zh="账号已经注销。谢谢你用过 CUTSCENE。" ko="탈퇴가 완료되었습니다. 그동안 CUTSCENE을 이용해 주셔서 감사합니다." />
          </p>
        )}
        <AuthForm linkError={error === "link"} bonus={bonus} next={next} />
      </div>
    </main>
  );
}
