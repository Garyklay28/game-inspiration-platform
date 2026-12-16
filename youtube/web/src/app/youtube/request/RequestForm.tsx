"use client";

import { useRef, useState } from "react";
import GameField from "./GameField";
import { T } from "@/components/T";

// 12/15: 녹화 영상 업로드 추가. Vercel 서버리스 함수는 요청 본문이 4.5MB로 제한돼
// 있어 큰 영상 파일은 우리 서버를 거치지 않고 브라우저가 Supabase Storage에 바로
// PUT한다 — /api/requests/upload-url 에서 짧게 유효한 서명 URL을 받아 올린 뒤,
// 그 객체 경로(recordingPath)만 신청 폼과 함께 제출한다.
//
// 12/15 추가: "녹화 영상을 올릴 건가요?" 질문을 먼저 받는다. "아니요"면 화질이
// 떨어질 수 있다는 경고를 보여주고, 그래도 진행하면 녹화 대신 이미지를 올리게 한다
// (이미지로 영상을 만든다). 완전 자동 생성·편집 기능 자체는 아직 없고, 이건 그
// 전 단계인 "신청 접수" 흐름만 바꾼 것 — 실제 제작은 여전히 사람이 한다.
const MB = 1024 * 1024;
const MAX_MB = 400; // 40MB 조각 10개까지(저장소 전체가 1GB 라 그 이상은 요금제를 올려야 한다)

