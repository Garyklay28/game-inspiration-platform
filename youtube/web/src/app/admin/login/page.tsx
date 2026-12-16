"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { PageHead } from "@/components/PageHead";

export default function AdminLoginPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (res.ok) {
        router.push("/admin");
        router.refresh();
        return;
      }
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "로그인에 실패했습니다.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="page">
      <PageHead kicker="/ CUTSCENE / YOUTUBE / ADMIN" word="ADMIN">
        사용 내역·신청 큐·문의·긴급 생성중지는 비밀번호로 보호됩니다.
      </PageHead>
      <form onSubmit={onSubmit} style={{ display: "grid", gap: 18, maxWidth: 560 }}>
        <div className="field">
          <label className="field__label" htmlFor="admin-pw">
            비밀번호
          </label>
          <input id="admin-pw" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
        </div>
        {error && <p className="msg msg--err">{error}</p>}
        <button type="submit" disabled={loading || !password} className="go">
          {loading ? "확인 중..." : "로그인 →"}
        </button>
      </form>
    </main>
  );
}
