import type { Metadata } from "next";
import { cookies } from "next/headers";
import { ManageLogin } from "@/components/Manage";
import { ManageTabs } from "@/components/ManageTabs";
import { AdjustCredits } from "@/components/ManageUsers";
import { T } from "@/components/T";
import { at, manageRead, manageRole, type Adjustment, type ManageUser } from "@/lib/manage-admin";
import { MANAGE_COOKIE } from "@/lib/site-texts";
import { hasSupabase } from "@/lib/supabase/env";

// 2026-12-16: 사람마다 한 줄 (014_manage_admin.sql). 관리 비밀번호면 크레딧 조정도
export const metadata: Metadata = {
  title: "USERS | CUTSCENE BILIBILI",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function ManageUsersPage() {
  const tok = (await cookies()).get(MANAGE_COOKIE)?.value;
  const [users, adjusted, role] = hasSupabase
    ? await Promise.all([manageRead<ManageUser[]>("manage_users", tok), manageRead<Adjustment[]>("manage_adjustments", tok), manageRole(tok)])
    : (["failed", "failed", null] as const);
  const isAdmin = role === "admin";
  const real = Array.isArray(users) ? users.filter((u) => !u.test) : [];

  return (
    <main className="page manage">
      <header className="page-head">
        <p className="page-head__kicker">
          <T zh="管理" ko="관리" />
        </p>
        <h1 className="page-head__title">USERS</h1>
        <p className="page-head__meta">
          <T
            zh="每个注册的人一行，最新的在上面。用户只写编号（和 CSV 一样，按注册先后），测试和内部账号标了「测试」。"
            ko="가입한 사람마다 한 줄, 최근 가입이 위입니다. 사람은 번호(CSV 와 같이 가입 순서)로만 적고, 테스트·내부 계정에는 「테스트」 표시가 있습니다."
          />
        </p>
      </header>
      {users === "signed_out" || (users !== "failed" && !role) ? (
        <ManageLogin />
      ) : users === "failed" ? (
        <p className="note">
          <T zh="读不到用户。数据库里可能还没有加这个功能（014_manage_admin.sql）。" ko="사용자를 읽지 못했습니다. DB 에 이 기능(014_manage_admin.sql)이 아직 없을 수 있습니다." />
        </p>
      ) : (
        <>
          <ManageTabs on="users" role={role!} />
          <div className="mdata">
            <div className="mdata__bar">
              <p>
                <T
                  zh={`共 ${users.length} 个账号，其中真实用户 ${real.length} 个（${real.filter((u) => !u.deleted_at).length} 个还在用）。时间是北京时间。`}
                  ko={`계정 ${users.length}개, 그중 실제 사용자 ${real.length}명 (${real.filter((u) => !u.deleted_at).length}명 사용 중). 시간은 베이징 시간입니다.`}
                />
              </p>
            </div>
            <div className="mlist-wrap">
              <table className="mlist">
                <thead>
                  <tr>
                    <th><T zh="编号" ko="번호" /></th>
                    {isAdmin && <th><T zh="邮箱" ko="이메일" /></th>}
                    <th><T zh="注册" ko="가입" /></th>
                    <th className="num"><T zh="积分" ko="크레딧" /></th>
                    <th><T zh="会员" ko="멤버십" /></th>
                    <th className="num"><T zh="策划案" ko="기획안" /></th>
                    <th className="num"><T zh="成片" ko="영상" /></th>
                    <th className="num"><T zh="付款" ko="결제" /></th>
                    <th><T zh="最后活动" ko="마지막 활동" /></th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id} className={u.deleted_at ? "is-gone" : undefined}>
                      <td>
                        <b>{u.who}</b>
                        {u.test && <span className="tag"><T zh="测试" ko="테스트" /></span>}
                        {u.deleted_at && <span className="tag"><T zh="已注销" ko="탈퇴" /></span>}
                      </td>
                      {isAdmin && <td className="dim">{u.email ?? "—"}</td>}
                      <td>{at(u.joined_at)}</td>
                      <td className="num">{u.deleted_at ? "—" : u.credits}</td>
                      <td>{u.member ? <T zh={`${u.member.zh} · 到 ${at(u.member.until).slice(0, 5)}`} ko={`${u.member.ko} · ${at(u.member.until).slice(0, 5)}까지`} /> : "—"}</td>
                      <td className="num">{u.plans}</td>
                      <td className="num">{u.films}</td>
                      <td className="num">{u.paid}</td>
                      <td>{at(u.last_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="note">
              <T
                zh="「成片」只算做成的，「付款」是模拟支付成功的次数。邮箱只给管理员看前两个字，只读模式下不显示。"
                ko="「영상」 은 완성된 것만, 「결제」 는 가상 결제가 성공한 횟수입니다. 이메일은 관리자에게만 앞 두 글자를 보이고, 읽기 전용에서는 보이지 않습니다."
              />
            </p>
            {isAdmin && <AdjustCredits users={users} />}
            {Array.isArray(adjusted) && adjusted.length > 0 && (
              <section className="mdata__sec">
                <h2 className="title">
                  <T zh="最近的积分调整" ko="최근 크레딧 조정" />
                </h2>
                <ul className="msaid">
                  {adjusted.map((x, i) => (
                    <li key={i}>
                      <span>
                        <b>{x.who}</b> {x.delta > 0 ? `+${x.delta}` : `−${Math.abs(x.delta)}`}
                        <small>
                          <T zh={` → 余 ${x.balance_after} · ${at(x.at)}`} ko={` → 남은 ${x.balance_after} · ${at(x.at)}`} />
                        </small>
                      </span>
                      <span>{x.note}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </>
      )}
    </main>
  );
}