export default function RequestForm({ email, paymentRef }: { email: string; paymentRef: string }) {
  const formRef = useRef<HTMLFormElement>(null);

  const [wantsRecording, setWantsRecording] = useState<"" | "yes" | "no">("");
  const [review, setReview] = useState(true);
  const [warningAcknowledged, setWarningAcknowledged] = useState(false);

  const [file, setFile] = useState<File | null>(null);
  const [recordingPath, setRecordingPath] = useState("");

  const [images, setImages] = useState<File[]>([]);
  const [imagePaths, setImagePaths] = useState<string[]>([]);

  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [progress, setProgress] = useState(""); // 조각으로 올릴 때 "2/5"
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

  // 12/17: 저장소가 파일 하나에 50MB 까지만 받아서, 큰 녹화본은 40MB 조각으로 나눠 차례로 올린다.
  // (주소 뒤에 ?chunk=1 을 붙이면 조각 크기를 1MB 로 줄여 작은 파일로도 이 경로를 시험할 수 있다.)
  async function uploadChunked(targetFile: File, chunkBytes: number): Promise<string> {
    const start = await fetch("/api/requests/upload-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ filename: targetFile.name, chunked: true }),
    });
    if (!start.ok) throw new Error("upload-url 실패");
    const { base } = (await start.json()) as { base: string };
    const count = Math.ceil(targetFile.size / chunkBytes);
    for (let i = 0; i < count; i++) {
      setProgress(`${i + 1}/${count}`);
      const urlRes = await fetch("/api/requests/upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ base, part: i }),
      });
      if (!urlRes.ok) throw new Error("upload-url 실패");
      const { signedUrl } = (await urlRes.json()) as { signedUrl: string };
      const put = await fetch(signedUrl, {
        method: "PUT",
        headers: { "Content-Type": "application/octet-stream" },
        body: targetFile.slice(i * chunkBytes, (i + 1) * chunkBytes),
      });
      if (!put.ok) throw new Error("파일 업로드 실패");
    }
    setProgress("");
    return `${base}#${count}`;
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setUploadError("");

    let finalRecordingPath = recordingPath;
    let finalImagePaths = imagePaths;

    try {
      if (wantsRecording === "yes" && file && !finalRecordingPath) {
        setUploading(true);
        const testMb = Number(new URLSearchParams(window.location.search).get("chunk"));
        const chunkBytes = (testMb >= 1 && testMb <= 40 ? testMb : 40) * MB;
        const needsChunks = file.size > 45 * MB || (testMb >= 1 && file.size > chunkBytes);
        finalRecordingPath = needsChunks ? await uploadChunked(file, chunkBytes) : await uploadOne(file, "recordings");
        setRecordingPath(finalRecordingPath);
      } else if (wantsRecording === "no" && images.length > 0 && finalImagePaths.length !== images.length) {
        setUploading(true);
        finalImagePaths = await Promise.all(images.map((img) => uploadOne(img, "images")));
        setImagePaths(finalImagePaths);
      }
    } catch {
      setUploadError("파일 업로드에 실패했습니다. 다시 시도해주세요. / The upload failed. Please try again.");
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
      setUploadError(
        res.status === 402
          ? "크레딧이 모자랍니다. 충전한 뒤 다시 신청해주세요. / Not enough credits. Top up and try again."
          : res.status === 401
            ? "계정을 확인할 수 없습니다. 이메일로 다시 시작해주세요. / We couldn't find your account. Sign in with your email again."
            : "신청 제출에 실패했습니다. 다시 시도해주세요. / The request failed. Please try again.",
      );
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
    <form ref={formRef} onSubmit={handleSubmit} style={{ display: "grid", gap: 26, maxWidth: 620 }}>
      <input type="hidden" name="recordingPath" value={recordingPath} />
      <input type="hidden" name="wantsRecording" value={wantsRecording} />
      {paymentRef && <p className="field__hint"><T ko="결제 거래번호" en="Payment reference" />: {paymentRef}</p>}

      <input type="hidden" name="accountEmail" value={email} />

      <GameField />

      <div className="field">
        <span className="field__label">
          <T ko="녹화 영상을 직접 올리실 건가요?" en="Will you upload your own recording?" />
        </span>
        <div className="pick">
          <label className={"pick__opt" + (wantsRecording === "yes" ? " on" : "")}>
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
            <T ko="네, 올릴게요" en="Yes, I'll upload" />
          </label>
          <label className={"pick__opt" + (wantsRecording === "no" ? " on" : "")}>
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
            <T ko="아니요" en="No" />
          </label>
        </div>
      </div>

      {wantsRecording === "yes" && (
        <div className="field">
          <label className="field__label">
            <T ko={`녹화 영상 (최대 ${MAX_MB}MB)`} en={`Recording (up to ${MAX_MB} MB)`} />
          </label>
          <input
            type="file"
            name="recordingFile"
            accept="video/*"
            required
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              // 저장소(Supabase 무료 요금제)는 전체 1GB 까지라, 한 건의 한도를 둔다. 넘으면 올리기 전에 알려 준다.
              if (f && f.size > MAX_MB * MB) {
                e.target.value = "";
                setFile(null);
                setUploadError(`파일이 ${(f.size / 1024 / 1024).toFixed(0)}MB 입니다. ${MAX_MB}MB 이하로 줄여서 올려 주세요. (File is over ${MAX_MB} MB.)`);
                return;
              }
              setUploadError("");
              setFile(f);
              setRecordingPath("");
            }}
          />
          <p className="field__hint">
            {uploading ? (
              <T ko="업로드 중입니다… 영상 크기에 따라 시간이 걸릴 수 있어요." en="Uploading… large files can take a while." />
            ) : (
              <T ko="직접 녹화한 게임 화면을 올려주세요. 큰 파일은 자동으로 나눠 올라가고, 120MB가 넘으면 길이는 그대로 두고 용량을 줄여 보관합니다." en="Upload gameplay you recorded yourself. Large files are split automatically, and files over 120 MB are stored at reduced size with the same length." />
            )}
          </p>
        </div>
      )}

      {wantsRecording === "no" && (
        <div className="warn">
          <p className="field__hint">
            <T
              ko="녹화 영상이 없으면 실제 게임 화면 대신 사진(이미지)만으로 영상을 만들게 되어 결과물의 화질·몰입감이 떨어질 수 있어요. 그래도 진행하시겠어요?"
              en="Without a recording, the video is built from still images only, so it will look less sharp and less engaging. Continue anyway?"
            />
          </p>
          <label className="check">
            <input
              type="checkbox"
              checked={warningAcknowledged}
              onChange={(e) => setWarningAcknowledged(e.target.checked)}
            />
            <T ko="네, 이해했고 그래도 진행합니다" en="Yes, I understand and want to continue" />
          </label>

          {warningAcknowledged && (
            <div className="field">
              <label className="field__label">
                <T ko="대신 사용할 이미지를 올려주세요 (1장 이상)" en="Upload images to use instead (at least one)" />
              </label>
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
                  />
              <p className="field__hint">
                {uploading ? (
                  <T ko="업로드 중입니다…" en="Uploading…" />
                ) : images.length > 0 ? (
                  <T ko={`${images.length}장 선택됨`} en={`${images.length} selected`} />
                ) : (
                  <T ko="게임 화면이나 참고 이미지를 올려주세요." en="Upload game screenshots or reference images." />
                )}
              </p>
            </div>
          )}
        </div>
      )}

      {uploadError && <p className="msg msg--err">{uploadError}</p>}

      <div className="field">
        <label className="field__label">
          <T ko="요청 사항 (선택)" en="Notes (optional)" />
        </label>
        <textarea
          name="note"
          rows={4}
        />
      </div>

      <div className="field">
        <label className="field__label">
          <T ko="만드는 순서" en="How it runs" />
        </label>
        <div className="pick">
          <label className={"pick__opt" + (review ? " on" : "")}>
            <input type="radio" name="wantsReview" value="yes" checked={review} onChange={() => setReview(true)} />
            <T ko="기획안 먼저 확인" en="Review the plan first" />
          </label>
          <label className={"pick__opt" + (!review ? " on" : "")}>
            <input type="radio" name="wantsReview" value="no" checked={!review} onChange={() => setReview(false)} />
            <T ko="바로 영상까지" en="Straight to video" />
          </label>
        </div>
        <p className="note" style={{ marginTop: 10 }}>
          {review ? (
            <T
              ko="기획안이 먼저 나옵니다. 제목·자막·화면 형식·자막 스타일을 고치거나 고른 뒤 확정하면 영상을 만듭니다."
              en="You get the plan first. Edit the title and captions, pick a format and caption style, then confirm to render."
            />
          ) : (
            <T ko="기획안의 추천대로 편집까지 자동으로 끝냅니다. 기획안은 영상과 함께 볼 수 있습니다." en="We render with the plan's recommendations. You can still read the plan afterwards." />
          )}
        </p>
      </div>

      <button
        type="submit"
        disabled={busy || !canSubmit}
        className="go go--wide"
      >
        {uploading ? <T ko={`업로드 중…${progress ? ` (${progress})` : ""}`} en={`Uploading…${progress ? ` (${progress})` : ""}`} /> : submitting ? <T ko="신청 중…" en="Submitting…" /> : <T ko="신청하기 →" en="Submit →" />}
      </button>
    </form>
  );
}
