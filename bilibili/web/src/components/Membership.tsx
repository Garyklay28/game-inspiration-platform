"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { cancelCheckout, notePricingView, payVirtual } from "@/app/pricing/actions";
import { creditsChanged } from "@/lib/jobs";
import { T } from "./T";

/** 가격 페이지를 본 날을 남긴다 (전환율: 가격 페이지 → 주문 → 결제) */
export function SeenPricing() {
  useEffect(() => {
    notePricingView().catch(() => {});
  }, []);
  return null;
}

const ERR: Record<string, { zh: string; ko: string }> = {
  order_expired: { zh: "订单已过期，请回到会员页重新下单。", ko: "주문이 만료됐습니다. 멤버십 페이지에서 다시 주문해 주세요." },
  already_member: { zh: "你还在会员期内，不能重复开通。", ko: "아직 멤버십 기간이라 다시 가입할 수 없습니다." },
  not_pending: { zh: "这个订单已经处理过了。", ko: "이미 처리된 주문입니다." },
  not_member: { zh: "会员已经到期，这个升级订单不能再付款了。", ko: "멤버십이 끝나 이 업그레이드 주문은 결제할 수 없습니다." },
  plan_changed: { zh: "你的会员档位已经变了，请回到会员页重新下单。", ko: "멤버십 등급이 이미 바뀌었습니다. 멤버십 페이지에서 다시 주문해 주세요." },
  not_signed_in: { zh: "请先登录。", ko: "먼저 로그인해 주세요." },
  failed: { zh: "没能完成，请稍后再试。", ko: "완료하지 못했습니다. 잠시 뒤 다시 시도해 주세요." },
};

const METHODS = [
  { id: "alipay", mark: "支", zh: "支付宝", ko: "알리페이" },
  { id: "wechat", mark: "微", zh: "微信支付", ko: "위챗페이" },
] as const;

/** 가상 수납대: 결제 수단을 고르고 「确认支付」. 카드·계좌 같은 정보는 받지 않는다 */
export function Checkout({ id, amount }: { id: string; amount: string }) {
  const router = useRouter();
  const [method, setMethod] = useState<"alipay" | "wechat">("alipay");
  const [busy, start] = useTransition();
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pay = () => {
    setError(null);
    setPaying(true); // 전환(transition) 밖에서 바로 보여 준다
    start(async () => {
      await new Promise((r) => setTimeout(r, 900)); // 실제 결제창처럼 잠깐 기다린다 (화면 연출일 뿐)
      const r = await payVirtual(id, method);
      if (r.ok) {
        creditsChanged(); // 메뉴 오른쪽 잔액도 다시 읽게
        router.refresh();
      } else {
        setPaying(false);
        setError(r.error);
      }
    });
  };

  const cancel = () =>
    start(async () => {
      setError(null);
      const r = await cancelCheckout(id);
      if (r.ok) router.refresh();
      else setError(r.error);
    });

  return (
    <div className="pay__box">
      <p className="pay__label">
        <T zh="选择支付方式" ko="결제 수단 선택" />
      </p>
      <div className="pay__methods" role="radiogroup">
        {METHODS.map((m) => (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={method === m.id}
            className={"pay__method pay__method--" + m.id + (method === m.id ? " is-on" : "")}
            onClick={() => setMethod(m.id)}
            disabled={busy}
          >
            <i aria-hidden="true">{m.mark}</i>
            <T zh={m.zh} ko={m.ko} />
          </button>
        ))}
      </div>
      <button className="go pay__go" type="button" onClick={pay} disabled={busy}>
        {paying ? <T zh="正在支付…（模拟）" ko="결제 중… (가상)" /> : <T zh={`确认支付 ¥${amount}`} ko={`¥${amount} 결제하기`} />}
      </button>
      <p className="pay__hint">
        <T zh="模拟支付：点击后积分立即到账，不会扣钱。" ko="가상 결제: 누르면 크레딧이 바로 들어오고, 돈은 나가지 않습니다." />
      </p>
      {error && (
        <p className="pay__err" role="alert">
          <T {...(ERR[error] ?? ERR.failed)} />
        </p>
      )}
      <button className="pay__cancel" type="button" onClick={cancel} disabled={busy}>
        <T zh="取消订单" ko="주문 취소" />
      </button>
    </div>
  );
}
