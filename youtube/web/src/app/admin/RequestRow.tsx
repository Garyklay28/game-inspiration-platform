"use client";

import { useState } from "react";
import type { ServiceRequest } from "@/lib/mock-data";

// 신청 한 건의 상태·완성 링크를 바꾸는 행. 최종본 공개 여부는 사람이 정한다
// (AGENTS.md) — 이 폼으로 운영자가 직접 입력한다.
export default function RequestRow({ request }: { request: ServiceRequest }) {
  const [status, setStatus] = useState(request.status);
  const [videoUrl, setVideoUrl] = useState(request.videoUrl ?? "");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  async function save() {
    setSaving(true);
    setSaved(false);
    try {
      await fetch("/api/admin/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: request.id, status, videoUrl }),
      });
      setSaved(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <tr className="border-b border-line align-top">
      <td className="py-2 normal-case">{request.email}</td>
      <td className="py-2 normal-case">{request.game}</td>
      <td className="py-2 normal-case text-dim max-w-[14rem]">{request.note || "-"}</td>
      <td className="py-2">{request.creditsReserved}</td>
      <td className="py-2">
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as ServiceRequest["status"])}
          className="border border-line bg-panel px-2 py-1 text-xs normal-case"
        >
          <option value="접수됨">접수됨</option>
          <option value="작업중">작업중</option>
          <option value="완료">완료</option>
        </select>
      </td>
      <td className="py-2">
        <input
          value={videoUrl}
          onChange={(e) => setVideoUrl(e.target.value)}
          placeholder="완성 영상 링크"
          className="w-full border border-line bg-panel px-2 py-1 text-xs normal-case"
        />
      </td>
      <td className="py-2 text-dim">{new Date(request.createdAt).toLocaleString("ko-KR")}</td>
      <td className="py-2">
        <button
          onClick={save}
          disabled={saving}
          className="border border-line px-2 py-1 text-xs hover:text-accent normal-case"
        >
          {saving ? "저장중" : saved ? "저장됨" : "저장"}
        </button>
      </td>
    </tr>
  );
}
