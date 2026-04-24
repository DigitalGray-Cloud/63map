import { useState } from 'react'
import { Map, MapMarker, useKakaoLoader } from 'react-kakao-maps-sdk'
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

export default function App() {
  const [selectedPlace, setSelectedPlace] = useState<Place | null>(null)
  const [activeCategory, setActiveCategory] = useState<Category>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [isSkyview, setIsSkyview] = useState(false)
  const [level, setLevel] = useState(4)
  const [mapInstance, setMapInstance] = useState<kakao.maps.Map | null>(null)

  const [loading, error] = useKakaoLoader({
    appkey: import.meta.env.VITE_KAKAO_MAP_KEY ?? '',
    libraries: ['services'],
  })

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

  const noApiKey = !import.meta.env.VITE_KAKAO_MAP_KEY

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-gray-100">
      <CategoryBar
        activeCategory={activeCategory}
        onCategoryChange={cat => { setActiveCategory(cat); setSelectedPlace(null) }}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
      />

      {noApiKey || error ? (
        <div className="w-full h-full flex flex-col items-center justify-center gap-4">
          <div className="bg-white rounded-2xl shadow-lg p-8 max-w-sm mx-4 text-center">
            <div className="text-5xl mb-4">🗺️</div>
            <h2 className="text-xl font-bold text-gray-800 mb-2">카카오 지도 API 키 필요</h2>
            <p className="text-sm text-gray-500 mb-4">
              프로젝트 루트에 <code className="bg-gray-100 px-1.5 py-0.5 rounded text-xs">.env</code> 파일을 생성하고
              카카오 디벨로퍼스에서 발급받은 키를 입력하세요.
            </p>
            <pre className="bg-gray-900 text-green-400 text-xs text-left rounded-xl p-4 font-mono">
              VITE_KAKAO_MAP_KEY=발급받은_앱키
            </pre>
            <a
              href="https://developers.kakao.com"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex items-center gap-2 bg-yellow-400 hover:bg-yellow-500 text-gray-900 font-semibold px-5 py-2.5 rounded-xl text-sm transition-colors"
            >
              카카오 디벨로퍼스 열기 →
            </a>
          </div>
        </div>
      ) : loading ? (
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
