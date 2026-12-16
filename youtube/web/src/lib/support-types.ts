// 문의 게시판의 상태·종류·자료 모양. 브라우저 쪽 컴포넌트도 쓰므로 서버 전용 코드와 분리해 둔다.
export const TICKET_STATUSES = ["접수", "처리 중", "답변 완료"] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];
export const TICKET_CATEGORIES = ["영상 제작", "결제·크레딧", "계정", "오류 신고", "기타"] as const;

export type Ticket = {
  id: string;
  email: string;
  category: string;
  title: string;
  body: string;
  status: TicketStatus;
  adminReply: string | null;
  adminMemo: string | null; // 관리자만 본다
  createdAt: string;
  repliedAt: string | null;
};

