import { useState, useEffect, useRef, useMemo, Fragment } from 'react'
import { Map, CustomOverlayMap } from 'react-kakao-maps-sdk'
import CategoryBar from './components/CategoryBar'
import MapControls from './components/MapControls'
import PlaceDetailCard from './components/PlaceDetailCard'
import TodayMenuRecommender from './components/TodayMenuRecommender'
import OpinionBoard from './components/OpinionBoard'
import HelpModal from './components/HelpModal'
import NoticeTicker from './components/NoticeTicker'
import InstallPrompt from './components/InstallPrompt'
import ApkUpdatePrompt from './components/ApkUpdatePrompt'
import MainRankingWidgets from './components/MainRankingWidgets'
import AdminStatsPage from './components/AdminStatsPage'
import RankingPage from './components/RankingPage'
import { useVisitLogger } from './hooks/useVisitLogger'
import { usePlaces } from './hooks/usePlaces'
import type { Place, Restaurant } from './hooks/usePlaces'
import type { Category } from './types'

const CENTER = { lat: 37.5208, lng: 126.9401 }
const MOBILE_CENTER = { lat: 37.5208, lng: 126.9386 }
const MOBILE_PANEL_CENTER = { lat: 37.5208 - 0.002, lng: 126.9386 }
const BUILDING_63 = { lat: 37.5196, lng: 126.9403 }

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
    <div className="pointer-events-none flex flex-col items-center" style={{ touchAction: 'pan-x pan-y' }}>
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
        className={place.placeType === 'restaurant'
          ? 'cursor-pointer transition-all duration-150'
          : 'cursor-pointer relative w-10 h-10 rounded-full flex items-center justify-center shadow-lg border-2 transition-all duration-150 hover:scale-110'}
        style={place.placeType === 'restaurant' ? {
          pointerEvents: 'auto',
          touchAction: 'pan-x pan-y',
          transform: selected ? 'scale(1.35)' : undefined,
          filter: selected
            ? 'drop-shadow(0 4px 8px rgba(0,0,0,0.45))'
            : 'drop-shadow(0 2px 3px rgba(0,0,0,0.25))',
          zIndex: selected ? 50 : undefined,
        } : {
          pointerEvents: 'auto',
          touchAction: 'pan-x pan-y',
          clipPath: 'circle(50%)',
          background: selected ? style.color : '#ffffff',
          borderColor: selected ? style.border : style.color,
          transform: selected ? 'scale(1.25)' : undefined,
          zIndex: selected ? 50 : undefined,
        }}
      >
        {place.placeType === 'restaurant'
          ? <span className="block h-14 w-14 overflow-visible"><img src="/pin_normal.png" alt={place.name} className="block h-full w-full object-contain" draggable={false} /></span>
          : <span className="text-xl" aria-hidden="true">{style.emoji}</span>
        }
      </div>
      <div
        className="pointer-events-none mt-0.5 px-1.5 py-0.5 rounded text-xs font-bold shadow whitespace-nowrap max-w-28 truncate transition-all"
        style={{ background: selected ? style.color : '#ffffff', color: selected ? '#ffffff' : style.color }}
      >
        {place.name}
      </div>
    </div>
  )
}

type Cluster = { id: string; lat: number; lng: number; places: Place[] }

function clusterPlaces(places: Place[], threshold: number): Cluster[] {
  const result: Cluster[] = []
  const visited = new Set<string>()
  for (const place of places) {
    if (visited.has(place.id)) continue
    visited.add(place.id)
    const nearby = places.filter(p =>
      !visited.has(p.id) &&
      Math.abs(p.lat - place.lat) < threshold &&
      Math.abs(p.lng - place.lng) < threshold
    )
    nearby.forEach(p => visited.add(p.id))
    const all = [place, ...nearby]
    const lat = all.reduce((s, p) => s + p.lat, 0) / all.length
    const lng = all.reduce((s, p) => s + p.lng, 0) / all.length
    result.push({ id: place.id, lat, lng, places: all })
  }
  return result
}

