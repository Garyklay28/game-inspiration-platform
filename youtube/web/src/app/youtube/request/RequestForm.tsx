"use client";

import { useRef, useState } from "react";
import GameField from "./GameField";

// 12/15: 녹화 영상 업로드 추가. Vercel 서버리스 함수는 요청 본문이 4.5MB로 제한돼
// 있어 큰 영상 파일은 우리 서버를 거치지 않고 브라우저가 Supabase Storage에 바로
// PUT한다 — /api/requests/upload-url 에서 짧게 유효한 서명 URL을 받아 올린 뒤,
// 그 객체 경로(recordingPath)만 신청 폼과 함께 제출한다.
export default function RequestForm({ credits, paymentRef }: { credits: string; paymentRef: string }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [recordingPath, setRecordingPath] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setUploadError("");

    let path = recordingPath;
    if (file && !path) {
      setUploading(true);
      try {
        const urlRes = await fetch("/api/requests/upload-url", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ filename: file.name }),
        });
        if (!urlRes.ok) throw new Error("upload-url 실패");
        const { path: newPath, signedUrl } = await urlRes.json();

        const putRes = await fetch(signedUrl, {
          method: "PUT",
          headers: { "Content-Type": file.type || "application/octet-stream" },
          body: file,
        });
        if (!putRes.ok) throw new Error("파일 업로드 실패");

        path = newPath;
        setRecordingPath(newPath);
      } catch {
        setUploadError("녹화 영상 업로드에 실패했습니다. 다시 시도하거나 비워두고 신청해주세요.");
        setUploading(false);
        return;
      }
      setUploading(false);
    }

    setSubmitting(true);
    const form = formRef.current;
    if (!form) return;
    const fd = new FormData(form);
    fd.delete("recordingFile");
    if (path) fd.set("recordingPath", path);

    const res = await fetch("/api/requests", { method: "POST", body: fd });
    if (res.redirected) {
      window.location.href = res.url;
    } else {
      setSubmitting(false);
      setUploadError("신청 제출에 실패했습니다. 다시 시도해주세요.");
    }
  }

  const busy = uploading || submitting;

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="space-y-5">
      <input type="hidden" name="credits" value={credits} />
      <input type="hidden" name="recordingPath" value={recordingPath} />
      {paymentRef && <p className="text-xs text-dim">결제 거래번호: {paymentRef}</p>}

      <div>
        <label className="block text-sm mb-1">이메일 (신청 조회용)</label>
        <input
          type="email"
          name="email"
          required
          placeholder="you@example.com"
          className="w-full border border-line bg-panel px-3 py-2 text-sm normal-case"
        />
      </div>

      <GameField />

      <div>
        <label className="block text-sm mb-1">녹화 영상 (선택, 최대 500MB)</label>
        <input
          type="file"
          name="recordingFile"
          accept="video/*"
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
            setRecordingPath("");
          }}
          className="w-full border border-line bg-panel px-3 py-2 text-sm normal-case file:mr-3 file:border-0 file:bg-accent file:text-background file:px-3 file:py-1 file:text-xs file:font-semibold"
        />
        <p className="mt-1 text-xs text-dim normal-case">
          {uploading
            ? "업로드 중입니다… 영상 크기에 따라 시간이 걸릴 수 있어요."
            : "지금 바로 못 올리면 비워두고, 요청 사항에 보관 위치를 적어도 돼요."}
        </p>
        {uploadError && <p className="mt-1 text-xs text-red-400 normal-case">{uploadError}</p>}
      </div>

      <div>
        <label className="block text-sm mb-1">요청 사항 (선택)</label>
        <textarea
          name="note"
          rows={4}
          placeholder="원하는 각도, 참고하고 싶은 영상, 녹화본 보관 위치 등"
          className="w-full border border-line bg-panel px-3 py-2 text-sm normal-case"
        />
      </div>

      <button
        type="submit"
        disabled={busy}
        className="w-full bg-accent text-background py-3 text-sm font-semibold tracking-wide hover:opacity-90 disabled:opacity-60"
      >
        {uploading ? "영상 업로드 중…" : submitting ? "신청 중…" : "신청하기"}
      </button>
    </form>
  );
}
