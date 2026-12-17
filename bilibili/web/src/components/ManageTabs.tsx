import Link from "next/link";
import type { Role } from "@/lib/manage-admin";
import { T } from "./T";

const TABS = [
  { id: "texts", href: "/manage", zh: "文字", ko: "글" },
  { id: "data", href: "/manage/data", zh: "数据", ko: "데이터" },
  { id: "users", href: "/manage/users", zh: "用户", ko: "사용자" },
  { id: "tasks", href: "/manage/tasks", zh: "任务", ko: "작업" },
  { id: "support", href: "/manage/support", zh: "咨询", ko: "문의" },
] as const;

/** 관리 페이지 위의 칸: 글 / 데이터 / 사용자 / 작업 / 문의. 읽기 전용으로 들어왔으면 그렇다고 알린다 */
export function ManageTabs({ on, role }: { on: (typeof TABS)[number]["id"]; role: Role }) {
  return (
    <>
      <nav className="mmode" aria-label="Manage">
        {TABS.map((t) => (
          <Link key={t.id} href={t.href} className={on === t.id ? "on" : ""} aria-current={on === t.id ? "page" : undefined}>
            <T zh={t.zh} ko={t.ko} />
          </Link>
        ))}
      </nav>
      {role === "viewer" && (
        <p className="mro" role="status">
          <T zh="只读模式：所有内容都能看，但不能修改。" ko="읽기 전용: 모든 내용을 볼 수 있지만 고칠 수는 없습니다." />
        </p>
      )}
    </>
  );
}
