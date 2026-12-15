import { draftMode } from "next/headers";
import { T } from "./T";

/** 관리 페이지의 미리 보기일 때만: 지금 보이는 글이 아직 발표 전인 초안이라는 표시 */
export async function PreviewBar() {
  if (!(await draftMode()).isEnabled) return null;
  return (
    <p className="preview-bar" role="status">
      <T zh="预览中：这里显示的是还没发布的草稿" ko="미리 보기: 아직 발표하지 않은 초안입니다" />
      {/* 미리 보기를 끄려면 라우트를 거쳐 쿠키를 지운다 (Link 의 미리 가져오기가 먼저 끄지 않게 a 를 쓴다) */}
      <a href="/api/manage/preview?off=1">
        <T zh="退出预览" ko="미리 보기 끄기" />
      </a>
    </p>
  );
}
