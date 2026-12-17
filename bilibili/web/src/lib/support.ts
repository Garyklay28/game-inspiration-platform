// 문의 게시판의 종류·상태 이름 (supabase/017_support.sql 의 값과 같다). 브라우저·서버 양쪽에서 쓴다
export type Pair = { zh: string; ko: string };

export const CATEGORIES: (Pair & { id: string })[] = [
  { id: "plan", zh: "策划案", ko: "기획안" },
  { id: "film", zh: "成片", ko: "영상" },
  { id: "credits", zh: "积分、会员、付款", ko: "크레딧·멤버십·결제" },
  { id: "account", zh: "账号", ko: "계정" },
  { id: "bug", zh: "报告错误", ko: "오류 신고" },
  { id: "other", zh: "其他", ko: "기타" },
];

export const STATUSES: (Pair & { id: string; hint: Pair })[] = [
  { id: "open", zh: "已收到", ko: "접수", hint: { zh: "咨询已经收到", ko: "문의가 접수된 상태" } },
  { id: "working", zh: "处理中", ko: "처리 중", hint: { zh: "团队正在查看", ko: "팀이 확인하는 중" } },
  { id: "answered", zh: "已回复", ko: "답변 완료", hint: { zh: "在下面的列表里看回复", ko: "아래 목록에서 답변 확인" } },
];

export const category = (id: string): Pair => CATEGORIES.find((c) => c.id === id) ?? { zh: id, ko: id };
export const status = (id: string): Pair => STATUSES.find((s) => s.id === id) ?? { zh: id, ko: id };

/** 사용자 화면의 내 문의 한 건 (my_tickets) */
export type MyTicket = {
  id: number;
  category: string;
  title: string;
  body: string;
  status: string;
  reply: string | null;
  created_at: string;
  replied_at: string | null;
};

/** 관리 페이지의 문의 한 건 (manage_tickets) */
export type ManageTicket = MyTicket & {
  who: string;
  test: boolean;
  deleted: boolean;
  email: string | null; // 관리 표에만, 앞 두 글자만
  reply: string;
  memo: string;
};

/** 베이징 시간 「12-17 14:05」 (manage-admin 의 at 과 같다. 브라우저 컴포넌트가 서버 전용 파일을 부르지 않게 따로 둔다) */
export function at(iso: string | null | undefined): string {
  if (!iso) return "—";
  const t = new Date(new Date(iso).getTime() + 8 * 3600_000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(t.getUTCMonth() + 1)}-${p(t.getUTCDate())} ${p(t.getUTCHours())}:${p(t.getUTCMinutes())}`;
}
