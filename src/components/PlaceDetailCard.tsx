import type { Place } from '../types'
import { categories } from '../data/categories'

interface Props {
  place: Place
  onClose: () => void
}

function CategoryBadge({ category }: { category: Place['category'] }) {
  const cat = categories.find(c => c.id === category)
  return (
    <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full ${cat?.activeClass ?? 'bg-gray-200 text-gray-600'}`}>
      {cat?.emoji} {cat?.label}
    </span>
  )
}

export default function PlaceDetailCard({ place, onClose }: Props) {
  const handleNavigate = () => {
    window.open(`https://map.kakao.com/link/to/${encodeURIComponent(place.name)},${place.lat},${place.lng}`, '_blank')
  }

  const handleCall = () => {
    window.location.href = `tel:${place.phone}`
  }

  const catConfig = categories.find(c => c.id === place.category)
  const color = catConfig?.markerColor ?? '#6B7280'

  return (
    <div className="absolute left-4 bottom-6 z-30 w-80 bg-white rounded-2xl shadow-2xl border border-gray-100 overflow-hidden">
      {/* Header */}
      <div className="p-4 pb-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-lg font-bold text-gray-900 truncate">{place.name}</h2>
            <a
              href={place.placeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-shrink-0 text-blue-500 hover:text-blue-700"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
              </svg>
            </a>
          </div>
          <button
            onClick={onClose}
            className="flex-shrink-0 w-7 h-7 flex items-center justify-center rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="flex items-center gap-2 mt-1.5">
          <CategoryBadge category={place.category} />
          {place.distance && (
            <span className="text-xs text-gray-400">{parseInt(place.distance) >= 1000 ? `${(parseInt(place.distance) / 1000).toFixed(1)}km` : `${place.distance}m`}</span>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="px-4 pb-3 flex gap-3">
        <div className="flex-1 min-w-0 space-y-1.5">
          {/* Road Address */}
          <div className="flex gap-2">
            <svg className="w-4 h-4 text-gray-400 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            <div className="min-w-0">
              <p className="text-xs text-gray-700 leading-snug">{place.roadAddress || place.address}</p>
              {place.roadAddress && <p className="text-xs text-gray-400 leading-snug">{place.address}</p>}
            </div>
          </div>

          {/* Phone */}
          {place.phone && (
            <div className="flex gap-2 items-center">
              <svg className="w-4 h-4 text-gray-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
              </svg>
              <button onClick={handleCall} className="text-xs text-blue-600 hover:underline font-medium">
                {place.phone}
              </button>
            </div>
          )}

          <div className="flex gap-2 text-xs text-blue-500">
            <a href={place.placeUrl} target="_blank" rel="noopener noreferrer" className="hover:underline">상세보기</a>
          </div>
        </div>

        {/* Category Icon Thumbnail */}
        <div
          className="flex-shrink-0 w-20 h-20 rounded-xl flex items-center justify-center text-4xl"
          style={{ backgroundColor: color + '20' }}
        >
          {catConfig?.emoji}
        </div>
      </div>

      {/* Action buttons */}
      <div className="border-t border-gray-100 px-4 py-3 flex items-center justify-between">
        <div className="flex gap-4">
          <button className="flex flex-col items-center gap-1 text-gray-500 hover:text-gray-800 transition-colors">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
            </svg>
            <span className="text-xs">저장</span>
          </button>
          <button
            onClick={() => navigator.clipboard.writeText(place.roadAddress || place.address)}
            className="flex flex-col items-center gap-1 text-gray-500 hover:text-gray-800 transition-colors"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
            <span className="text-xs">주소복사</span>
          </button>
        </div>

        <button
          onClick={handleNavigate}
          className="flex items-center gap-2 bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-semibold transition-colors shadow-sm"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
          </svg>
          길찾기
        </button>
      </div>
    </div>
  )
}
