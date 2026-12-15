import { getPricingTiers } from "@/lib/db";
import { CREDIT_PACKS } from "@/lib/account";

// getPricingTiers가 connection()을 쓰면서(요금제가 Supabase 연동 후 바뀔 수 있어
// 정적 캐시에 구워지면 안 됨) 이 페이지도 블로킹 렌더가 필요해졌다.
export const instant = false;

const FAQS = [
  {
    q: "새 영상을 만들어주나요?",
    a: "아니요. 업로드한 영상을 분석해서 자르고 이어 붙이는 편집입니다. 썸네일만 새로 생성합니다.",
  },
  {
    q: "크레딧은 어떻게 차감되나요?",
    a: "편집·대본·썸네일 생성 등 작업 단위로 차감됩니다. 정확한 비율은 요금제 페이지를 참고하세요.",
  },
  {
    q: "환불은 어떻게 하나요?",
    a: "소비자 보호 정책의 청약철회 규정을 따릅니다. 자세한 내용은 하단 정책 링크를 확인하세요.",
  },
  {
    q: "서비스 장애 시에는 어떻게 되나요?",
    a: "Admin 설정에서 자기 API 키를 등록하면(BYOK) 장애 중에도 계속 이용할 수 있습니다.",
  },
];

// YouTube 상세(후속) 페이지 — 장유림 담당 (12/4 회의 결정).
// 실제 서비스가 하는 일: 업로드된 소스를 분석해 자르고 이어 붙이는 "영상 편집"이다.
// (12/4 피드백: "영상 생성"이 아니라 "영상 편집"이 맞는 표현 — 썸네일만 이미지 "생성".)
// 12/15: 메인 사이트(CUTSCENE) 팔레트·글꼴로 맞춤. 결제 후 실제로 크레딧을 쓸 수 있게
// "내 신청 보기" 입구를 추가.
export default async function YouTubePage() {
  const tiers = await getPricingTiers();

  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <div className="flex items-center justify-between mb-10">
        <p className="text-[.68rem] tracking-[.1em] text-dim">/ YOUTUBE 게임 쇼츠</p>
        <div className="flex items-center gap-4">
          <a href="/youtube/my" className="text-[.68rem] tracking-[.1em] hover:text-accent">
            내 신청 보기 →
          </a>
          <a href="/admin" className="text-[.68rem] tracking-[.1em] text-dim hover:text-accent">
            Admin
          </a>
        </div>
      </div>

      <h1 className="text-3xl font-bold mb-4 tracking-tight normal-case">
        게임 쇼츠, 트렌드 분석부터 편집까지
      </h1>
      <p className="text-dim mb-10 normal-case leading-relaxed">
        녹화한 게임 플레이 영상을 올리면, 에이전트가 트렌드를 분석해 기획안을 쓰고
        장면을 잘라 자막·BGM까지 붙여줍니다. 새 영상을 만들어내는 게 아니라,
        올린 소스를 편집하는 방식입니다.
      </p>

      <h2 className="text-sm tracking-[.1em] text-accent mb-4">/ 요금제</h2>
      <div className="grid gap-4 sm:grid-cols-3 mb-12">
        {tiers.map((tier) => (
          <div
            key={tier.id}
            className="border border-line bg-panel p-5 flex flex-col gap-3"
          >
            <h3 className="font-semibold tracking-wide">{tier.name}</h3>
            <p className="text-2xl font-bold">
              {!tier.priceKrw ? "무료" : `₩${tier.priceKrw.toLocaleString()}/월`}
            </p>
            <p className="text-sm text-dim">크레딧 {tier.credits}개</p>
            <ul className="text-sm text-dim space-y-1 flex-1 normal-case">
              {tier.perks.map((p) => (
                <li key={p}>· {p}</li>
              ))}
            </ul>
            <form action="/api/checkout" method="post">
              <input type="hidden" name="tier" value={tier.id} />
              <button
                type="submit"
                className="w-full bg-accent text-background py-2 text-sm font-semibold tracking-wide hover:opacity-90"
              >
                {!tier.priceKrw ? "무료로 시작" : "업그레이드"}
              </button>
            </form>
          </div>
        ))}
      </div>

      <h2 id="credits" className="text-sm tracking-[.1em] text-accent mb-2 scroll-mt-16">/ 추가 크레딧</h2>
      <p className="text-sm text-dim mb-4 normal-case">
        월 구독과 별개로 필요할 때 한 번 사서 씁니다. 구독 크레딧에 더해집니다.
      </p>
      <div className="grid gap-4 sm:grid-cols-3 mb-12">
        {CREDIT_PACKS.map((pack) => (
          <div key={pack.id} className="border border-line bg-panel p-5 flex flex-col gap-3">
            <h3 className="font-semibold tracking-wide normal-case">{pack.name}</h3>
            <p className="text-2xl font-bold">₩{pack.priceKrw.toLocaleString()}</p>
            <p className="text-sm text-dim normal-case">
              크레딧 1개당 약 ₩{Math.round(pack.priceKrw / pack.credits)} · 신청 약 {Math.floor(pack.credits / 20)}건
            </p>
            <form action="/api/checkout" method="post" className="mt-auto">
              <input type="hidden" name="pack" value={pack.id} />
              <button
                type="submit"
                className="w-full border border-accent text-accent py-2 text-sm font-semibold tracking-wide hover:bg-accent hover:text-background"
              >
                구매
              </button>
            </form>
          </div>
        ))}
      </div>

      <h2 className="text-sm tracking-[.1em] text-accent mb-4">/ 자주 묻는 질문</h2>
      <div className="divide-y divide-line mb-10 normal-case">
        {FAQS.map((f) => (
          <details key={f.q} className="py-3">
            <summary className="cursor-pointer font-medium">{f.q}</summary>
            <p className="mt-2 text-sm text-dim">{f.a}</p>
          </details>
        ))}
      </div>

      <p className="text-xs text-dim normal-case leading-relaxed">
        결제: 구글 결제 링크(국제) / 알리페이·위챗페이(중국) / 카카오페이(국내) 연동 예정 —
        실제 결제 수단 연동(가맹점 키 발급 등)은 아직 안 돼 있습니다. 지금 버튼을 누르면
        결제가 성공했다고 가정하는 가상(mock) 결제가 처리되고 크레딧이 지급됩니다(실제
        카드 결제 아님). 이용약관·개인정보처리방침·소비자보호정책은 메인 페이지 하단
        링크를 참고하세요.
      </p>
    </main>
  );
}
