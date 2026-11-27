import { useState } from 'react'
import type { Restaurant } from '../hooks/usePlaces'
import { useRestaurantStatsMap } from '../hooks/useRestaurantStats'
import RankingListItem from './RankingListItem'
import { rankRestaurants } from '../utils/ranking'

type Props = {
  restaurants: Restaurant[]
  onSelect: (restaurant: Restaurant) => void
  mobileInline?: boolean
}

export default function MainRankingWidgets({ restaurants, onSelect, mobileInline = false }: Props) {
  const { statsMap } = useRestaurantStatsMap()
  const [open, setOpen] = useState(true)
  const popular = rankRestaurants(restaurants, statsMap).slice(0, 10)

  return (
    <section className={mobileInline ? 'relative z-0 flex w-full flex-col gap-2 pointer-events-auto' : 'absolute left-4 top-32 z-30 w-80 pointer-events-auto max-sm:hidden'}>
      {!open && !mobileInline && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex min-h-12 w-40 items-center justify-center gap-2 rounded-full bg-gray-950 px-4 py-2 text-white shadow-xl ring-4 ring-white/80 transition hover:bg-gray-800 active:scale-95"
          aria-label="오늘 인기맛집 랭킹 열기"
        >
          <span className="text-sm" aria-hidden="true">🔥</span>
          <span className="whitespace-nowrap text-sm font-black">인기맛집 TOP10</span>
        </button>
      )}

      {(open || mobileInline) && (
        <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white/95 shadow-xl backdrop-blur">
          <div className="flex items-center justify-between border-b border-gray-100 px-3 py-2">
            <h2 className="rounded-md bg-orange-100 px-2 py-1 text-sm font-black text-orange-700 ring-1 ring-orange-200">오늘 인기맛집 TOP10</h2>
            <div className="flex items-center gap-1.5">
              <a href="/map/ranking" className="rounded-full bg-gray-950 px-2.5 py-1 text-[10px] font-black text-white">TOP10</a>
              {!mobileInline && (
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="flex h-6 w-6 items-center justify-center rounded-full bg-gray-100 text-gray-500 transition hover:bg-gray-200"
                  aria-label="오늘 인기맛집 랭킹 접기"
                >
                  <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                    <path d="M6 6l12 12" /><path d="M18 6L6 18" />
                  </svg>
                </button>
              )}
            </div>
          </div>
          <div className="max-h-[58dvh] overflow-y-auto p-2">
            <div className="grid gap-1.5">
              {popular.map((item, index) => (
                <RankingListItem key={item.restaurant.id} item={item} rank={index + 1} compact onSelect={() => onSelect(item.restaurant)} />
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
