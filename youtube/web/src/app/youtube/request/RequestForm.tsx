"use client";

import { useRef, useState } from "react";
import GameField from "./GameField";

// 12/15: 녹화 영상 업로드 추가. Vercel 서버리스 함수는 요청 본문이 4.5MB로 제한돼
// 있어 큰 영상 파일은 우리 서버를 거치지 않고 브라우저가 Supabase Storage에 바로
// PUT한다 — /api/requests/upload-url 에서 짧게 유효한 서명 URL을 받아 올린 뒤,
// 그 객체 경로(recordingPath)만 신청 폼과 함께 제출한다.
//
// 12/15 추가: "녹화 영상을 올릴 건가요?" 질문을 먼저 받는다. "아니요"면 화질이
// 떨어질 수 있다는 경고를 보여주고, 그래도 진행하면 녹화 대신 이미지를 올리게 한다
// (이미지로 영상을 만든다). 완전 자동 생성·편집 기능 자체는 아직 없고, 이건 그
// 전 단계인 "신청 접수" 흐름만 바꾼 것 — 실제 제작은 여전히 사람이 한다.
export default function RequestForm({ credits, paymentRef }: { credits: string; paymentRef: string }) {
  const formRef = useRef<HTMLFormElement>(null);

  const [wantsRecording, setWantsRecording] = useState<"" | "yes" | "no">("");
  const [warningAcknowledged, setWarningAcknowledged] = useState(false);

  const [file, setFile] = useState<File | null>(null);
  const [recordingPath, setRecordingPath] = useState("");

  const [images, setImages] = useState<File[]>([]);
  const [imagePaths, setImagePaths] = useState<string[]>([]);

  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function uploadOne(targetFile: File, folder: "recordings" | "images"): Promise<string> {
    const urlRes = await fetch("/api/requests/upload-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ filename: targetFile.name, folder }),
    });
    if (!urlRes.ok) throw new Error("upload-url 실패");
    const { path, signedUrl } = await urlRes.json();

    const putRes = await fetch(signedUrl, {
      method: "PUT",
      headers: { "Content-Type": targetFile.type || "application/octet-stream" },
      body: targetFile,
    });
    if (!putRes.ok) throw new Error("파일 업로드 실패");

    return path;
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setUploadError("");

    let finalRecordingPath = recordingPath;
    let finalImagePaths = imagePaths;

    try {
      if (wantsRecording === "yes" && file && !finalRecordingPath) {
        setUploading(true);
        finalRecordingPath = await uploadOne(file, "recordings");
        setRecordingPath(finalRecordingPath);
      } else if (wantsRecording === "no" && images.length > 0 && finalImagePaths.length !== images.length) {
        setUploading(true);
        finalImagePaths = await Promise.all(images.map((img) => uploadOne(img, "images")));
        setImagePaths(finalImagePaths);
      }
    } catch {
      setUploadError("파일 업로드에 실패했습니다. 다시 시도해주세요.");
      setUploading(false);
      return;
    }
    setUploading(false);

    setSubmitting(true);
    const form = formRef.current;
    if (!form) return;
    const fd = new FormData(form);
    fd.delete("recordingFile");
    fd.delete("imageFiles");
    if (finalRecordingPath) fd.set("recordingPath", finalRecordingPath);
    if (finalImagePaths.length > 0) fd.set("imagePaths", JSON.stringify(finalImagePaths));

    const res = await fetch("/api/requests", { method: "POST", body: fd });
    if (res.redirected) {
      window.location.href = res.url;
    } else {
      setSubmitting(false);
      setUploadError("신청 제출에 실패했습니다. 다시 시도해주세요.");
    }
  }

  const busy = uploading || submitting;

  // "신청하기" 버튼을 누를 수 있으려면: 녹화를 올린다고 했으면 파일이 있어야 하고,
  // 안 올린다고 했으면 경고를 확인하고 이미지를 1장 이상 올려야 한다.
  const canSubmit =
    wantsRecording === "yes"
      ? !!file
      : wantsRecording === "no"
        ? warningAcknowledged && images.length > 0
        : false;

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="space-y-5">
      <input type="hidden" name="credits" value={credits} />
      <input type="hidden" name="recordingPath" value={recordingPath} />
      <input type="hidden" name="wantsRecording" value={wantsRecording} />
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
        <label className="block text-sm mb-2">녹화 영상을 직접 올리실 건가요?</label>
        <div className="flex gap-4 text-sm normal-case">
          <label className="flex items-center gap-1.5">
            <input
              type="radio"
              name="wantsRecordingRadio"
              checked={wantsRecording === "yes"}
              onChange={() => {
                setWantsRecording("yes");
                setWarningAcknowledged(false);
                setImages([]);
                setImagePaths([]);
              }}
            />
            네, 올릴게요
          </label>
          <label className="flex items-center gap-1.5">
            <input
              type="radio"
              name="wantsRecordingRadio"
              checked={wantsRecording === "no"}
              onChange={() => {
                setWantsRecording("no");
                setFile(null);
                setRecordingPath("");
              }}
            />
            아니요
          </label>
        </div>
      </div>

      {wantsRecording === "yes" && (
        <div>
          <label className="block text-sm mb-1">녹화 영상 (최대 500MB)</label>
          <input
            type="file"
            name="recordingFile"
            accept="video/*"
            required
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setRecordingPath("");
            }}
            className="w-full border border-line bg-panel px-3 py-2 text-sm normal-case file:mr-3 file:border-0 file:bg-accent file:text-background file:px-3 file:py-1 file:text-xs file:font-semibold"
          />
          <p className="mt-1 text-xs text-dim normal-case">
            {uploading ? "업로드 중입니다… 영상 크기에 따라 시간이 걸릴 수 있어요." : "신청 전에 녹화본을 준비해주세요."}
          </p>
        </div>
      )}

      {wantsRecording === "no" && (
        <div className="border border-line bg-panel px-3 py-3 space-y-3">
          <p className="text-xs normal-case text-dim leading-relaxed">
            녹화 영상이 없으면 실제 게임 화면 대신 사진(이미지)만으로 영상을 만들게 되어 결과물의 화질·몰입감이
            떨어질 수 있어요. 그래도 진행하시겠어요?
          </p>
          <label className="flex items-start gap-1.5 text-xs normal-case">
            <input
              type="checkbox"
              checked={warningAcknowledged}
              onChange={(e) => setWarningAcknowledged(e.target.checked)}
              className="mt-0.5"
            />
            네, 이해했고 그래도 진행합니다
          </label>

          {warningAcknowledged && (
            <div>
              <label className="block text-sm mb-1">대신 사용할 이미지를 올려주세요 (1장 이상)</label>
              <input
                type="file"
                name="imageFiles"
                accept="image/*"
                multiple
                required
                onChange={(e) => {
                  setImages(Array.from(e.target.files ?? []));
                  setImagePaths([]);
                }}
                className="w-full border border-line bg-panel px-3 py-2 text-sm normal-case file:mr-3 file:border-0 file:bg-accent file:text-background file:px-3 file:py-1 file:text-xs file:font-semibold"
              />
              <p className="mt-1 text-xs text-dim normal-case">
                {uploading
                  ? "업로드 중입니다…"
                  : images.length > 0
                    ? `${images.length}장 선택됨`
                    : "게임 화면이나 참고 이미지를 올려주세요."}
              </p>
            </div>
          )}
        </div>
      )}

      {uploadError && <p className="text-xs text-red-400 normal-case">{uploadError}</p>}

      <div>
        <label className="block text-sm mb-1">요청 사항 (선택)</label>
        <textarea
          name="note"
          rows={4}
          placeholder="원하는 각도, 참고하고 싶은 영상 등"
          className="w-full border border-line bg-panel px-3 py-2 text-sm normal-case"
        />
      </div>

      <button
        type="submit"
        disabled={busy || !canSubmit}
        className="w-full bg-accent text-background py-3 text-sm font-semibold tracking-wide hover:opacity-90 disabled:opacity-60"
      >
        {uploading ? "업로드 중…" : submitting ? "신청 중…" : "신청하기"}
      </button>
    </form>
  );
}
