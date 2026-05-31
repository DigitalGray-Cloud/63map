import type { RankedRestaurant } from '../types/ranking'
import { changeLabel } from '../utils/ranking'

type Props = {
  item: RankedRestaurant
  rank: number
  onSelect?: () => void
  compact?: boolean
}

export default function RankingListItem({ item, rank, onSelect, compact = false }: Props) {
  const change = item.stats.weekly_rank_change
  const nameClass = compact
    ? 'text-sm font-black leading-4 text-gray-950 whitespace-normal break-keep'
    : 'text-sm font-black leading-5 text-gray-950 whitespace-normal break-keep'
  const rootClass = compact
    ? 'w-full rounded-xl bg-white px-2.5 py-2 text-left shadow-sm transition hover:bg-orange-50'
    : 'w-full rounded-2xl border border-gray-100 bg-white p-3 text-left shadow-sm transition hover:border-orange-200 hover:bg-orange-50'

  const body = (
    <div className={compact ? 'grid grid-cols-[2.25rem_1fr] gap-2' : 'grid grid-cols-[2.25rem_1fr_auto] items-center gap-3'}>
      <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-gray-950 text-sm font-black text-white">{rank}</div>
      <div className="min-w-0">
        <div className="flex min-w-0 items-start gap-1.5">
          <h3 className={nameClass}>{item.restaurant.name}</h3>
          <span className="mt-0.5 flex-shrink-0 rounded-full bg-orange-100 px-1.5 py-0.5 text-[10px] font-bold text-orange-600">{item.restaurant.mainCategory}</span>
        </div>
        <p className="mt-0.5 text-[11px] text-gray-500 whitespace-normal break-keep">{item.restaurant.categoryName.split(' > ').pop()} · {item.restaurant.distance}m</p>
      </div>
      <div className={compact ? 'col-span-2 grid grid-cols-3 gap-1 text-center' : 'grid grid-cols-3 gap-1 text-center'}>
        <span className="rounded-lg bg-orange-50 px-1.5 py-1 text-[10px] font-bold text-orange-600">❤️ {item.stats.want_count}</span>
        <span className="rounded-lg bg-green-50 px-1.5 py-1 text-[10px] font-bold text-green-600">🍚 {item.stats.visited_count}</span>
        <span className={change > 0 ? 'rounded-lg bg-red-50 px-1.5 py-1 text-[10px] font-bold text-red-500' : change < 0 ? 'rounded-lg bg-blue-50 px-1.5 py-1 text-[10px] font-bold text-blue-500' : 'rounded-lg bg-gray-50 px-1.5 py-1 text-[10px] font-bold text-gray-500'}>{changeLabel(change)}</span>
      </div>
    </div>
  )

  if (!onSelect) return <div className={rootClass}>{body}</div>

  return (
    <button type="button" onClick={onSelect} className={rootClass}>
      {body}
    </button>
  )
}
