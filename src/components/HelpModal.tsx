type Props = {
  onClose: () => void
}

const SECTIONS = [
  {
    emoji: '🗺️',
    title: '지도 탐색',
    desc: '지도를 드래그하거나 핀을 클릭해 장소 정보를 확인하세요. 우하단 버튼으로 확대/축소, 현재 위치 이동, 위성지도 전환도 됩니다.',
  },
  {
    emoji: '🔍',
    title: '검색 & 필터',
    desc: '상단 검색창에 장소명이나 주소를 입력하면 지도에 해당 장소만 표시됩니다. 검색창 아래 카테고리 버튼(식당/카페/편의점/관광지)으로 원하는 종류만 볼 수 있습니다.',
  },
  {
    emoji: '🍽️',
    title: '식당 추천 (주황 버튼)',
    desc: '오른쪽 주황색 "식당 추천" 버튼을 클릭하세요. 음식 종류(한식·중식·분식·양식)와 거리 범위를 선택한 뒤 "추천 시작"을 누르면 랜덤으로 한 곳을 골라줍니다. 늘 가던 곳 말고 새로운 곳을 발견해보세요!',
  },
  {
    emoji: '💬',
    title: '자유 의견 (청록 버튼)',
    desc: '오른쪽 청록색 "자유 의견" 버튼을 클릭하면 로그인 없이 의견을 남길 수 있습니다. 이름·비밀번호·내용을 입력 후 저장하면 됩니다. 비밀번호는 나중에 수정/삭제할 때 필요하니 기억해두세요.',
  },
  {
    emoji: '📍',
    title: '장소 상세 정보',
    desc: '지도 핀을 클릭하면 좌하단에 상세카드가 열립니다. 주소 복사, 카카오맵 공유, 길찾기 버튼을 사용할 수 있습니다.',
  },
]

export default function HelpModal({ onClose }: Props) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4 py-8 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-3xl bg-white shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        {/* 헤더 */}
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
          <div>
            <div className="text-[11px] font-semibold text-orange-500">63빌딩 근무자용</div>
            <h2 className="text-base font-black text-gray-950">지도 사용 안내</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
            aria-label="닫기"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        {/* 소개 배너 */}
        <div className="bg-orange-50 px-5 py-3">
          <p className="text-[12px] leading-relaxed text-gray-700">
            점심마다 <strong>늘 가던 곳만 가게 되는</strong> 문제를 해결하기 위해 만든 지도입니다.
            식당 추천 기능으로 새로운 곳을 발견하고, 자유 의견으로 동료들과 맛집 정보를 나눠보세요.
          </p>
        </div>

        {/* 기능 목록 */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          <div className="space-y-4">
            {SECTIONS.map(section => (
              <div key={section.title} className="flex gap-3">
                <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-gray-100 text-xl">
                  {section.emoji}
                </div>
                <div className="min-w-0">
                  <div className="text-[13px] font-bold text-gray-900">{section.title}</div>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-gray-600">{section.desc}</p>
                </div>
              </div>
            ))}
          </div>

          {/* 팁 */}
          <div className="mt-5 rounded-2xl border border-orange-100 bg-orange-50 px-4 py-3">
            <div className="text-[11px] font-bold text-orange-600 mb-1">TIP</div>
            <ul className="space-y-1 text-[11px] text-gray-600 leading-relaxed">
              <li>• 식당 추천을 여러 번 눌러 다시 뽑을 수 있습니다</li>
              <li>• 거리 필터로 300m 이내 가까운 곳만 추천받아보세요</li>
              <li>• 자유 의견에 가본 식당 솔직 후기를 남기면 모두에게 도움이 됩니다</li>
            </ul>
          </div>
        </div>

        {/* 하단 닫기 버튼 */}
        <div className="border-t border-gray-100 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-full items-center justify-center rounded-xl bg-gray-950 text-sm font-bold text-white transition hover:bg-gray-800"
          >
            확인
          </button>
        </div>
      </div>
    </div>
  )
}
