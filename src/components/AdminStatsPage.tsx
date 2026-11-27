import type { Restaurant } from '../hooks/usePlaces'
import { useRestaurantStatsMap } from '../hooks/useRestaurantStats'
import { rankRestaurants } from '../utils/ranking'

type Props = {
  restaurants: Restaurant[]
  loading: boolean
}

export default function AdminStatsPage({ restaurants, loading }: Props) {
  const { statsMap, loading: statsLoading } = useRestaurantStatsMap()
  const ranked = rankRestaurants(restaurants, statsMap)
  const totals = ranked.reduce((acc, item) => ({ want: acc.want + item.stats.want_count, visited: acc.visited + item.stats.visited_count, score: acc.score + item.score }), { want: 0, visited: 0, score: 0 })

  return (
    <div className="min-h-dvh bg-gray-50">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white px-4 py-3 shadow-sm">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <h1 className="text-base font-black text-gray-950">관리자 통계</h1>
          <div className="flex gap-2">
            <a href="/map/ranking" className="rounded-full bg-orange-500 px-3 py-1.5 text-xs font-black text-white">랭킹</a>
            <a href="/map/" className="rounded-full bg-gray-950 px-3 py-1.5 text-xs font-black text-white">지도</a>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-3 py-3">
        <div className="mb-3 grid grid-cols-3 gap-2">
          <div className="rounded-2xl bg-white p-3 shadow-sm"><p className="text-[11px] font-bold text-gray-500">먹고싶어요</p><p className="text-xl font-black text-orange-500">{totals.want}</p></div>
          <div className="rounded-2xl bg-white p-3 shadow-sm"><p className="text-[11px] font-bold text-gray-500">먹고왔어요</p><p className="text-xl font-black text-green-600">{totals.visited}</p></div>
          <div className="rounded-2xl bg-white p-3 shadow-sm"><p className="text-[11px] font-bold text-gray-500">가중 점수</p><p className="text-xl font-black text-gray-950">{totals.score}</p></div>
        </div>
        {(loading || statsLoading) ? <div className="rounded-2xl bg-white p-5 text-center text-sm font-bold text-gray-500 shadow-sm">통계 불러오는 중...</div> : (
          <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
            <div className="grid grid-cols-[3rem_1fr_4rem_4rem_4rem_4rem] gap-2 border-b border-gray-100 px-3 py-2 text-[11px] font-black text-gray-500 max-sm:grid-cols-[2.5rem_1fr_3.5rem_3.5rem]">
              <span>순위</span><span>식당명</span><span>WANT</span><span>VISIT</span><span className="max-sm:hidden">변동</span><span className="max-sm:hidden">점수</span>
            </div>
            {ranked.map((item, index) => (
              <div key={item.restaurant.id} className="grid grid-cols-[3rem_1fr_4rem_4rem_4rem_4rem] gap-2 border-b border-gray-50 px-3 py-2 text-xs last:border-0 max-sm:grid-cols-[2.5rem_1fr_3.5rem_3.5rem]">
                <span className="font-black text-gray-950">{index + 1}</span>
                <span className="truncate font-bold text-gray-800">{item.restaurant.name}</span>
                <span className="font-bold text-orange-500">{item.stats.want_count}</span>
                <span className="font-bold text-green-600">{item.stats.visited_count}</span>
                <span className="font-bold text-gray-600 max-sm:hidden">{item.stats.weekly_rank_change}</span>
                <span className="font-bold text-gray-950 max-sm:hidden">{item.score}</span>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  )
}
