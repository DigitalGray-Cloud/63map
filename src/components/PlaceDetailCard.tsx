import { useState } from 'react'
import type { Place } from '../hooks/usePlaces'
import { useRestaurantStats } from '../hooks/useRestaurantStats'
import OpinionBoard from './OpinionBoard'

interface Props {
  place: Place
  onClose: () => void
  mobileInline?: boolean
}

export default function PlaceDetailCard({ place: r, onClose, mobileInline = false }: Props) {
  const [copyToast, setCopyToast] = useState(false)
  const { stats, saving, activeActions, act } = useRestaurantStats(r.id)

  const handleCopyAddress = async () => {
    await navigator.clipboard.writeText(r.roadAddress || r.address)
    setCopyToast(true)
    setTimeout(() => setCopyToast(false), 2000)
  }
  const kakaoDirectionsUrl = `https://map.kakao.com/link/to/${encodeURIComponent(r.name)},${r.lat},${r.lng}`
  const naverMapUrl = `https://map.naver.com/p/search/${encodeURIComponent((r.roadAddress || r.address || r.name).trim())}`

  const openExternal = (url: string) => {
    // window.open은 PWA 독립 실행 모드에서 새 WebView를 만들어 앱 스킴 리다이렉트를 처리 못함
    // window.location.href는 OS가 직접 앱 스킴을 인터셉트해 네이버/카카오 앱으로 연결
    if (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) {
      window.location.href = url
    } else {
      window.open(url, '_blank', 'noopener,noreferrer')
    }
  }

  const handleCall = () => { window.location.href = `tel:${r.phone}` }

  const distanceLabel = r.distance >= 1000
    ? `${(r.distance / 1000).toFixed(1)}km`
    : `${r.distance}m`

  return (
    <div className={mobileInline ? "relative w-full overflow-hidden rounded-xl border border-gray-100 bg-white shadow-lg" : "absolute right-4 bottom-10 z-30 w-80 bg-white rounded-2xl shadow-2xl border border-gray-100 overflow-hidden max-sm:hidden"}>
      {/* 썸네일 이미지 */}
      {r.photoUrl && (
        <div className="w-full h-36 overflow-hidden">
          <img
            src={r.photoUrl}
            alt={r.name}
            className="w-full h-full object-cover"
            onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none' }}
          />
        </div>
      )}
      {!r.photoUrl && (
        <div className="w-full h-24 bg-gradient-to-br from-orange-100 to-orange-200 flex items-center justify-center">
          <svg className="w-12 h-12 text-orange-400" viewBox="0 0 24 24" fill="currentColor">
            <path d="M11 9H9V2H7v7H5V2H3v7c0 2.12 1.66 3.84 3.75 3.97V22h2.5v-9.03C11.34 12.84 13 11.12 13 9V2h-2v7zm5-3v8h2.5v8H21V2c-2.76 0-5 2.24-5 4z"/>
          </svg>
        </div>
      )}

      <div className="p-4 pb-3">
        {/* 헤더 */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <h2 className="text-lg font-bold text-gray-900 truncate">{r.name}</h2>
            <a href={r.placeUrl} target="_blank" rel="noopener noreferrer" className="flex-shrink-0 text-blue-500 hover:text-blue-700">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
              </svg>
            </a>
          </div>
          <button onClick={onClose} className="flex-shrink-0 w-7 h-7 flex items-center justify-center rounded-full hover:bg-gray-100 text-gray-400">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* 카테고리 + 거리 */}
        <div className="flex items-center gap-2 mt-1">
          <span className="text-xs bg-orange-100 text-orange-600 px-2 py-0.5 rounded-full font-medium">
            {r.categoryName.split(' > ').pop()}
          </span>
          <span className="text-xs text-gray-400">{distanceLabel}</span>
          {r.isCustom && <span className="text-xs bg-blue-100 text-blue-600 px-2 py-0.5 rounded-full">직접등록</span>}
        </div>

        {/* 주소 */}
        <div className="flex gap-2 mt-2.5">
          <svg className="w-4 h-4 text-gray-400 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
          <div>
            <p className="text-xs text-gray-700 leading-snug">{r.roadAddress || r.address}</p>
            {r.roadAddress && <p className="text-xs text-gray-400 leading-snug">{r.address}</p>}
          </div>
        </div>

        {/* 전화번호 */}
        {r.phone && (
          <div className="flex gap-2 items-center mt-1.5">
            <svg className="w-4 h-4 text-gray-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
            </svg>
            <button onClick={handleCall} className="text-xs text-blue-600 hover:underline font-medium">{r.phone}</button>
          </div>
        )}

        <a href={r.placeUrl} target="_blank" rel="noopener noreferrer" className="mt-1.5 inline-block text-xs text-blue-500 hover:underline">
          카카오맵에서 상세보기
        </a>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => { void act('WANT') }} disabled={saving !== null} className={`flex h-10 items-center justify-center gap-1.5 rounded-xl text-xs font-black ring-1 transition disabled:opacity-60 ${activeActions.WANT ? 'bg-rose-500 text-white ring-rose-500' : 'bg-rose-50 text-rose-600 ring-rose-100 hover:bg-rose-100'}`}>
            <span aria-hidden="true">❤️</span><span>먹고싶어요 {stats?.want_count ?? 0}</span>
          </button>
          <button type="button" onClick={() => { void act('VISITED') }} disabled={saving !== null} className={`flex h-10 items-center justify-center gap-1.5 rounded-xl text-xs font-black ring-1 transition disabled:opacity-60 ${activeActions.VISITED ? 'bg-green-600 text-white ring-green-600' : 'bg-green-50 text-green-700 ring-green-100 hover:bg-green-100'}`}>
            <span aria-hidden="true">🍚</span><span>먹고왔어요 {stats?.visited_count ?? 0}</span>
          </button>
        </div>
        <div className="mt-3">
          <OpinionBoard restaurantId={r.id} mobileInline />
        </div>
      </div>

      {/* 하단 버튼 */}
      <div className="border-t border-gray-100 px-4 py-3">
        <div className="flex items-center justify-between">
        <div className="flex gap-4">
          <button
            onClick={handleCopyAddress}
            className="relative flex flex-col items-center gap-1 text-gray-500 hover:text-gray-800"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
            <span className="text-xs">주소복사</span>
            {copyToast && (
              <span className="absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-gray-800 px-2 py-1 text-[10px] font-medium text-white shadow-lg">
                복사됨
              </span>
            )}
          </button>
          <button
            onClick={() => navigator.share?.({ title: r.name, url: r.placeUrl })}
            className="flex flex-col items-center gap-1 text-gray-500 hover:text-gray-800"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
            </svg>
            <span className="text-xs">공유</span>
          </button>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => openExternal(naverMapUrl)}
            className="flex items-center gap-1.5 rounded-xl bg-green-500 px-3 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-green-600"
          >
            네이버
          </button>
          <button
            type="button"
            onClick={() => openExternal(kakaoDirectionsUrl)}
            className="flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white px-4 py-2 rounded-xl text-sm font-semibold transition-colors shadow-sm"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
            </svg>
            카카오
          </button>
        </div>
      </div>
    </div>
    </div>
  )
}
