import Link from "next/link";
import { getRequests, getSignedVideoUrl, playablePath, readEditDoc } from "@/lib/db";
import Editor from "./Editor";
import { PageHead } from "@/components/PageHead";
import { T } from "@/components/T";

// 12/15: 자동 제작 결과를 프리미어 작업창처럼 열어, 컷·속도·소리 크기·자막을 조금씩
// 고치고 다시 내보내거나 그대로 내려받는 화면. 로그인이 없어 /youtube/my 와 같이
// 신청 번호 + 이메일로 연다.
export const instant = false;

export default async function EditPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const sp = await searchParams;
  const email = typeof sp.email === "string" ? sp.email : "";
  const id = typeof sp.id === "string" ? sp.id : "";

  const request = email && id ? (await getRequests(email)).find((r) => r.id === id) : undefined;
  const back = `/youtube/my?email=${encodeURIComponent(email)}`;

  const problem = !request ? (
    <T ko="신청을 찾을 수 없습니다." en="Request not found." />
  ) : !request.recordingPath ? (
    <T ko="녹화 영상으로 만든 신청만 편집할 수 있습니다." en="Only videos made from a recording can be edited." />
  ) : !request.editPath ? (
    <T ko="아직 자동 제작이 끝나지 않았습니다." en="The video isn't finished yet." />
  ) : null;

  const [doc, sourceUrl, finalUrl] =
    request && !problem
      ? await Promise.all([
          readEditDoc(request.editPath),
          getSignedVideoUrl(playablePath(request.recordingPath), 3 * 3600),
          getSignedVideoUrl(request.videoUrl, 3 * 3600),
        ])
      : [null, null, null];

  if (!request || problem || !doc || !sourceUrl || doc.timeline.length === 0) {
    return (
      <main className="page">
        <PageHead kicker="/ YOUTUBE / EDIT" word="EDIT">
          {problem ?? <T ko="편집 정보를 불러오지 못했습니다." en="Couldn't load the edit data." />}
        </PageHead>
        <Link href={back} className="go go--line">
          ← MY SHORTS
        </Link>
      </main>
    );
  }

  return (
    <Editor
      requestId={request.id}
      email={email}
      game={request.game}
      title={doc.title}
      initialTimeline={doc.timeline}
      initialChoice={doc.choice}
      sourceUrl={sourceUrl}
      finalUrl={finalUrl}
      exporting={!!request.rerenderEditPath}
      backHref={back}
    />
  );
}
