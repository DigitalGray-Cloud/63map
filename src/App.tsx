import { useState, useEffect } from 'react'
import { Map, MapMarker } from 'react-kakao-maps-sdk'
import CategoryBar from './components/CategoryBar'
import MapControls from './components/MapControls'
import PlaceDetailCard from './components/PlaceDetailCard'
import { places } from './data/places'
import { categories } from './data/categories'
import type { Category, Place } from './types'

const CENTER = { lat: 37.5220, lng: 126.9340 }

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
  const [activeCategory, setActiveCategory] = useState<Category>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [isSkyview, setIsSkyview] = useState(false)
  const [level, setLevel] = useState(4)
  const [mapInstance, setMapInstance] = useState<kakao.maps.Map | null>(null)
  const [kakaoReady, setKakaoReady] = useState<KakaoReady>('loading')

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

  const filteredPlaces = places.filter(p => {
    const matchCategory = activeCategory === 'all' || p.category === activeCategory
    const matchSearch =
      searchQuery === '' ||
      p.name.includes(searchQuery) ||
      p.address.includes(searchQuery)
    return matchCategory && matchSearch
  })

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
          {filteredPlaces.map(place => {
            const img = getMarkerImage(place.category)
            return (
              <MapMarker
                key={place.id}
                position={{ lat: place.lat, lng: place.lng }}
                image={{
                  src: img.src,
                  size: img.size,
                  options: img.options,
                }}
                title={place.name}
                onClick={() => setSelectedPlace(place)}
              />
            )
          })}
        </Map>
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
