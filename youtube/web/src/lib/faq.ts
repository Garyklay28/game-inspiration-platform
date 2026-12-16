import { REQUEST_COST } from "./account";

// 자주 묻는 질문. 문의 게시판(/youtube/support) 위쪽에 보여 준다.
export const FAQS: { q: { ko: string; en: string }; a: { ko: string; en: string } }[] = [
  {
    q: { ko: "새 영상을 만들어주나요?", en: "Does it generate new footage?" },
    a: {
      ko: "아니요. 올린 녹화본을 분석해서 자르고 이어 붙이는 편집입니다. 다른 사람의 화면·음성·음악은 가져오지 않습니다.",
      en: "No. It edits the recording you upload by cutting and joining scenes. It never takes other creators' footage, voice or music.",
    },
  },
  {
    q: { ko: "신청하면 어떤 순서로 진행되나요?", en: "What happens after I submit?" },
    a: {
      ko: "기획안이 먼저 나옵니다. 제목·자막·화면 형식·자막 스타일을 고치거나 고른 뒤 확정하면 영상을 만듭니다. 신청할 때 '바로 영상까지'를 고르면 기획안의 추천대로 끝까지 자동으로 만듭니다.",
      en: "You get a plan first. Edit the title and captions, pick a format and caption style, then confirm to render. Choose 'Straight to video' when you submit to let it run to the end with the plan's recommendations.",
    },
  },
  {
    q: { ko: "얼마나 걸리나요?", en: "How long does it take?" },
    a: {
      ko: "기획안은 보통 2~3분, 확정한 뒤 영상은 2~4분 정도 걸립니다. 녹화본이 길거나 신청이 몰리면 더 걸릴 수 있습니다.",
      en: "The plan usually takes 2 to 3 minutes, and the video 2 to 4 minutes after you confirm. Long recordings or a busy queue can take longer.",
    },
  },
  {
    q: { ko: "녹화 영상은 얼마나 큰 것까지 올릴 수 있나요?", en: "How large can my recording be?" },
    a: {
      ko: "200MB까지 올릴 수 있습니다. 큰 파일은 여러 조각으로 나눠 올라가서 시간이 조금 더 걸립니다.",
      en: "Up to 200 MB. Large files are uploaded in several parts, so they take a little longer.",
    },
  },
  {
    q: { ko: "배경 음악도 넣어 주나요?", en: "Do you add background music?" },
    a: {
      ko: "아직 영상 파일에는 넣지 않습니다. 기획안에서 쇼츠·릴스 인기곡이나 어울리는 분위기를 골라 두면, 올릴 때 유튜브·인스타그램 앱의 '사운드 추가'에서 같은 곡을 고를 수 있습니다. 영상에는 게임 원래 소리가 들어갑니다.",
      en: "Not into the file yet. Pick a trending song or a mood in the plan, then add the same song with the in-app sound picker on YouTube or Instagram when you upload. The video keeps the game's own sound.",
    },
  },
  {
    q: { ko: "만든 영상을 고칠 수 있나요?", en: "Can I change the finished video?" },
    a: {
      ko: "네. 편집 화면에서 컷 앞뒤를 늘리거나 줄이고, 속도·소리 크기·밝기·대비·채도·자막을 고친 뒤 내보내면 다시 만들어 줍니다. 추가 크레딧은 들지 않습니다.",
      en: "Yes. In the editor you can extend or trim cuts and change speed, volume, brightness, contrast, saturation and captions, then export to re-render. It costs no extra credits.",
    },
  },
  {
    q: { ko: "크레딧은 어떻게 차감되나요?", en: "How are credits spent?" },
    a: {
      ko: `영상 한 건을 신청할 때 ${REQUEST_COST} 크레딧이 차감됩니다. 남은 크레딧은 화면 왼쪽 위와 마이페이지에서 볼 수 있습니다.`,
      en: `Each video request costs ${REQUEST_COST} credits. Your balance is shown at the top left and on the account page.`,
    },
  },
  {
    q: { ko: "환불은 어떻게 하나요?", en: "How do refunds work?" },
    a: {
      ko: "소비자 보호 정책의 청약철회 규정을 따릅니다. 자세한 내용은 화면 아래 CONSUMER PROTECTION 문서를 확인하세요.",
      en: "Refunds follow the withdrawal rules in our consumer protection policy. See CONSUMER PROTECTION at the bottom of the page.",
    },
  },
  {
    q: { ko: "지금 결제하면 실제로 돈이 나가나요?", en: "Will I be charged if I pay now?" },
    a: {
      ko: "아니요. 결제 수단 연동(가맹점 키 발급)이 아직 안 돼 있어, 버튼을 누르면 결제가 된 것으로 치는 가상 결제로 크레딧만 지급됩니다.",
      en: "No. Payment is not connected yet, so the button runs a simulated payment that only grants credits. No card is charged.",
    },
  },
];
