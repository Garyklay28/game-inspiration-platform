import Link from "next/link";
import { PageHead } from "@/components/PageHead";
import { T } from "@/components/T";
import { currentEmail } from "@/lib/account";
import { getRequests, getSignedVideoUrl, readEditDoc, readOriginalBrief, trackCredit } from "@/lib/db";
import { PublishKit } from "./PublishKit";

// 12/21: 올리기 준비 화면. 완성된 영상에 붙일 제목·설명·해시태그·캡션을 채워 두고, 영상을 유튜브나 인스타그램의
// 올리기 화면까지 가져간다. 실제 게시는 하지 않는다. 마지막 버튼은 사용자가 각 앱에서 직접 누른다.
// 사이트가 대신 올리려면 사용자별 계정 연결(OAuth)과 두 회사의 앱 심사가 필요해 넣지 않았다.
export const instant = false;

export default async function PublishPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const sp = await searchParams;
  const email = typeof sp.email === "string" ? sp.email : ((await currentEmail()) ?? "");
  const id = typeof sp.id === "string" ? sp.id : "";
  const request = email && id ? (await getRequests(email)).find((r) => r.id === id) : undefined;
  const back = `/youtube/my?email=${encodeURIComponent(email)}`;
  const ready = !!request?.videoUrl && request.status === "완료";
  const [doc, videoUrl] = ready && request
    ? await Promise.all([readEditDoc(request.editPath), getSignedVideoUrl(request.videoUrl, 3 * 3600)])
    : [null, null];

  if (!request || !ready || !videoUrl) {
    return (
      <main className="page">
        <PageHead kicker="/ YOUTUBE / PUBLISH" word="PUBLISH">
          {!request ? <T ko="신청을 찾을 수 없습니다." en="Request not found." /> : <T ko="영상이 완성된 뒤에 열 수 있습니다." en="This opens once the video is finished." />}
        </PageHead>
        <Link href={back} className="go go--line">
          ← MY SHORTS
        </Link>
      </main>
    );
  }

  const brief = doc?.brief ?? (await readOriginalBrief(request.id));
  const title = (doc?.title || brief?.titles[0] || request.game).slice(0, 100);
  const tags = brief?.post.hashtags.length ? brief.post.hashtags : [request.game.replace(/[()\s]/g, ""), "게임", "쇼츠", "Shorts"].filter(Boolean);
  // 12/21: 공개 음악을 넣은 영상은 출처 한 줄을 설명과 캡션 끝에 붙인다(직접 올린 파일을 썼으면 그 곡이 들어갔으므로 붙이지 않는다).
  const track = doc?.choice.music_path ? undefined : doc?.choice.track;
  const credit = track ? "\n\n" + trackCredit(track) : "";
  const description = (brief?.post.description || brief?.concept || "") + credit;
  const caption = (brief?.post.caption || brief?.hooks[0] || brief?.concept || title) + credit;

  return (
    <main className="page">
      <PageHead kicker={`/ YOUTUBE / PUBLISH / NO. ${String(request.id).padStart(3, "0")}`} word="PUBLISH">
        <T
          ko="올릴 글을 채워 뒀습니다. 고친 뒤 유튜브나 인스타그램의 올리기 화면으로 가져가세요. 게시 버튼은 각 앱에서 직접 누릅니다."
          en="The upload text is filled in. Edit it, then take it to the YouTube or Instagram upload screen. You press publish yourself in each app."
        />
      </PageHead>
      <PublishKit
        videoUrl={videoUrl}
        fileName={`cutscene-${request.id}.mp4`}
        title={title}
        titles={brief?.titles ?? []}
        description={description}
        hashtags={tags}
        caption={caption}
        checks={brief?.checks ?? []}
        hasVoice={!!doc?.choice.voice}
        hasMusic={!!doc?.choice.music_path}
        musicCredit={track ? trackCredit(track) : ""}
      />
      <div className="rowcard__acts" style={{ marginTop: 34 }}>
        <Link href={`/youtube/plan?id=${request.id}&email=${encodeURIComponent(email)}`} className="go go--line">
          <T ko="기획안 보기 →" en="View plan →" />
        </Link>
        <Link href={back} className="go go--line go--cream">
          ← MY SHORTS
        </Link>
      </div>
    </main>
  );
}
