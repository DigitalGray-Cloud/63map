import { useState, useEffect, useRef } from 'react'
import { Map, MapMarker } from 'react-kakao-maps-sdk'
import CategoryBar from './components/CategoryBar'
import MapControls from './components/MapControls'
import PlaceDetailCard from './components/PlaceDetailCard'
import { categories, getCategoryByCode } from './data/categories'
import type { Category, Place } from './types'

const CENTER = { lat: 37.5208, lng: 126.9401 }

function getMarkerImage(category: Place['category']) {
  const cat = categories.find(c => c.id === category)
  const color = cat?.markerColor ?? '#6B7280'
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='32' height='40' viewBox='0 0 32 40'><path d='M16 0C7.163 0 0 7.163 0 16c0 10 16 24 16 24s16-14 16-24C32 7.163 24.837 0 16 0z' fill='${color}'/><circle cx='16' cy='16' r='7' fill='white'/></svg>`
  return {
    src: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
    size: { width: 32, height: 40 },
    options: { offset: { x: 16, y: 40 } },
  }
}

type KakaoReady = 'loading' | 'ready' | 'error'

export default function App() {
  const [selectedPlace, setSelectedPlace] = useState<Place | null>(null)
  const [activeCategory, setActiveCategory] = useState<Category>('restaurant')
  const [searchQuery, setSearchQuery] = useState('')
  const [isSkyview, setIsSkyview] = useState(false)
  const [level, setLevel] = useState(4)
  const [mapInstance, setMapInstance] = useState<kakao.maps.Map | null>(null)
  const [kakaoReady, setKakaoReady] = useState<KakaoReady>('loading')
  const [places, setPlaces] = useState<Place[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    const w = window as Window & { kakao?: { maps?: unknown } }
    const check = () => {
      if (w.kakao?.maps) {
        setKakaoReady('ready')
      } else {
        setTimeout(check, 100)
      }
    }
    check()
    const timer = setTimeout(() => {
      setKakaoReady(prev => prev === 'loading' ? 'error' : prev)
    }, 10000)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (kakaoReady !== 'ready') return

    if (searchTimer.current) clearTimeout(searchTimer.current)

    searchTimer.current = setTimeout(() => {
      const ps = new kakao.maps.services.Places()
      const center = new kakao.maps.LatLng(CENTER.lat, CENTER.lng)
      setIsSearching(true)

      const handleResult = (
        data: kakao.maps.services.PlacesSearchResult,
        status: kakao.maps.services.Status,
      ) => {
        setIsSearching(false)
        if (status !== kakao.maps.services.Status.OK) {
          setPlaces([])
          return
        }
        setPlaces(data.map(p => ({
          id: p.id,
          name: p.place_name,
          category: getCategoryByCode(String(p.category_group_code ?? '')).id as Place['category'],
          categoryName: p.category_group_name || p.category_name,
          address: p.address_name,
          roadAddress: p.road_address_name,
          phone: p.phone,
          placeUrl: p.place_url,
          lat: parseFloat(p.y),
          lng: parseFloat(p.x),
          distance: p.distance ?? undefined,
        })))
      }

      const catConfig = categories.find(c => c.id === activeCategory) ?? categories[1]
      const code = catConfig.kakaoCode

      if (searchQuery.trim()) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        ps.keywordSearch(searchQuery.trim(), handleResult, {
          location: center,
          radius: 2000,
          ...(activeCategory !== 'all' && { category_group_code: code }),
        } as any)
      } else {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        ps.categorySearch(code as any, handleResult, {
          location: center,
          radius: 1000,
          sort: kakao.maps.services.SortBy.DISTANCE,
        })
      }
    }, 300)

    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current)
    }
  }, [kakaoReady, activeCategory, searchQuery])

  const handleZoomIn = () => {
    if (mapInstance) {
      const next = Math.max(1, level - 1)
      mapInstance.setLevel(next)
      setLevel(next)
    }
  }

  const handleZoomOut = () => {
    if (mapInstance) {
      const next = Math.min(14, level + 1)
      mapInstance.setLevel(next)
      setLevel(next)
    }
  }

  const handleCurrentLocation = () => {
    if (!mapInstance || !navigator.geolocation) return
    navigator.geolocation.getCurrentPosition(pos => {
      mapInstance.setCenter(new kakao.maps.LatLng(pos.coords.latitude, pos.coords.longitude))
    })
  }

  const handleSkyview = () => {
    if (!mapInstance) return
    const next = !isSkyview
    mapInstance.setMapTypeId(next ? kakao.maps.MapTypeId.HYBRID : kakao.maps.MapTypeId.ROADMAP)
    setIsSkyview(next)
  }

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-gray-100">
      <CategoryBar
        activeCategory={activeCategory}
        onCategoryChange={cat => { setActiveCategory(cat); setSelectedPlace(null) }}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
      />

      {kakaoReady === 'error' ? (
        <div className="w-full h-full flex items-center justify-center">
          <div className="bg-white rounded-2xl shadow-lg p-8 max-w-sm text-center">
            <div className="text-4xl mb-3">⚠️</div>
            <h2 className="text-lg font-bold text-red-600 mb-2">카카오 지도 로드 실패</h2>
            <p className="text-xs text-gray-500">카카오 디벨로퍼스 → 플랫폼 → Web에<br/>현재 도메인이 등록되어 있는지 확인하세요.</p>
          </div>
        </div>
      ) : kakaoReady === 'loading' ? (
        <div className="w-full h-full flex items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <div className="w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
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
          {places.map(place => {
            const img = getMarkerImage(place.category)
            return (
              <MapMarker
                key={place.id}
                position={{ lat: place.lat, lng: place.lng }}
                image={{ src: img.src, size: img.size, options: img.options }}
                title={place.name}
                onClick={() => setSelectedPlace(place)}
              />
            )
          })}
        </Map>
      )}

      {isSearching && kakaoReady === 'ready' && (
        <div className="absolute top-32 left-1/2 -translate-x-1/2 z-30 bg-white rounded-full shadow-lg px-4 py-2 flex items-center gap-2">
          <div className="w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
          <span className="text-sm text-gray-600">검색 중...</span>
        </div>
      )}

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
    </div>
  )
}
