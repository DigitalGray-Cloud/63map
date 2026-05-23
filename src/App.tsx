import { useState, useEffect, useRef } from 'react'
import { Map, CustomOverlayMap } from 'react-kakao-maps-sdk'
import CategoryBar from './components/CategoryBar'
import MapControls from './components/MapControls'
import PlaceDetailCard from './components/PlaceDetailCard'
import TodayMenuRecommender from './components/TodayMenuRecommender'
import OpinionBoard from './components/OpinionBoard'
import HelpModal from './components/HelpModal'
import NoticeTicker from './components/NoticeTicker'
import { useVisitLogger } from './hooks/useVisitLogger'
import { usePlaces } from './hooks/usePlaces'
import type { Place, Restaurant } from './hooks/usePlaces'
import type { Category } from './types'

const CENTER = { lat: 37.5208, lng: 126.9401 }
const MOBILE_CENTER = { lat: 37.5208, lng: 126.9386 }
const BUILDING_63 = { lat: 37.5191, lng: 126.9407 }

type KakaoReady = 'loading' | 'ready' | 'error'

const PLACE_STYLE: Record<Exclude<Category, 'all'>, { color: string; border: string; emoji: string }> = {
  restaurant: { color: '#f97316', border: '#ea580c', emoji: '🍽️' },
  cafe: { color: '#22c55e', border: '#16a34a', emoji: '☕' },
  convenience: { color: '#3b82f6', border: '#2563eb', emoji: '🏪' },
  attraction: { color: '#a855f7', border: '#9333ea', emoji: '🏛️' },
}

function PlacePin({ place, selected, onClick }: {
  place: Place
  selected: boolean
  onClick: () => void
}) {
  const style = PLACE_STYLE[place.placeType]
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null)

  return (
    <div
      onPointerDown={e => { pointerStartRef.current = { x: e.clientX, y: e.clientY } }}
      onClick={e => {
        const start = pointerStartRef.current
        pointerStartRef.current = null
        if (start) {
          const distance = Math.hypot(e.clientX - start.x, e.clientY - start.y)
          if (distance > 8) return
        }
        e.stopPropagation()
        onClick()
      }}
      className="cursor-pointer flex flex-col items-center p-2 -m-2"
      style={{ transform: 'translate(-50%, -100%)', touchAction: 'pan-x pan-y' }}
    >
      <div
        className="relative w-10 h-10 rounded-full flex items-center justify-center shadow-lg border-2 transition-all duration-150 hover:scale-110"
        style={{
          background: selected ? style.color : '#ffffff',
          borderColor: selected ? style.border : style.color,
          transform: selected ? 'scale(1.25)' : undefined,
          zIndex: selected ? 50 : undefined,
        }}
      >
        <span className="text-xl" aria-hidden="true">{style.emoji}</span>
      </div>
      <div
        className="mt-0.5 px-1.5 py-0.5 rounded text-xs font-bold shadow whitespace-nowrap max-w-28 truncate transition-all"
        style={{ background: selected ? style.color : '#ffffff', color: selected ? '#ffffff' : style.color }}
      >
        {place.name}
      </div>
    </div>
  )
}

function LandmarkLabel() {
  return (
    <div className="pointer-events-none flex flex-col items-center" style={{ transform: 'translate(-50%, -100%)' }}>
      <div className="text-3xl" style={{ filter: 'sepia(1) saturate(8) hue-rotate(5deg) brightness(1.2) drop-shadow(0 2px 4px rgba(0,0,0,0.5))' }}>🏢</div>
      <div className="mt-0.5 whitespace-nowrap rounded-full border border-amber-300 bg-gray-950/90 px-3 py-1 text-sm font-black text-amber-200 shadow-lg ring-2 ring-white/90 backdrop-blur">
        ✨ 63빌딩
      </div>
      <div className="mt-0.5 w-0.5 h-2 bg-amber-300/80" />
    </div>
  )
}

