import Link from "next/link";
import { T } from "./T";

/** 관리 페이지 위의 두 칸: 글 고치기 / 데이터 */
export function ManageTabs({ on }: { on: "texts" | "data" }) {
  return (
    <nav className="mmode" aria-label="Manage">
      <Link href="/manage" className={on === "texts" ? "on" : ""} aria-current={on === "texts" ? "page" : undefined}>
        <T zh="文字" ko="글" />
      </Link>
      <Link href="/manage/data" className={on === "data" ? "on" : ""} aria-current={on === "data" ? "page" : undefined}>
        <T zh="数据" ko="데이터" />
      </Link>
    </nav>
  );
}
