import { useState, useEffect } from 'react'
import { Map, CustomOverlayMap } from 'react-kakao-maps-sdk'
import CategoryBar from './components/CategoryBar'
import MapControls from './components/MapControls'
import PlaceDetailCard from './components/PlaceDetailCard'
import TodayMenuRecommender from './components/TodayMenuRecommender'
import { useRestaurants } from './hooks/useRestaurants'
import type { Restaurant } from './hooks/useRestaurants'
import type { Category } from './types'

const CENTER = { lat: 37.5208, lng: 126.9401 }

type KakaoReady = 'loading' | 'ready' | 'error'

function RestaurantPin({ restaurant, selected, onClick }: {
  restaurant: Restaurant
  selected: boolean
  onClick: () => void
}) {
  return (
    <div
      onClick={e => { e.stopPropagation(); onClick() }}
      className="cursor-pointer flex flex-col items-center"
      style={{ transform: 'translate(-50%, -100%)' }}
    >
      <div className={`relative w-10 h-10 rounded-full flex items-center justify-center shadow-lg border-2 transition-all duration-150 ${
        selected
          ? 'bg-orange-500 border-orange-700 scale-125 z-50'
          : 'bg-white border-orange-400 hover:scale-110 hover:border-orange-500'
      }`}>
        <svg className={`w-5 h-5 ${selected ? 'text-white' : 'text-orange-500'}`} viewBox="0 0 24 24" fill="currentColor">
          <path d="M11 9H9V2H7v7H5V2H3v7c0 2.12 1.66 3.84 3.75 3.97V22h2.5v-9.03C11.34 12.84 13 11.12 13 9V2h-2v7zm5-3v8h2.5v8H21V2c-2.76 0-5 2.24-5 4z"/>
        </svg>
      </div>
      <div className={`mt-0.5 px-1.5 py-0.5 rounded text-xs font-bold shadow whitespace-nowrap max-w-28 truncate transition-all ${
        selected ? 'bg-orange-500 text-white' : 'bg-white text-orange-600'
      }`}>
        {restaurant.name}
      </div>
    </div>
  )
}

export default function App() {
  const [selectedRestaurant, setSelectedRestaurant] = useState<Restaurant | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [isSkyview, setIsSkyview] = useState(false)
  const [level, setLevel] = useState(4)
  const [mapInstance, setMapInstance] = useState<kakao.maps.Map | null>(null)
  const [kakaoReady, setKakaoReady] = useState<KakaoReady>('loading')

  const { restaurants, loading: dbLoading } = useRestaurants()

  // 더미 카테고리 - 식당만 사용
  const activeCategory: Category = 'restaurant'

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

  const filteredRestaurants = restaurants.filter(r =>
    searchQuery === '' ||
    r.name.includes(searchQuery) ||
    r.address.includes(searchQuery) ||
    r.roadAddress?.includes(searchQuery)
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
    setSelectedRestaurant(restaurant)
    if (mapInstance) {
      mapInstance.panTo(new kakao.maps.LatLng(restaurant.lat, restaurant.lng))
    }
  }

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-gray-100">
      <CategoryBar
        activeCategory={activeCategory}
        onCategoryChange={() => {}}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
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
          onClick={() => setSelectedRestaurant(null)}
        >
          {filteredRestaurants.map(r => (
            <CustomOverlayMap
              key={r.id}
              position={{ lat: r.lat, lng: r.lng }}
              zIndex={selectedRestaurant?.id === r.id ? 10 : 1}
            >
              <RestaurantPin
                restaurant={r}
                selected={selectedRestaurant?.id === r.id}
                onClick={() => setSelectedRestaurant(r)}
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
      {kakaoReady === 'ready' && !dbLoading && restaurants.length === 0 && (
        <div className="absolute top-32 left-1/2 -translate-x-1/2 z-30 bg-white rounded-xl shadow-lg px-4 py-3 text-sm text-gray-500">
          데이터 동기화가 필요합니다. Cloud Function을 실행해주세요.
        </div>
      )}

      {/* 식당 수 표시 */}
      {kakaoReady === 'ready' && !dbLoading && restaurants.length > 0 && (
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-20 bg-white/90 backdrop-blur rounded-full shadow px-3 py-1.5 text-xs text-gray-600 font-medium">
          🍽️ 63빌딩 근처 식당 {filteredRestaurants.length}개
        </div>
      )}

      <TodayMenuRecommender
        restaurants={restaurants}
        loading={dbLoading}
        onPick={handleRecommendationPick}
      />

      <MapControls
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onCurrentLocation={handleCurrentLocation}
        isSkyview={isSkyview}
        onSkyview={handleSkyview}
      />

      {selectedRestaurant && (
        <PlaceDetailCard
          restaurant={selectedRestaurant}
          onClose={() => setSelectedRestaurant(null)}
        />
      )}
    </div>
  )
}