function ClusterPin({ count, isOpen, onClick }: { count: number; isOpen: boolean; onClick: () => void }) {
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null)
  return (
    <div className="pointer-events-none flex flex-col items-center">
      <div
        onPointerDown={e => { pointerStartRef.current = { x: e.clientX, y: e.clientY } }}
        onClick={e => {
          const start = pointerStartRef.current
          pointerStartRef.current = null
          if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) return
          e.stopPropagation()
          onClick()
        }}
        className="cursor-pointer w-11 h-11 rounded-full flex items-center justify-center shadow-lg border-2 font-black text-base transition-all duration-150 hover:scale-110"
        style={{ pointerEvents: 'auto', touchAction: 'pan-x pan-y', clipPath: 'circle(50%)', background: isOpen ? '#f97316' : '#fff7ed', borderColor: '#f97316', color: isOpen ? '#fff' : '#ea580c' }}
      >
        {count}
      </div>
    </div>
  )
}

function ClusterPopup({ cluster, onSelect, onClose }: { cluster: Cluster; onSelect: (p: Place) => void; onClose: () => void }) {
  return (
    <div className="pointer-events-none flex flex-col items-center">
      <div className="pointer-events-auto bg-white rounded-2xl shadow-2xl border border-gray-100 overflow-hidden min-w-44 max-w-56">
        <div className="flex items-center justify-between px-3 py-2 border-b border-gray-100 bg-gray-50">
          <span className="text-xs font-bold text-gray-500">이 위치 {cluster.places.length}곳</span>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-sm leading-none">✕</button>
        </div>
        <div className="overflow-y-auto max-h-52" onWheel={e => e.stopPropagation()}>
          {cluster.places.map(place => {
            const s = PLACE_STYLE[place.placeType]
            return (
              <button key={place.id} onClick={() => onSelect(place)}
                className="w-full text-left px-3 py-2 text-sm font-medium text-gray-800 hover:bg-orange-50 flex items-center gap-2 transition-colors border-b border-gray-50 last:border-0">
                <span>{s.emoji}</span>
                <span className="truncate">{place.name}</span>
              </button>
            )
          })}
        </div>
      </div>
      <div className="h-14" />
    </div>
  )
}

function LandmarkLabel() {
  return (
    <div className="pointer-events-none flex flex-col items-center">
      <img
        src="/building63.png"
        alt="63빌딩"
        className="w-36 h-auto"
        draggable={false}
        style={{ filter: 'drop-shadow(0 3px 6px rgba(0,0,0,0.4))' }}
      />
      <div className="-mt-3 whitespace-nowrap rounded-full border border-amber-300 bg-gray-950/90 px-3 py-1 text-sm font-black text-amber-200 shadow-lg ring-2 ring-white/90 backdrop-blur">
        ✨ 63빌딩
      </div>
      <div className="mt-0.5 w-0.5 h-2 bg-amber-300/80" />
    </div>
  )
}

