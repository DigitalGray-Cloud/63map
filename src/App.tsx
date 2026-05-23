import { useState, useEffect } from 'react'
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

  return (
    <div
      onClick={e => { e.stopPropagation(); onClick() }}
      className="cursor-pointer flex flex-col items-center"
      style={{ transform: 'translate(-50%, -100%)' }}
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

export default function App() {
  const [selectedPlace, setSelectedPlace] = useState<Place | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [isSkyview, setIsSkyview] = useState(false)
  const [level, setLevel] = useState(4)
  const [mapInstance, setMapInstance] = useState<kakao.maps.Map | null>(null)
  const [kakaoReady, setKakaoReady] = useState<KakaoReady>('loading')

  const [activeCategory, setActiveCategory] = useState<Category>('restaurant')
  const [helpOpen, setHelpOpen] = useState(false)
  const { todayCount } = useVisitLogger()
  const [searchResultIndex, setSearchResultIndex] = useState(0)
  const [lastSearchQuery, setLastSearchQuery] = useState('')

  const { places, loading: dbLoading } = usePlaces()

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
          center={CENTER}
          level={level}
          style={{ width: '100%', height: '100%' }}
          onCreate={m => setMapInstance(m)}
          onClick={() => setSelectedPlace(null)}
        >
          {filteredPlaces.map(place => (
            <CustomOverlayMap
              key={place.id}
              position={{ lat: place.lat, lng: place.lng }}
              zIndex={selectedPlace?.id === place.id ? 10 : 1}
            >
              <PlacePin
                place={place}
                selected={selectedPlace?.id === place.id}
                onClick={() => setSelectedPlace(place)}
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
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-20 bg-white/90 backdrop-blur rounded-full shadow px-3 py-1.5 text-xs text-gray-600 font-medium">
          63빌딩 근처 장소 {filteredPlaces.length}개
        </div>
      )}

      <TodayMenuRecommender
        restaurants={restaurants}
        loading={dbLoading}
        onPick={handleRecommendationPick}
      />

      <OpinionBoard />

      <MapControls
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onCurrentLocation={handleCurrentLocation}
        isSkyview={isSkyview}
        onSkyview={handleSkyview}
      />

      {selectedPlace && (
        <PlaceDetailCard
          place={selectedPlace}
          onClose={() => setSelectedPlace(null)}
        />
      )}

      {helpOpen && <HelpModal onClose={() => setHelpOpen(false)} />}

      <NoticeTicker />
    </div>
  )
}
