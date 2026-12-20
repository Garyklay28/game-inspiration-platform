"use client";

import { useEffect, useState } from "react";
import { T } from "@/components/T";

// 12/21: 올리기 준비. 글을 고치고 복사하고, 영상을 내려받거나 휴대폰의 공유 창으로 유튜브·인스타그램 앱에 넘긴다.
// 여기서는 아무것도 게시하지 않는다.

const YT_TITLE_MAX = 100;
const YT_DESC_MAX = 5000;
const IG_CAPTION_MAX = 2200;
const IG_TAG_MAX = 30;

const tagLine = (tags: string[]) => tags.map((t) => "#" + t.replace(/[#\s]/g, "")).filter((t) => t.length > 1).join(" ");
const parseTags = (line: string) => line.split(/[\s,]+/).map((t) => t.replace(/#/g, "").trim()).filter(Boolean);

export function PublishKit({
  videoUrl,
  fileName,
  title: title0,
  titles,
  description: description0,
  hashtags,
  caption: caption0,
  checks,
  hasVoice,
  hasMusic,
  musicCredit,
}: {
  videoUrl: string;
  fileName: string;
  title: string;
  titles: string[];
  description: string;
  hashtags: string[];
  caption: string;
  checks: string[];
  hasVoice: boolean;
  hasMusic: boolean;
  musicCredit: string;
}) {
  const [title, setTitle] = useState(title0);
  const [description, setDescription] = useState(description0);
  const [tags, setTags] = useState(tagLine(hashtags));
  const [caption, setCaption] = useState(caption0);
  const [copied, setCopied] = useState("");
  const [canShare, setCanShare] = useState(false);
  const [state, setState] = useState<"idle" | "loading" | "error" | "unsupported">("idle");

  // 영상 파일을 다른 앱으로 넘길 수 있는 기기인지(주로 휴대폰) 확인한다.
  useEffect(() => {
    try {
      const probe = new File([new Blob(["x"], { type: "video/mp4" })], "probe.mp4", { type: "video/mp4" });
      setCanShare(typeof navigator.share === "function" && typeof navigator.canShare === "function" && navigator.canShare({ files: [probe] }));
    } catch {
      setCanShare(false);
    }
  }, []);

  const tagList = parseTags(tags);
  const ytBody = [description.trim(), tagLine(tagList)].filter(Boolean).join("\n\n");
  const igBody = [caption.trim(), tagLine(tagList.slice(0, IG_TAG_MAX))].filter(Boolean).join("\n\n");

  async function copy(what: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied((c) => (c === what ? "" : c)), 1800);
    } catch {
      setCopied("fail");
    }
  }

  // 휴대폰: 영상 파일을 받아 공유 창을 띄운다. 거기서 YouTube 나 Instagram 을 고르면 그 앱의 올리기 화면이 열린다.
  async function share(text: string) {
    setState("loading");
    try {
      await navigator.clipboard.writeText(text).catch(() => {});
      const res = await fetch(videoUrl);
      if (!res.ok) throw new Error(String(res.status));
      const file = new File([await res.blob()], fileName, { type: "video/mp4" });
      if (!navigator.canShare?.({ files: [file] })) {
        setState("unsupported");
        return;
      }
      await navigator.share({ files: [file], title, text });
      setState("idle");
    } catch (e) {
      setState(e instanceof DOMException && e.name === "AbortError" ? "idle" : "error");
    }
  }

  const Copy = ({ id, text }: { id: string; text: string }) => (
    <button type="button" className="linkbtn" onClick={() => copy(id, text)}>
      {copied === id ? <T ko="복사함" en="Copied" /> : <T ko="복사" en="Copy" />}
    </button>
  );
  const Count = ({ n, max }: { n: number; max: number }) => <span className={"publish__count" + (n > max ? " over" : "")}>{n} / {max}</span>;

  return (
    <div className="publish" lang="ko">
      <div className="publish__video">
        <video src={videoUrl} controls playsInline preload="metadata" />
        <a href={videoUrl} download={fileName} target="_blank" rel="noreferrer" className="go go--wide">
          <T ko="영상 내려받기 ↓" en="Download video ↓" />
        </a>
        {canShare && (
          <p className="note">
            <T
              ko="휴대폰에서는 '앱으로 보내기'를 누르면 공유 창이 뜹니다. YouTube 나 Instagram 을 고르면 올리기 화면에 영상이 들어간 채로 열립니다."
              en="On a phone, 'Send to app' opens the share sheet. Pick YouTube or Instagram and its upload screen opens with the video attached."
            />
          </p>
        )}
      </div>

      <div className="publish__forms">
        <section className="admin-sec" style={{ marginTop: 0 }}>
          <h2 className="ledger__title">YouTube Shorts</h2>
          <label className="publish__field">
            <span>
              <T ko="제목" en="Title" /> <Count n={title.length} max={YT_TITLE_MAX} /> <Copy id="yt-title" text={title} />
            </span>
            <input type="text" value={title} maxLength={YT_TITLE_MAX} onChange={(e) => setTitle(e.target.value)} />
          </label>
          {titles.length > 1 && (
            <p className="publish__alts">
              <T ko="다른 제목 후보:" en="Other options:" />{" "}
              {titles.map((t) => (
                <button key={t} type="button" className="linkbtn" onClick={() => setTitle(t.slice(0, YT_TITLE_MAX))}>
                  {t}
                </button>
              ))}
            </p>
          )}
          <label className="publish__field">
            <span>
              <T ko="설명" en="Description" /> <Count n={ytBody.length} max={YT_DESC_MAX} /> <Copy id="yt-desc" text={ytBody} />
            </span>
            <textarea rows={4} value={description} onChange={(e) => setDescription(e.target.value)} />
          </label>
          <label className="publish__field">
            <span>
              <T ko="해시태그 (띄어쓰기로 구분)" en="Hashtags (space separated)" /> <Count n={tagList.length} max={IG_TAG_MAX} />
            </span>
            <input type="text" value={tags} onChange={(e) => setTags(e.target.value)} />
          </label>
          <div className="rowcard__acts">
            <a href="https://www.youtube.com/upload" target="_blank" rel="noreferrer" className="go" onClick={() => copy("yt-all", `${title}\n\n${ytBody}`)}>
              <T ko="글 복사하고 YouTube 올리기 화면 열기 →" en="Copy text and open YouTube upload →" />
            </a>
            {canShare && (
              <button type="button" className="go go--line" disabled={state === "loading"} onClick={() => share(`${title}\n\n${ytBody}`)}>
                {state === "loading" ? <T ko="영상을 준비하는 중…" en="Preparing the video…" /> : <T ko="휴대폰: 앱으로 보내기 →" en="Phone: send to app →" />}
              </button>
            )}
          </div>
          <p className="note">
            <T
              ko="컴퓨터에서는 올리기 화면에서 내려받은 영상을 고르고, 제목과 설명을 붙여넣습니다. 60초 이하 세로 영상은 Shorts 로 올라갑니다."
              en="On a computer, pick the downloaded video on the upload screen and paste the title and description. Vertical videos up to 60s go up as Shorts."
            />
          </p>
        </section>

        <section className="admin-sec">
          <h2 className="ledger__title">Instagram Reels</h2>
          <label className="publish__field">
            <span>
              <T ko="캡션" en="Caption" /> <Count n={igBody.length} max={IG_CAPTION_MAX} /> <Copy id="ig-cap" text={igBody} />
            </span>
            <textarea rows={4} value={caption} onChange={(e) => setCaption(e.target.value)} />
          </label>
          <p className="publish__preview">{igBody}</p>
          <div className="rowcard__acts">
            <a href="https://www.instagram.com/" target="_blank" rel="noreferrer" className="go" onClick={() => copy("ig-all", igBody)}>
              <T ko="캡션 복사하고 Instagram 열기 →" en="Copy caption and open Instagram →" />
            </a>
            {canShare && (
              <button type="button" className="go go--line" disabled={state === "loading"} onClick={() => share(igBody)}>
                {state === "loading" ? <T ko="영상을 준비하는 중…" en="Preparing the video…" /> : <T ko="휴대폰: 앱으로 보내기 →" en="Phone: send to app →" />}
              </button>
            )}
          </div>
          <p className="note">
            <T
              ko="인스타그램은 공유 창으로 넘어온 글을 받지 않습니다. 캡션은 복사해 뒀으니 올리기 화면에서 붙여넣으세요. 컴퓨터에서는 만들기(+)에서 내려받은 영상을 고릅니다."
              en="Instagram does not accept text from the share sheet. The caption is copied, so paste it on the upload screen. On a computer, use Create (+) and pick the downloaded video."
            />
          </p>
        </section>

        {state === "error" && (
          <p className="msg msg--err">
            <T ko="영상을 넘기지 못했습니다. 영상을 내려받아 앱에서 직접 골라 주세요." en="Could not hand over the video. Download it and pick it in the app." />
          </p>
        )}
        {state === "unsupported" && (
          <p className="msg msg--err">
            <T ko="이 기기는 영상 파일 넘기기를 지원하지 않습니다. 영상을 내려받아 앱에서 골라 주세요." en="This device cannot hand over video files. Download the video and pick it in the app." />
          </p>
        )}
        {copied === "fail" && (
          <p className="msg msg--err">
            <T ko="복사하지 못했습니다. 글을 직접 선택해 복사해 주세요." en="Could not copy. Select the text and copy it yourself." />
          </p>
        )}

        <section className="admin-sec">
          <h2 className="ledger__title">
            <T ko="올리기 전에 직접 확인할 것" en="Check before you publish" />
          </h2>
          <ul className="publish__checks">
            {checks.map((c) => (
              <li key={c}>{c}</li>
            ))}
            {hasMusic && (
              <li>
                <T ko="직접 올린 음악이 들어 있습니다. 그 음악을 쓸 권리가 있는지 다시 확인하세요." en="Your uploaded music is in the video. Confirm again that you have the right to use it." />
              </li>
            )}
            {musicCredit && (
              <li>
                <T ko="공개 음악이 들어 있습니다. 설명 끝의 음악 출처 줄(Music: …)은 지우지 마세요. 이 표기가 이용 조건입니다." en="The video has open-licensed music. Keep the Music: … credit line at the end of the description. The license requires it." />
              </li>
            )}
            {hasVoice && (
              <li>
                <T ko="합성한 내레이션이 들어 있습니다. 유튜브는 올릴 때 '변경되거나 합성된 콘텐츠' 표시를 묻습니다." en="The video has synthesized narration. YouTube asks about altered or synthetic content when you upload." />
              </li>
            )}
            <li>
              <T ko="게임 화면의 권리는 게임사에 있습니다. 게임사의 영상 정책을 확인하세요." en="Game footage rights belong to the game company. Check its video policy." />
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
}
