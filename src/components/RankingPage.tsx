import type { Restaurant } from '../hooks/usePlaces'
import { useRestaurantStatsMap } from '../hooks/useRestaurantStats'
import RankingListItem from './RankingListItem'
import { rankRestaurants } from '../utils/ranking'

type Props = {
  restaurants: Restaurant[]
  loading: boolean
  onSelect: (restaurant: Restaurant) => void
}

export default function RankingPage({ restaurants, loading, onSelect }: Props) {
  const { statsMap, loading: statsLoading } = useRestaurantStatsMap()
  const ranked = rankRestaurants(restaurants, statsMap).slice(0, 10)

  return (
    <div className="min-h-dvh bg-gray-50">
      <header className="sticky top-0 z-20 border-b border-orange-200 bg-orange-500 px-4 py-3 text-white shadow-sm">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
          <a href="/map/" className="rounded-full bg-white/20 px-3 py-1.5 text-xs font-black ring-1 ring-white/30">지도</a>
          <h1 className="text-base font-black">이번주 인기맛집 TOP10</h1>
          <a href="/map/admin/stats" className="rounded-full bg-white/20 px-3 py-1.5 text-xs font-black ring-1 ring-white/30">관리</a>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-3 py-3">
        {(loading || statsLoading) && <div className="rounded-2xl bg-white p-5 text-center text-sm font-bold text-gray-500 shadow-sm">랭킹 불러오는 중...</div>}
        {!loading && !statsLoading && ranked.length === 0 && <div className="rounded-2xl bg-white p-5 text-center text-sm font-bold text-gray-500 shadow-sm">랭킹 데이터가 없습니다</div>}
        <div className="grid gap-2">
          {ranked.map((item, index) => (
            <RankingListItem key={item.restaurant.id} item={item} rank={index + 1} onSelect={() => onSelect(item.restaurant)} />
          ))}
        </div>
      </main>
    </div>
  )
}
