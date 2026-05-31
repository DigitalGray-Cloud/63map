// 공지사항 문구 목록 — 여기에 추가하면 자동으로 이어서 흐릅니다
const NOTICES = [
  '안녕하세요. 63맵입니다. 63빌딩 근처 식당을 알려주고 추천을 해주는 맵입니다.',
  '개선사항이나 자유 의견을 남겨주시면 검토 후 서비스에 반영하겠습니다.',
  '오늘 인기맛집 TOP10은 아직 이용 데이터가 충분히 쌓이기 전까지 63맵이 보유한 식당 정보와 AI 판단을 바탕으로 추천 형태로 보여드립니다.',
  '먹고싶어요와 먹고왔어요 데이터가 충분히 쌓이면 오늘 인기맛집 TOP10은 실제 사용자 행동을 반영한 인기 랭킹으로 전환됩니다.',
]

export default function NoticeTicker() {
  const text = NOTICES.join('　　　　　　')

  return (
    <div className="absolute bottom-0 left-0 right-0 z-20 overflow-hidden bg-gray-950/95 backdrop-blur-sm max-sm:hidden">
      <div className="flex items-center">
        <span className="flex-shrink-0 bg-black px-3 py-1.5 text-[11px] font-black text-white tracking-wide ring-1 ring-white/10">
          공지
        </span>
        <div className="flex-1 overflow-hidden">
          <p className="notice-marquee py-1.5 text-[12px] font-medium text-white">
            {text}
          </p>
        </div>
      </div>
    </div>
  )
}
