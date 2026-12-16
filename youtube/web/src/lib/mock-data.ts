// 지금은 전부 메모리 목(mock) 데이터다. 실제 서비스로 가려면 아래를 Supabase 테이블로
// 교체해야 한다 (docs/admin_page_requirements.md, supabase/credit_schema.sql 참고).
// 12/4 교수님 피드백: 유튜브·빌리빌리는 공용 DB가 필요 없고 각자 Supabase를 쓴다.
// 이 credit_schema.sql 은 기존 기획안 13장의 "팀 공용 DB"(db/schema.sql)와는 별개의,
// 유튜브 쪽 결제/크레딧 전용 스키마다.

export type UsageLogEntry = {
  id: string;
  userId: string;
  userName: string;
  action: "영상 편집" | "썸네일 생성" | "대본 생성";
  creditsUsed: number;
  createdAt: string; // ISO
};

export type PricingTier = {
  id: "free" | "plus" | "pro";
  name: string;
  priceKrw: number | null; // null = 무료
  credits: number;
  perks: string[];
};

// 가상(mock) 결제 기록. 12/15 수익화 검증 요청 — 실제 PG 가맹점 키 발급 전까지는
// 이 테이블로 "결제 결과"를 대신 보여준다. supabase/credit_schema.sql 의 payments
// 테이블과 같은 모양(provider/amount_krw/credits_granted/status)을 쓰되, provider_ref 를
// "VIRTUAL-"로 시작하게 해서 실제 PG 거래가 아님을 데이터에도 남긴다.
export type PaymentLogEntry = {
  id: string;
  tierId: PricingTier["id"];
  tierName: string;
  provider: "google_pay_link" | "alipay" | "wechat_pay" | "kakao_pay";
  amountKrw: number;
  creditsGranted: number;
  providerRef: string; // VIRTUAL-xxxxxx
  status: "succeeded" | "failed";
  createdAt: string; // ISO
};

export const PRICING_TIERS: PricingTier[] = [
  {
    id: "free",
    name: "Free",
    priceKrw: 0,
    credits: 20,
    perks: ["체험용 크레딧 20개", "워터마크 포함 프리뷰(720p)", "BYOK 사용 불가"],
  },
  {
    id: "plus",
    name: "Plus",
    priceKrw: 9900,
    credits: 300,
    perks: ["크레딧 300개 (생성 약 15회분, 100크레딧=5회 기준)", "1080p 최종본 다운로드", "BYOK 폴백 사용 가능"],
  },
  {
    id: "pro",
    name: "Pro",
    priceKrw: 29900,
    credits: 1200,
    perks: ["크레딧 1200개", "우선 처리 큐", "BYOK 폴백 + 사용량 알림"],
  },
];

export const MOCK_USAGE_LOG: UsageLogEntry[] = [
  { id: "u1", userId: "demo-1", userName: "장유림", action: "영상 편집", creditsUsed: 20, createdAt: "2026-12-08T03:10:00Z" },
  { id: "u2", userId: "demo-1", userName: "장유림", action: "썸네일 생성", creditsUsed: 5, createdAt: "2026-12-08T03:12:00Z" },
  { id: "u3", userId: "demo-2", userName: "테스트 계정", action: "대본 생성", creditsUsed: 3, createdAt: "2026-12-07T10:00:00Z" },
];

// 가상 결제 로그. 서버 재시작하면 날아가는 인메모리 배열(mockServiceState와 동일한
// 한계) — /api/checkout 이 호출될 때마다 push 된다. 처음엔 데모용 시드 2건만 있다.
export const MOCK_PAYMENT_LOG: PaymentLogEntry[] = [
  {
    id: "p1",
    tierId: "plus",
    tierName: "Plus",
    provider: "google_pay_link",
    amountKrw: 9900,
    creditsGranted: 300,
    providerRef: "VIRTUAL-SEED-0001",
    status: "succeeded",
    createdAt: "2026-12-10T02:00:00Z",
  },
  {
    id: "p2",
    tierId: "pro",
    tierName: "Pro",
    provider: "google_pay_link",
    amountKrw: 29900,
    creditsGranted: 1200,
    providerRef: "VIRTUAL-SEED-0002",
    status: "succeeded",
    createdAt: "2026-12-12T09:30:00Z",
  },
];

// 서버 재시작하면 날아가는 인메모리 상태. 실제로는 Supabase service_status 테이블로.
export const mockServiceState = {
  generationStopped: false,
};

// 결제 후 "신청" — admin_page_requirements.md #4 "대시보드(사용자별 생성물 갤러리,
// 다운로드)"의 고객 쪽 입구. 12/15: 결제가 끝난 뒤 갈 곳이 없다는 지적 반영 —
// 결제로 받은 크레딧을 실제로 쓸 수 있게, "이 게임으로 쇼츠 만들어주세요" 신청을
// 받아 Admin 큐에 쌓는다. 최종 영상 제작·승인은 사람(장유림)이 실제
// yt_pipeline으로 직접 하고, 완료되면 Admin에서 videoUrl을 입력해 상태를 바꾼다
// (AGENTS.md "사람이 정할 것: 최종본 공개 여부").
export type ServiceRequest = {
  id: string;
  email: string;
  game: string;
  note: string;
  creditsReserved: number;
  status: "접수됨" | "작업중" | "완료";
  videoUrl: string | null;
  // 12/15: 고객이 신청할 때 직접 올린 원본 녹화 파일 — Supabase Storage(yt-recordings
  // 버킷, 비공개)의 객체 경로. http로 시작하지 않으면 보여줄 때 서명된 URL을 새로 만든다.
  recordingPath: string | null;
  // 12/15: "녹화 영상을 올릴 건가요?" 질문의 답. null = (예전 신청이라) 질문 안 함.
  wantsRecording: "yes" | "no" | null;
  // wantsRecording이 "no"인데 화질 경고 확인 후 그대로 진행하면, 녹화 대신 올린
  // 이미지들의 Storage 경로. recordingPath와 같은 버킷, images/ 폴더.
  imagePaths: string[] | null;
  // 12/15: 자동 제작 워커(youtube/auto/worker.py) 상태. null = 아직 워커가 안 집음.
  // 12/17: planned = 기획안이 나와 고객 확정을 기다림, confirmed = 확정되어 영상 제작 대기.
  autoStatus: "running" | "planned" | "confirmed" | "done" | "failed" | null;
  autoError: string | null;
  // 12/15: 편집 기준 파일(edit.json)의 Storage 경로. 편집 화면(/youtube/edit)이 읽는다.
  editPath: string | null;
  // 고객이 편집 화면에서 "내보내기"를 누르면 수정본 경로가 여기 들어가고, 워커가
  // 다시 렌더한 뒤 비운다. 값이 있으면 "내보내는 중".
  rerenderEditPath: string | null;
  createdAt: string; // ISO
};

export const MOCK_REQUESTS: ServiceRequest[] = [];