export default function App() {
  const [selectedPlace, setSelectedPlace] = useState<Place | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [isSkyview, setIsSkyview] = useState(false)
  const [level, setLevel] = useState(() => window.matchMedia("(max-width: 640px)").matches ? 3 : 4)
  const [mapInstance, setMapInstance] = useState<kakao.maps.Map | null>(null)
  const [kakaoReady, setKakaoReady] = useState<KakaoReady>('loading')

  const [activeCategory, setActiveCategory] = useState<Category>('restaurant')
  const [helpOpen, setHelpOpen] = useState(false)
  const { todayCount } = useVisitLogger()
  const [searchResultIndex, setSearchResultIndex] = useState(0)
  const [lastSearchQuery, setLastSearchQuery] = useState('')
  const [isMobile, setIsMobile] = useState(() => window.matchMedia('(max-width: 640px)').matches)
  const mapCenter = isMobile ? MOBILE_CENTER : CENTER
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false)
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false)
  const ignoreNextMapClickRef = useRef(false)

  const { places, loading: dbLoading } = usePlaces()

  useEffect(() => {
    const media = window.matchMedia('(max-width: 640px)')
    const syncMobile = () => setIsMobile(media.matches)
    syncMobile()
    media.addEventListener('change', syncMobile)
    return () => media.removeEventListener('change', syncMobile)
  }, [])

  useEffect(() => {
    if (!mapInstance || kakaoReady !== 'ready') return
    mapInstance.setCenter(new kakao.maps.LatLng(mapCenter.lat, mapCenter.lng))
  }, [kakaoReady, mapCenter.lat, mapCenter.lng, mapInstance])

  useEffect(() => {
    const w = window as Window & { kakao?: { maps?: unknown } }
    const check = () => {
      if (w.kakao?.maps) { setKakaoReady('ready') }
      else { setTimeout(check, 100) }
    }
    check()
    const timer = setTimeout(() => {
      setKakaoReady(prev => prev === 'loading' ? 'error' : prev)
    }, 10000)
    return () => clearTimeout(timer)
  }, [])

  const filteredPlaces = places.filter(place => {
    const matchesCategory = activeCategory === 'all' || place.placeType === activeCategory
    const matchesSearch = searchQuery === '' ||
      place.name.includes(searchQuery) ||
      place.address.includes(searchQuery) ||
      place.roadAddress?.includes(searchQuery)

    return matchesCategory && matchesSearch
  })

  const restaurants = places.filter((place): place is Restaurant =>
    place.placeType === 'restaurant' && Boolean(place.mainCategory),
  )

  const handleZoomIn = () => {
    if (mapInstance) { const n = Math.max(1, level - 1); mapInstance.setLevel(n); setLevel(n) }
  }
  const handleZoomOut = () => {
    if (mapInstance) { const n = Math.min(14, level + 1); mapInstance.setLevel(n); setLevel(n) }
  }
  const handleCurrentLocation = () => {
    if (!mapInstance || !navigator.geolocation) return
    navigator.geolocation.getCurrentPosition(pos =>
      mapInstance.setCenter(new kakao.maps.LatLng(pos.coords.latitude, pos.coords.longitude))
    )
  }
  const handleSkyview = () => {
    if (!mapInstance) return
    const next = !isSkyview
    mapInstance.setMapTypeId(next ? kakao.maps.MapTypeId.HYBRID : kakao.maps.MapTypeId.ROADMAP)
    setIsSkyview(next)
  }

  const handleRecommendationPick = (restaurant: Restaurant) => {
    setSearchQuery('')
    setSearchResultIndex(0)
    setLastSearchQuery('')
    setSelectedPlace(restaurant)
    setMobileDetailOpen(false)
    if (mapInstance) {
      mapInstance.panTo(new kakao.maps.LatLng(restaurant.lat, restaurant.lng))
    }
  }

  const handleSearchSubmit = () => {
    const q = searchQuery.trim()
    if (!q || !places.length || !mapInstance) return

    const results = places.filter(p => {
      const matchesCategory = activeCategory === 'all' || p.placeType === activeCategory
      const matchesSearch = p.name.includes(q) || p.address.includes(q) || (p.roadAddress?.includes(q) ?? false)
      return matchesCategory && matchesSearch
    })
    if (results.length === 0) return

    // 검색어가 바뀌면 인덱스 초기화, 같은 검색어면 다음으로 순환
    const nextIndex = q === lastSearchQuery
      ? (searchResultIndex + 1) % results.length
      : 0

    const target = results[nextIndex]
    setSearchResultIndex(nextIndex)
    setLastSearchQuery(q)
    setSelectedPlace(target)
    if (isMobile) { setMobilePanelOpen(false); setMobileDetailOpen(true) }
    mapInstance.panTo(new kakao.maps.LatLng(target.lat, target.lng))
  }

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-gray-100">
      <CategoryBar
        activeCategory={activeCategory}
        onCategoryChange={setActiveCategory}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onSearchClear={() => { setSearchQuery(''); setSelectedPlace(null); setSearchResultIndex(0); setLastSearchQuery('') }}
        onSearchSubmit={handleSearchSubmit}
        onHelpClick={() => setHelpOpen(true)}
        todayCount={todayCount}
      />

      {kakaoReady === 'error' ? (
        <div className="w-full h-full flex items-center justify-center">
          <div className="bg-white rounded-2xl shadow-lg p-8 max-w-sm text-center">
            <div className="text-4xl mb-3">⚠️</div>
            <h2 className="text-lg font-bold text-red-600 mb-2">카카오 지도 로드 실패</h2>
            <p className="text-xs text-gray-500">도메인이 카카오 디벨로퍼스에 등록되어 있는지 확인하세요.</p>
          </div>
        </div>
      ) : kakaoReady === 'loading' ? (
        <div className="w-full h-full flex items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <div className="w-10 h-10 border-4 border-orange-400 border-t-transparent rounded-full animate-spin" />
            <p className="text-gray-600 text-sm">지도 로딩 중...</p>
          </div>
        </div>
      ) : (
        <Map
          center={mapCenter}
          level={level}
          style={{ width: '100%', height: '100%' }}
          onCreate={m => setMapInstance(m)}
          onClick={() => { if (ignoreNextMapClickRef.current) { ignoreNextMapClickRef.current = false; return } setSelectedPlace(null); setMobileDetailOpen(false) }}
        >
          <CustomOverlayMap position={BUILDING_63} zIndex={30}>
            <LandmarkLabel />
          </CustomOverlayMap>

          {filteredPlaces.map(place => (
            <CustomOverlayMap
              key={place.id}
              position={{ lat: place.lat, lng: place.lng }}
              zIndex={selectedPlace?.id === place.id ? 100 : 1}
              clickable
            >
              <PlacePin
                place={place}
                selected={selectedPlace?.id === place.id}
                onClick={() => { ignoreNextMapClickRef.current = true; setSelectedPlace(place); setMobileDetailOpen(true) }}
              />
            </CustomOverlayMap>
          ))}
        </Map>
      )}

      {/* DB 로딩 / 빈 상태 */}
      {kakaoReady === 'ready' && dbLoading && (
        <div className="absolute top-32 left-1/2 -translate-x-1/2 z-30 bg-white rounded-full shadow-lg px-4 py-2 flex items-center gap-2">
          <div className="w-4 h-4 border-2 border-orange-400 border-t-transparent rounded-full animate-spin" />
          <span className="text-sm text-gray-600">식당 정보 불러오는 중...</span>
        </div>
      )}
      {kakaoReady === 'ready' && !dbLoading && places.length === 0 && (
        <div className="absolute top-32 left-1/2 -translate-x-1/2 z-30 bg-white rounded-xl shadow-lg px-4 py-3 text-sm text-gray-500">
          장소 데이터 동기화가 필요합니다. Cloud Function을 실행해주세요.
        </div>
      )}

      {/* 장소 수 표시 — 상세카드가 없을 때만 */}
      {kakaoReady === 'ready' && !dbLoading && places.length > 0 && !selectedPlace && (
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-20 bg-white/90 backdrop-blur rounded-full shadow px-3 py-1.5 text-xs text-gray-600 font-medium max-sm:hidden">
          63빌딩 근처 장소 {filteredPlaces.length}개
        </div>
      )}

      {!isMobile && (
        <>
          <TodayMenuRecommender
            restaurants={restaurants}
            loading={dbLoading}
            onPick={handleRecommendationPick}
          />

          <OpinionBoard />
        </>
      )}

      <MapControls
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onCurrentLocation={handleCurrentLocation}
        isSkyview={isSkyview}
        onSkyview={handleSkyview}
      />

      {!isMobile && selectedPlace && (
        <PlaceDetailCard
          place={selectedPlace}
          onClose={() => setSelectedPlace(null)}
        />
      )}

      {isMobile && selectedPlace && mobileDetailOpen && (
        <div className={mobilePanelOpen ? "absolute bottom-4 left-2 right-2 z-[80] max-h-[56dvh] overflow-y-auto rounded-2xl bg-white shadow-2xl ring-4 ring-white" : "absolute bottom-20 left-3 right-3 z-50 max-h-[62dvh] overflow-y-auto"}>
          <PlaceDetailCard
            place={selectedPlace}
            onClose={() => setMobileDetailOpen(false)}
            mobileInline
          />
        </div>
      )}

      {isMobile && !mobilePanelOpen && !mobileDetailOpen && (
        <button
          type="button"
          onClick={() => setMobilePanelOpen(true)}
          className="absolute bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full bg-gray-950 px-4 py-2 text-xs font-black text-white shadow-2xl ring-4 ring-white/80"
          aria-label="하단 패널 열기"
        >
          식당추천 / 자유의견
        </button>
      )}

      {isMobile && mobilePanelOpen && (
        <div className="absolute bottom-0 left-0 right-0 z-40 flex max-h-[52dvh] flex-col gap-1.5 overflow-y-auto rounded-t-2xl border-t border-gray-200 bg-white/95 px-3 pb-3 pt-1.5 shadow-2xl backdrop-blur">
          <div className="flex items-center justify-between gap-2">
            <span className="h-1 w-10 rounded-full bg-gray-300" aria-hidden="true" />
            <button
              type="button"
              onClick={() => setMobilePanelOpen(false)}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-100 text-gray-500 transition hover:bg-gray-200"
              aria-label="하단 패널 닫기"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M6 6l12 12" /><path d="M18 6L6 18" />
              </svg>
            </button>
          </div>
          <TodayMenuRecommender
            restaurants={restaurants}
            loading={dbLoading}
            onPick={handleRecommendationPick}
            onShowDetail={(restaurant) => { setSelectedPlace(restaurant); setMobileDetailOpen(true) }}
            mobileInline
          />
          <OpinionBoard mobileInline />
        </div>
      )}

      {helpOpen && <HelpModal onClose={() => setHelpOpen(false)} />}

      <NoticeTicker />
    </div>
  )
}
