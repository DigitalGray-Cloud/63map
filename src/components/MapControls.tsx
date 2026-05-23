interface Props {
  onZoomIn: () => void
  onZoomOut: () => void
  onCurrentLocation: () => void
  isSkyview: boolean
  onSkyview: () => void
  isCluster: boolean
  onCluster: () => void
}

export default function MapControls({ onZoomIn, onZoomOut, onCurrentLocation, isSkyview, onSkyview, isCluster, onCluster }: Props) {
  return (
    <div className="absolute left-4 bottom-24 z-20 flex flex-col gap-2 max-sm:left-3 max-sm:bottom-20 max-sm:scale-90 max-sm:origin-bottom-left">
      {/* Zoom controls */}
      <div className="flex flex-col bg-white rounded-2xl shadow-lg border border-gray-100 overflow-hidden">
        <button
          onClick={onZoomIn}
          className="w-11 h-11 flex items-center justify-center text-gray-600 hover:bg-gray-50 hover:text-gray-900 transition-colors font-bold text-xl border-b border-gray-100"
          aria-label="확대"
        >
          +
        </button>
        <button
          onClick={onZoomOut}
          className="w-11 h-11 flex items-center justify-center text-gray-600 hover:bg-gray-50 hover:text-gray-900 transition-colors font-bold text-xl"
          aria-label="축소"
        >
          −
        </button>
      </div>

      {/* Cluster toggle */}
      <button
        onClick={onCluster}
        className={[
          'w-11 h-11 rounded-2xl shadow-lg border flex flex-col items-center justify-center gap-0.5 transition-colors',
          isCluster
            ? 'bg-orange-500 border-orange-400 text-white'
            : 'bg-white border-gray-100 text-gray-600 hover:bg-gray-50',
        ].join(' ')}
        aria-label="핀 묶음"
        title="핀 묶음"
      >
        <svg className="w-4 h-4" viewBox="0 0 20 20" fill="currentColor">
          <circle cx="7" cy="10" r="4" opacity="0.9" />
          <circle cx="13" cy="10" r="4" opacity="0.7" />
          <circle cx="10" cy="6" r="4" opacity="0.5" />
        </svg>
        <span className="text-[9px] font-bold leading-none">묶음</span>
      </button>

      {/* Location button */}
      <button
        onClick={onCurrentLocation}
        className="w-11 h-11 bg-white rounded-2xl shadow-lg border border-gray-100 flex items-center justify-center text-blue-500 hover:bg-blue-50 transition-colors"
        aria-label="현재위치"
      >
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
      </button>

      {/* Skyview toggle */}
      <button
        onClick={onSkyview}
        className={[
          'w-11 h-11 rounded-2xl shadow-lg border flex items-center justify-center transition-colors',
          isSkyview
            ? 'bg-blue-500 border-blue-400 text-white'
            : 'bg-white border-gray-100 text-gray-600 hover:bg-gray-50',
        ].join(' ')}
        aria-label="스카이뷰"
      >
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      </button>
    </div>
  )
}