export default function App() {
  const [pathname, setPathname] = useState(window.location.pathname)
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
  const [isMobile, setIsMobile] = useState(() => window.innerWidth <= 640)
  const mapCenter = isMobile ? MOBILE_CENTER : CENTER
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false)
  const [mobilePanelTab, setMobilePanelTab] = useState<'recommend' | 'ranking' | 'opinion'>('recommend')
  const [openClusterId, setOpenClusterId] = useState<string | null>(null)
  const [isCluster, setIsCluster] = useState(false)
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false)
  const ignoreNextMapClickRef = useRef(false)

  const { places, loading: dbLoading } = usePlaces()

  useEffect(() => {
    const syncPath = () => setPathname(window.location.pathname)
    window.addEventListener('popstate', syncPath)
    window.addEventListener('map63:navigate', syncPath)
    return () => {
      window.removeEventListener('popstate', syncPath)
      window.removeEventListener('map63:navigate', syncPath)
    }
  }, [])

  useEffect(() => {
    const syncMobile = () => setIsMobile(window.innerWidth <= 640)
    syncMobile()
    window.addEventListener('resize', syncMobile)
    return () => window.removeEventListener('resize', syncMobile)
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

  const clusterThreshold = 0.00015 * Math.pow(2, level - 1)
  const clusters = useMemo(
    () => clusterPlaces(filteredPlaces, clusterThreshold),
    [filteredPlaces, clusterThreshold],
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

  const openRestaurantFromRoute = (restaurant: Restaurant) => {
    window.history.pushState(null, '', '/map/')
    window.dispatchEvent(new Event('map63:navigate'))
    setSearchQuery('')
    setSelectedPlace(restaurant)
    setMobileDetailOpen(true)
  }

  if (pathname === '/map/ranking' || pathname === '/ranking') {
    return <RankingPage restaurants={restaurants} loading={dbLoading} onSelect={openRestaurantFromRoute} />
  }

  if (pathname === '/map/admin/stats' || pathname === '/admin/stats') {
    return <AdminStatsPage restaurants={restaurants} loading={dbLoading} />
  }

  const focusRestaurant = (restaurant: Restaurant) => {
    setSearchQuery('')
    setSearchResultIndex(0)
    setLastSearchQuery('')
    setSelectedPlace(restaurant)
    setOpenClusterId(null)
    if (mapInstance && window.kakao?.maps) {
      try {
        const lat = isMobile ? restaurant.lat - 0.001 : restaurant.lat
        mapInstance.panTo(new kakao.maps.LatLng(lat, restaurant.lng))
      } catch (e) {
        console.warn('restaurant focus failed', e)
      }
    }
  }

  const handleRestaurantRankSelect = (restaurant: Restaurant) => {
    focusRestaurant(restaurant)
    setMobileDetailOpen(true)
    setMobilePanelOpen(false)
  }

  const handleRecommendationPick = (restaurant: Restaurant) => {
    focusRestaurant(restaurant)
    if (isMobile) {
      setTimeout(() => setMobileDetailOpen(true), 1500)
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
          draggable
          style={{ width: '100%', height: '100%' }}
          onCreate={m => setMapInstance(m)}
          onClick={() => { if (ignoreNextMapClickRef.current) { ignoreNextMapClickRef.current = false; return } if (mobilePanelOpen) return; setSelectedPlace(null); setMobileDetailOpen(false); setOpenClusterId(null) }}
        >
          <CustomOverlayMap position={BUILDING_63} zIndex={30} xAnchor={0.5} yAnchor={1}>
            <LandmarkLabel />
          </CustomOverlayMap>

          {isCluster
            ? clusters.map(cluster => {
                if (cluster.places.length === 1) {
                  const place = cluster.places[0]
                  return (
                    <CustomOverlayMap key={place.id} position={{ lat: place.lat, lng: place.lng }}
                      zIndex={selectedPlace?.id === place.id ? 100 : 1} xAnchor={0.5} yAnchor={1}>
                      <PlacePin place={place} selected={selectedPlace?.id === place.id}
                        onClick={() => { ignoreNextMapClickRef.current = true; setSelectedPlace(place); setMobileDetailOpen(true); setOpenClusterId(null) }} />
                    </CustomOverlayMap>
                  )
                }
                const isOpen = openClusterId === cluster.id
                return (
                  <Fragment key={cluster.id}>
                    <CustomOverlayMap position={{ lat: cluster.lat, lng: cluster.lng }}
                      zIndex={isOpen ? 100 : 10} xAnchor={0.5} yAnchor={1}>
                      <ClusterPin count={cluster.places.length} isOpen={isOpen}
                        onClick={() => { ignoreNextMapClickRef.current = true; setOpenClusterId(isOpen ? null : cluster.id); setSelectedPlace(null) }} />
                    </CustomOverlayMap>
                    {isOpen && (
                      <CustomOverlayMap position={{ lat: cluster.lat, lng: cluster.lng }}
                        zIndex={200} xAnchor={0.5} yAnchor={1}>
                        <ClusterPopup cluster={cluster}
                          onSelect={place => { setSelectedPlace(place); setMobileDetailOpen(true); setOpenClusterId(null); mapInstance?.panTo(new kakao.maps.LatLng(place.lat, place.lng)) }}
                          onClose={() => setOpenClusterId(null)} />
                      </CustomOverlayMap>
                    )}
                  </Fragment>
                )
              })
            : filteredPlaces.map(place => (
                <CustomOverlayMap key={place.id} position={{ lat: place.lat, lng: place.lng }}
                  zIndex={selectedPlace?.id === place.id ? 100 : 1} xAnchor={0.5} yAnchor={1}>
                  <PlacePin place={place} selected={selectedPlace?.id === place.id}
                    onClick={() => { ignoreNextMapClickRef.current = true; setSelectedPlace(place); setMobileDetailOpen(true) }} />
                </CustomOverlayMap>
              ))
          }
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

          <MainRankingWidgets
            restaurants={restaurants}
            onSelect={handleRestaurantRankSelect}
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
        isCluster={isCluster}
        onCluster={() => { setIsCluster(v => !v); setOpenClusterId(null) }}
      />

      {!isMobile && selectedPlace && (
        <PlaceDetailCard
          place={selectedPlace}
          onClose={() => setSelectedPlace(null)}
        />
      )}

      {isMobile && selectedPlace && mobileDetailOpen && (
        <div className={`animate-fade-up-in ${mobilePanelOpen ? "absolute bottom-4 left-2 right-2 z-[80] max-h-[56dvh] overflow-y-auto rounded-2xl bg-white shadow-2xl ring-4 ring-white" : "absolute bottom-20 left-3 right-3 z-50 max-h-[62dvh] overflow-y-auto"}`}>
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
          onClick={() => {
            setMobilePanelTab('recommend')
            setMobilePanelOpen(true)
            if (mapInstance) mapInstance.panTo(new kakao.maps.LatLng(MOBILE_PANEL_CENTER.lat, MOBILE_PANEL_CENTER.lng))
          }}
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
              onClick={() => {
                setMobilePanelOpen(false)
                if (mapInstance) mapInstance.panTo(new kakao.maps.LatLng(MOBILE_CENTER.lat, MOBILE_CENTER.lng))
              }}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-100 text-gray-500 transition hover:bg-gray-200"
              aria-label="하단 패널 닫기"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M6 6l12 12" /><path d="M18 6L6 18" />
              </svg>
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-gray-100 p-1">
            {[
              ['recommend', '추천'],
              ['ranking', '랭킹'],
              ['opinion', '의견'],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setMobilePanelTab(key as typeof mobilePanelTab)}
                className={[
                  'h-8 rounded-lg text-xs font-black transition',
                  mobilePanelTab === key ? 'bg-white text-gray-950 shadow-sm' : 'text-gray-500',
                ].join(' ')}
                aria-pressed={mobilePanelTab === key}
              >
                {label}
              </button>
            ))}
          </div>
          {mobilePanelTab === 'recommend' && (
            <TodayMenuRecommender
              restaurants={restaurants}
              loading={dbLoading}
              onPick={handleRecommendationPick}
              onShowDetail={(restaurant) => { setSelectedPlace(restaurant); setMobileDetailOpen(true) }}
              mobileInline
            />
          )}
          {mobilePanelTab === 'ranking' && (
            <MainRankingWidgets
              restaurants={restaurants}
              onSelect={handleRestaurantRankSelect}
              mobileInline
            />
          )}
          {mobilePanelTab === 'opinion' && <OpinionBoard mobileInline />}
        </div>
      )}

      <InstallPrompt />
      <ApkUpdatePrompt />
      {helpOpen && <HelpModal onClose={() => setHelpOpen(false)} />}

      <NoticeTicker />
    </div>
  )
}
