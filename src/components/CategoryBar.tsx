import { useRef } from 'react'
import type { Category } from '../types'
import { categories } from '../data/categories'

interface Props {
  activeCategory: Category
  onCategoryChange: (c: Category) => void
  searchQuery: string
  onSearchChange: (q: string) => void
  onSearchClear: () => void
  onSearchSubmit: () => void
  onHelpClick: () => void
  todayCount: number | null
}

export default function CategoryBar({
  activeCategory,
  onCategoryChange,
  searchQuery,
  onSearchChange,
  onSearchClear,
  onSearchSubmit,
  onHelpClick,
  todayCount,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null)

  return (
    <div className="absolute top-0 left-0 right-0 z-20 pointer-events-none">

      {/* ── 주황 헤더 바 ── */}
      <div className="pointer-events-auto grid grid-cols-3 items-center bg-orange-500 px-4 py-2.5 shadow-md max-sm:grid-cols-[auto_1fr_auto] max-sm:gap-2 max-sm:px-2.5 max-sm:py-2">
        <div className="max-sm:hidden" />

        {/* 중앙: 파비콘 + 63맵 (클릭 시 새로고침) */}
        <div
          className="flex items-center justify-center gap-2 cursor-pointer select-none max-sm:order-2 max-sm:gap-1.5"
          onClick={() => window.location.reload()}
          title="홈으로"
        >
          <img
            src="/icon.png"
            alt="63맵"
            className="w-8 h-8 object-contain rounded-lg max-sm:h-7 max-sm:w-7"
            onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none' }}
          />
          <span className="text-white text-xl font-black tracking-tight max-sm:text-lg">63맵</span>
        </div>

        {/* 오른쪽: TODAY 배지 + 매뉴얼 */}
        <div className="flex min-w-0 items-center justify-end gap-2 max-sm:contents">
          <span className="flex min-w-[4.5rem] flex-shrink-0 items-center justify-center gap-1 rounded-full bg-white/20 px-3 py-1 text-xs font-black text-white ring-1 ring-white/30 max-sm:order-1 max-sm:min-w-[4.25rem] max-sm:px-2 max-sm:text-[10px]">
            TODAY <span className="min-w-3 text-right text-sm max-sm:text-[11px]">{todayCount ?? 0}</span>
          </span>
          <button
            type="button"
            onClick={onHelpClick}
            className="flex items-center gap-1 rounded-full bg-white/20 px-3 py-1 text-xs font-bold text-white ring-1 ring-white/30 transition hover:bg-white/30 max-sm:order-3 max-sm:px-2 max-sm:text-[10px]"
            aria-label="매뉴얼"
          >
            📖 매뉴얼
          </button>
        </div>
      </div>

      {/* ── 검색창 + 카테고리 필 (폭 일치, 중앙 정렬) ── */}
      <div className="flex justify-center px-4 pt-3 pb-2 max-sm:px-3 max-sm:pt-2 max-sm:pb-1.5">
        {/* grid w-fit: 안쪽 최대 너비 자식(pills)에 맞춰 검색창 너비 자동 결정 */}
        <div className="grid w-fit gap-2 max-sm:w-full max-sm:min-w-0">

          {/* 검색창 */}
          <div className="pointer-events-auto flex w-full min-w-0 items-center gap-2 bg-white rounded-2xl shadow-lg px-3 py-2.5 border border-gray-100 max-sm:rounded-xl max-sm:py-2">
            <svg className="w-5 h-5 text-gray-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              ref={inputRef}
              type="text"
              value={searchQuery}
              onChange={e => onSearchChange(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { onSearchSubmit(); setTimeout(() => inputRef.current?.focus(), 0) } }}
              placeholder="장소, 주소 검색"
              className="min-w-0 flex-1 text-sm text-gray-800 placeholder-gray-400 outline-none bg-transparent"
            />
            {searchQuery && (
              <button onClick={onSearchClear} className="text-gray-400 hover:text-gray-600 flex-shrink-0">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
            <button
              type="button"
              onClick={onSearchSubmit}
              className="flex-shrink-0 flex items-center justify-center w-8 h-8 rounded-xl bg-orange-500 hover:bg-orange-600 transition-colors shadow-sm"
              aria-label="검색"
            >
              <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </button>
          </div>

          {/* 카테고리 필 (flex-nowrap → 이 너비가 검색창 너비 결정) */}
          <div className="pointer-events-auto flex max-w-full gap-2 pb-1 max-sm:gap-1">
            {categories.map(cat => (
              <button
                key={cat.id}
                onClick={() => onCategoryChange(cat.id)}
                className={[
                  'flex-shrink-0 flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-medium shadow-sm transition-all duration-200 select-none max-sm:flex-1 max-sm:justify-center max-sm:gap-0.5 max-sm:px-1 max-sm:py-1.5 max-sm:text-[11px]',
                  activeCategory === cat.id
                    ? cat.activeClass + ' shadow-md scale-105'
                    : cat.inactiveClass + ' hover:shadow-md',
                ].join(' ')}
              >
                <span>{cat.emoji}</span>
                <span>{cat.label}</span>
              </button>
            ))}
          </div>

        </div>
      </div>

    </div>
  )
}
