import Link from "next/link";
import { PageHead } from "@/components/PageHead";
import { T } from "@/components/T";
import { currentEmail } from "@/lib/account";
import { PlanForm } from "./PlanForm";
import { getRequests, getSignedVideoUrl, readEditDoc, readOriginalBrief } from "@/lib/db";
import { getTtsRanking, isTtsEnabled } from "@/lib/tts-voices";
import { getSfxLibrary } from "@/lib/sfx";

// 12/16: 기획안 화면. 자동 제작이 영상과 함께 쓴 기획안(콘셉트, 훅·제목 후보, 구간별 역할과 고른 이유,
// 썸네일 제안, 올리기 전 확인할 것)을 보여 준다. /youtube/my 와 같이 신청 번호 + 이메일로 연다.
// 기획안 내용은 영상 화면만 보고 쓴 것이라 조회수 같은 예측은 담지 않는다.
export const instant = false;

export default async function PlanPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const sp = await searchParams;
  const email = typeof sp.email === "string" ? sp.email : ((await currentEmail()) ?? "");
  const id = typeof sp.id === "string" ? sp.id : "";
  const request = email && id ? (await getRequests(email)).find((r) => r.id === id) : undefined;
  const back = `/youtube/my?email=${encodeURIComponent(email)}`;
  const [doc, videoUrl] = request?.editPath
    ? await Promise.all([readEditDoc(request.editPath), getSignedVideoUrl(request.videoUrl, 3 * 3600)])
    : [null, null];

  if (!request || !doc) {
    return (
      <main className="page">
        <PageHead kicker="/ YOUTUBE / PLAN" word="PLAN">
          {!request ? (
            <T ko="신청을 찾을 수 없습니다." en="Request not found." />
          ) : (
            <T ko="아직 자동 제작이 끝나지 않아 기획안이 없습니다." en="The video isn't finished yet, so there is no plan." />
          )}
        </PageHead>
        <Link href={back} className="go go--line">
          ← MY SHORTS
        </Link>
      </main>
    );
  }

  // 편집해서 내보낸 영상이면 기획안은 처음 자동 제작 때 쓴 것을 보여 준다(컷 구성은 편집 전 기준).
  const edited = !doc.brief;
  const b = doc.brief ?? (await readOriginalBrief(request.id));
  const flow = b?.flow.length ? b.flow : doc.captions.map((c) => ({ role: "", why: "", caption: c, seconds: 0 }));
  const total = flow.reduce((s, f) => s + f.seconds, 0);
  const canEdit = !!request.recordingPath && request.status === "완료";
  const planned = request.autoStatus === "planned";
  const [tts, ttsEnabled, sfxLib] = planned
    ? await Promise.all([getTtsRanking(), isTtsEnabled(), getSfxLibrary()])
    : [{ voices: [], fetchedAt: "", basisKo: "", basisEn: "" }, false, { items: [], why: "" }];
  const making = request.autoStatus === "confirmed" || (request.autoStatus === "running" && !request.videoUrl);
  const FORMAT_KO: Record<string, string> = { crop: "꽉 채우기", bar_black: "위아래 검정 띠", bar_white: "위아래 하양 띠", blur: "흐린 배경" };
  const STYLE_KO: Record<string, string> = { outline: "흰 글자 + 외곽선", yellow: "노란 굵은 글자", box: "검은 박스 자막" };

  return (
    <main className="page">
      <PageHead kicker={`/ YOUTUBE / PLAN / NO. ${String(request.id).padStart(3, "0")}`} word="PLAN">
        <T
          ko={
            planned
              ? `${request.game} 쇼츠의 기획안이 나왔습니다. 아래에서 고치거나 고른 뒤 확정하면 영상을 만듭니다.`
              : `${request.game} 쇼츠의 기획안입니다. 올린 화면만 보고 쓴 것이라, 조회수 같은 예측은 담지 않습니다.`
          }
          en={`The plan for your ${request.game} Short. It is written only from your footage and makes no view predictions. The plan text is in Korean.`}
        />
      </PageHead>

      <div className="page-body">
        <div>
          <p className="acct__label">
            <T ko="제목" en="Title" />
          </p>
          <p className="plan__title" lang="ko">
            {doc.title || request.game}
          </p>
          {b?.concept && (
            <p className="page-body__side" lang="ko" style={{ marginTop: 18 }}>
              {b.concept}
            </p>
          )}
          <div className="rowcard__acts" style={{ marginTop: 26 }}>
            {videoUrl && (
              <a href={videoUrl} target="_blank" rel="noreferrer" className="go">
                <T ko="영상 내려받기 ↓" en="Download ↓" />
              </a>
            )}
            {videoUrl && request.status === "완료" && (
              <Link href={`/youtube/publish?id=${request.id}&email=${encodeURIComponent(email)}`} className="go go--line">
                <T ko="올리기 준비 →" en="Get ready to post →" />
              </Link>
            )}
            {canEdit && (
              <Link href={`/youtube/edit?id=${request.id}&email=${encodeURIComponent(email)}`} className="go go--line">
                <T ko="편집하기 →" en="Edit →" />
              </Link>
            )}
            <Link href={back} className="go go--line go--cream">
              ← MY SHORTS
            </Link>
          </div>
        </div>

        <ul className="acct__prices" lang="ko">
          <li>
            <span>
              <T ko="게임" en="Game" />
            </span>
            <span>{request.game}</span>
          </li>
          {request.note && (
            <li>
              <span>
                <T ko="요청 사항" en="Your notes" />
              </span>
              <span>{request.note}</span>
            </li>
          )}
          {b?.audience && (
            <li>
              <span>
                <T ko="누구를 위한 영상" en="Audience" />
              </span>
              <span>{b.audience}</span>
            </li>
          )}
          <li>
            <span>
              <T ko="구성" en="Structure" />
            </span>
            <span>
              <T ko={`컷 ${flow.length}개${total ? ` · ${total.toFixed(1)}초` : ""}`} en={`${flow.length} cuts${total ? ` · ${total.toFixed(1)}s` : ""}`} />
            </span>
          </li>
          {doc.options && !planned && (
            <li>
              <span>
                <T ko="형식 · 자막 · 음악" en="Format · captions · music" />
              </span>
              <span>
                {FORMAT_KO[doc.choice.format]} · {STYLE_KO[doc.choice.caption_style]}
                {doc.choice.bgm ? ` · ${doc.choice.bgm}` : ""}
                {doc.choice.voice ? ` · 내레이션 ${doc.choice.voice.name}` : ""}
              </span>
            </li>
          )}
          {b?.thumbnail && (
            <li>
              <span>
                <T ko="썸네일 제안" en="Thumbnail idea" />
              </span>
              <span>{b.thumbnail}</span>
            </li>
          )}
        </ul>
      </div>

      {making && (
        <p className="msg msg--ok" style={{ marginTop: 34 }}>
          <T ko="기획안을 확정했습니다. 영상을 만드는 중입니다(보통 2~4분). MY SHORTS 에서 내려받을 수 있습니다." en="Plan confirmed. The video is rendering (usually 2 to 4 minutes). Download it from MY SHORTS." />
        </p>
      )}

      {planned && (
        <PlanForm
          id={request.id}
          email={email}
          title={doc.title || request.game}
          cuts={flow.length === doc.captions.length ? flow.map((f, i) => ({ ...f, caption: doc.captions[i] })) : doc.captions.map((c) => ({ role: "", why: "", caption: c, seconds: 0 }))}
          options={doc.options}
          choice={doc.choice}
          lastError={request.autoError}
          tts={tts}
          ttsEnabled={ttsEnabled}
          sfxLib={sfxLib}
        />
      )}

      {b && edited && !planned && (
        <p className="msg msg--ok" style={{ marginTop: 34 }}>
          <T
            ko="편집해서 내보낸 영상입니다. 아래 기획안과 구간별 구성은 편집하기 전, 처음 자동으로 만든 영상 기준입니다."
            en="This video was edited and exported. The plan and cut list below describe the first automatic version, before your edits."
          />
        </p>
      )}

      {!b && (
        <p className="msg msg--ok" style={{ marginTop: 34 }}>
          <T
            ko="이 영상은 기획안 기능이 생기기 전에 만든 것이라 컷 목록만 있습니다. 새로 신청하는 영상부터 기획안이 함께 나옵니다."
            en="This video was made before plans existed, so only the cut list is available. New requests come with a full plan."
          />
        </p>
      )}

      {(doc.trend || (b && (b.trend.length || b.trend.title || b.trend.edit || b.trend.sound))) && (
        <section className="admin-sec" lang="ko">
          <h2 className="ledger__title">
            <T ko="트렌드 근거와 추천" en="Trend basis and tips" />
          </h2>
          {doc.trend && (
            <p className="note">
              <T
                ko={`최근 ${doc.trend.days}일 동안 올라온 ${request.game} 쇼츠 가운데 조회수 상위 ${doc.trend.count}개를 YouTube Data API로 받아 요약했습니다(${doc.trend.fetchedAt}). 형식만 참고했고, 조회수는 예측하지 않습니다.`}
                en={`Summary of the top ${doc.trend.count} ${request.game} Shorts uploaded in the last ${doc.trend.days} days, from the YouTube Data API (${doc.trend.fetchedAt}). Format reference only; no view predictions.`}
              />
            </p>
          )}
          <div className="admin-two" style={{ marginTop: 18 }}>
            {doc.trend && (
              <ul className="acct__prices">
                <li>
                  <span>
                    <T ko="인기 쇼츠 길이" en="Length of top Shorts" />
                  </span>
                  <span>
                    <T
                      ko={`중앙값 ${doc.trend.duration.median}초 (가운데 절반 ${doc.trend.duration.p25}~${doc.trend.duration.p75}초)`}
                      en={`Median ${doc.trend.duration.median}s (middle half ${doc.trend.duration.p25}–${doc.trend.duration.p75}s)`}
                    />
                  </span>
                </li>
                <li>
                  <span>
                    <T ko="제목 형식" en="Title format" />
                  </span>
                  <span>
                    <T
                      ko={`글자 수 중앙값 ${doc.trend.title.medianLen}자, 숫자 ${doc.trend.title.numberPct}%, 물음표 ${doc.trend.title.questionPct}%, 해시태그 ${doc.trend.title.hashtagPct}%`}
                      en={`Median ${doc.trend.title.medianLen} chars, numbers ${doc.trend.title.numberPct}%, question marks ${doc.trend.title.questionPct}%, hashtags ${doc.trend.title.hashtagPct}%`}
                    />
                  </span>
                </li>
                {doc.trend.tags.length > 0 && (
                  <li>
                    <span>
                      <T ko="자주 붙은 태그" en="Common tags" />
                    </span>
                    <span>{doc.trend.tags.join(", ")}</span>
                  </li>
                )}
                <li>
                  <span>
                    <T ko="편집·소리 스타일" en="Editing and sound style" />
                  </span>
                  <span>
                    {doc.trend.style ? (
                      <T
                        ko={`인기 쇼츠 ${doc.trend.style.videos}개 관찰(${doc.trend.style.collectedAt}): 컷 ${doc.trend.style.cutSec}초, 자막 ${doc.trend.style.caption}, 음악 ${doc.trend.style.music}`}
                        en={`From ${doc.trend.style.videos} top Shorts (${doc.trend.style.collectedAt}): cuts ${doc.trend.style.cutSec}s, captions ${doc.trend.style.caption}, music ${doc.trend.style.music}`}
                      />
                    ) : (
                      <T ko="아직 모은 데이터가 없어, 컷과 음악 추천은 올린 화면만 보고 썼습니다." en="No data collected yet, so cut and music tips come from your footage only." />
                    )}
                  </span>
                </li>
                {doc.trend.top.map((v) => (
                  <li key={v.url}>
                    <span>
                      <T ko={`참고 영상 · ${v.seconds}초`} en={`Reference · ${v.seconds}s`} />
                    </span>
                    <span>
                      <a href={v.url} target="_blank" rel="noreferrer" className="linkbtn">
                        {v.title}
                      </a>{" "}
                      <T ko={`조회수 ${v.views.toLocaleString()}`} en={`${v.views.toLocaleString()} views`} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {b && (
              <ol className="plan__list">
                {([
                  ["길이", "Length", b.trend.length],
                  ["제목", "Title", b.trend.title],
                  ["편집", "Editing", b.trend.edit],
                  ["소리", "Sound", b.trend.sound],
                ] as const)
                  .filter((x) => x[2])
                  .map(([ko, en, text]) => (
                    <li key={ko}>
                      <span>
                        <T ko={ko} en={en} />
                      </span>
                      {text}
                    </li>
                  ))}
              </ol>
            )}
          </div>
        </section>
      )}

      {b && (b.hooks.length > 0 || b.titles.length > 0) && (
        <section className="admin-sec">
          <div className="admin-two">
            <div>
              <h2 className="ledger__title">
                <T ko="훅 후보 (첫 3초)" en="Hook options (first 3s)" />
              </h2>
              <ol className="plan__list" lang="ko">
                {b.hooks.map((h, i) => (
                  <li key={i}>
                    <span>0{i + 1}</span>
                    {h}
                  </li>
                ))}
              </ol>
            </div>
            <div>
              <h2 className="ledger__title">
                <T ko="제목 후보" en="Title options" />
              </h2>
              <ol className="plan__list" lang="ko">
                {b.titles.map((h, i) => (
                  <li key={i}>
                    <span>0{i + 1}</span>
                    {h}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>
      )}

      <section className="admin-sec" style={{ ...(b?.checks.length ? {} : { borderBottom: 0 }), ...(planned ? { display: "none" } : {}) }}>
        <h2 className="ledger__title">
          <T ko="구간별 구성" en="Cut by cut" />
        </h2>
        <div className="scroll-x">
          <table className="ledger__table" lang="ko">
            <thead>
              <tr>
                <th>#</th>
                <th>
                  <T ko="역할" en="Role" />
                </th>
                <th>
                  <T ko="자막" en="Caption" />
                </th>
                <th>
                  <T ko="이 장면을 고른 이유" en="Why this scene" />
                </th>
                <th className="num">
                  <T ko="길이" en="Length" />
                </th>
              </tr>
            </thead>
            <tbody>
              {flow.map((f, i) => (
                <tr key={i}>
                  <td>{String(i + 1).padStart(2, "0")}</td>
                  <td>{f.role ? <span className={"tag" + (i === 0 ? " tag--hot" : "")}>{f.role}</span> : "–"}</td>
                  <td style={{ color: "var(--text)" }}>{f.caption || "–"}</td>
                  <td>{f.why || "–"}</td>
                  <td className="num">{f.seconds ? `${f.seconds.toFixed(1)}s` : "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {b && b.checks.length > 0 && (
        <section className="admin-sec" style={{ borderBottom: 0 }}>
          <h2 className="ledger__title">
            <T ko="올리기 전에 직접 확인할 것" en="Check before you upload" />
          </h2>
          <ol className="plan__list" lang="ko">
            {b.checks.map((h, i) => (
              <li key={i}>
                <span>0{i + 1}</span>
                {h}
              </li>
            ))}
          </ol>
        </section>
      )}
    </main>
  );
}
