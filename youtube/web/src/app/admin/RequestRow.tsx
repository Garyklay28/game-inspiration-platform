"use client";

import { useState } from "react";
import type { ServiceRequest } from "@/lib/mock-data";

// 신청 한 건의 상태·완성 링크를 바꾸는 행. 최종본 공개 여부는 사람이 정한다
// (AGENTS.md) — 이 폼으로 운영자가 직접 입력한다.
// 12/15: 외부 링크를 손으로 붙여넣는 것 외에, 완성 mp4 파일을 바로 올려
// Supabase Storage(yt-recordings/finals)에 저장하는 방법도 추가했다. 큰 파일은
// Vercel 함수를 거치지 않고 브라우저가 직접 올린다(/api/admin/upload-url).
export default function RequestRow({ request }: { request: ServiceRequest }) {
  const [status, setStatus] = useState(request.status);
  const [videoUrl, setVideoUrl] = useState(request.videoUrl ?? "");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");

  async function save(overrideStatus?: ServiceRequest["status"], overrideVideoUrl?: string) {
    setSaving(true);
    setSaved(false);
    try {
      await fetch("/api/admin/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: request.id,
          status: overrideStatus ?? status,
          videoUrl: overrideVideoUrl ?? videoUrl,
        }),
      });
      setSaved(true);
    } finally {
      setSaving(false);
    }
  }

  async function handleFileUpload(file: File) {
    setUploadError("");
    setUploading(true);
    try {
      const urlRes = await fetch("/api/admin/upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: file.name }),
      });
      if (!urlRes.ok) throw new Error("upload-url 실패");
      const { path, signedUrl } = await urlRes.json();

      const putRes = await fetch(signedUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type || "application/octet-stream" },
        body: file,
      });
      if (!putRes.ok) throw new Error("파일 업로드 실패");

      setVideoUrl(path);
      setStatus("완료");
      await save("완료", path);
    } catch {
      setUploadError("영상 업로드에 실패했습니다.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <tr>
      <td>{request.email}</td>
      <td>{request.game}</td>
      <td>{request.note || "-"}</td>
      <td>{request.creditsReserved}</td>
      <td>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as ServiceRequest["status"])}
          className="rounded-md border border-line bg-panel px-2 py-1 text-xs"
        >
          <option value="접수됨">접수됨</option>
          <option value="작업중">작업중</option>
          <option value="완료">완료</option>
        </select>
        {request.autoStatus && (
          <p
            className={`mt-1 text-[.65rem] normal-case ${request.autoStatus === "failed" ? "text-red-400" : "text-dim"}`}
            title={request.autoError ?? undefined}
          >
            자동 제작: {request.autoStatus === "running"
              ? "진행 중"
              : request.autoStatus === "done"
                ? "완료"
                : request.autoStatus === "planned"
                  ? `기획안 확정 대기${request.autoError ? ` — ${request.autoError}` : ""}`
                  : request.autoStatus === "confirmed"
                    ? "확정됨 · 제작 대기"
                    : `실패 — ${request.autoError ?? ""}`}
          </p>
        )}
      </td>
      <td>
        {request.recordingPath ? (
          <a
            href={`/api/admin/sign-url?path=${encodeURIComponent(request.recordingPath.includes(".parts#") ? request.recordingPath.split("#")[0] + "/preview.mp4" : request.recordingPath)}`}
            target="_blank"
            rel="noreferrer"
            className="text-accent hover:underline text-xs"
          >
            원본 보기
          </a>
        ) : request.imagePaths && request.imagePaths.length > 0 ? (
          <div className="flex flex-col gap-0.5">
            <span className="text-[.65rem] text-dim">녹화 없음 · 이미지 {request.imagePaths.length}장</span>
            {request.imagePaths.map((p, i) => (
              <a
                key={p}
                href={`/api/admin/sign-url?path=${encodeURIComponent(p)}`}
                target="_blank"
                rel="noreferrer"
                className="text-accent hover:underline text-xs"
              >
                이미지 {i + 1} 보기
              </a>
            ))}
          </div>
        ) : request.wantsRecording === "no" ? (
          <span className="text-[.65rem] text-dim">녹화 없음(이미지 미첨부)</span>
        ) : (
          <span className="text-dim text-xs">-</span>
        )}
      </td>
      <td>
        <input
          value={videoUrl}
          onChange={(e) => setVideoUrl(e.target.value)}
          placeholder="완성 영상 링크"
          className="w-full rounded-md border border-line bg-panel px-2 py-1 text-xs"
        />
        <input
          type="file"
          accept="video/*"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFileUpload(f);
          }}
          className="w-full text-xs file:mr-2 file:rounded file:border-0 file:bg-accent file:text-white file:px-2 file:py-0.5 file:text-[.65rem]"
        />
        {uploading && <p className="text-[.65rem] text-dim">업로드 중…</p>}
        {uploadError && <p className="text-[.65rem] text-red-400">{uploadError}</p>}
      </td>
      <td>{new Date(request.createdAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}</td>
      <td>
        <button
          onClick={() => save()}
          disabled={saving}
          className="rounded-md border border-accent text-accent px-3 py-1 text-xs hover:bg-accent hover:text-white"
        >
          {saving ? "저장중" : saved ? "저장됨" : "저장"}
        </button>
      </td>
    </tr>
  );
}
