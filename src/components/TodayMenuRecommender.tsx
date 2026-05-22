import { useMemo, useRef, useState } from 'react'
import type { Restaurant } from '../hooks/useRestaurants'

type MainCategory = Restaurant['mainCategory']
type Preference = '전체' | MainCategory

type Props = {
  restaurants: Restaurant[]
  loading: boolean
  onPick: (restaurant: Restaurant) => void
}

const PREFERENCES: Preference[] = ['전체', '한식', '중식', '분식', '양식', '기타']

function pickRandom<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)]
}

export default function TodayMenuRecommender({ restaurants, loading, onPick }: Props) {
  const [open, setOpen] = useState(false)
  const [preference, setPreference] = useState<Preference>('전체')
  const [rollingName, setRollingName] = useState('')
  const [picked, setPicked] = useState<Restaurant | null>(null)
  const [rolling, setRolling] = useState(false)
  const [celebrating, setCelebrating] = useState(false)
  const intervalRef = useRef<number | null>(null)
  const timeoutRef = useRef<number | null>(null)

  const candidates = useMemo(() => {
    if (preference === '전체') return restaurants
    return restaurants.filter(r => r.mainCategory === preference)
  }, [preference, restaurants])

  const counts = useMemo(() => {
    const map = new Map<Preference, number>([['전체', restaurants.length]])
    for (const key of PREFERENCES.slice(1)) {
      map.set(key, restaurants.filter(r => r.mainCategory === key).length)
    }
    return map
  }, [restaurants])

  const clearTimers = () => {
    if (intervalRef.current) window.clearInterval(intervalRef.current)
    if (timeoutRef.current) window.clearTimeout(timeoutRef.current)
    intervalRef.current = null
    timeoutRef.current = null
  }

  const recommend = () => {
    if (loading || candidates.length === 0 || rolling) return
    clearTimers()
    setOpen(true)
    setPicked(null)
    setCelebrating(false)
    setRolling(true)

    let spins = 0
    const maxSpins = 24
    intervalRef.current = window.setInterval(() => {
      const next = pickRandom(candidates)
      setRollingName(next.name)
      spins += 1

      if (spins >= maxSpins) {
        clearTimers()
        const finalPick = pickRandom(candidates)
        setRollingName(finalPick.name)
        setPicked(finalPick)
        setRolling(false)
        setCelebrating(true)
        onPick(finalPick)
        timeoutRef.current = window.setTimeout(() => setCelebrating(false), 1400)
      }
    }, 70)
  }

  return (
    <div className="absolute right-4 top-1/2 -translate-y-1/2 z-30 flex flex-col items-end gap-3 pointer-events-none max-sm:right-3 max-sm:top-auto max-sm:bottom-24 max-sm:translate-y-0">
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        className="pointer-events-auto flex min-h-14 w-28 items-center justify-center gap-2 rounded-full bg-orange-500 px-4 py-2 text-white shadow-xl shadow-orange-500/30 ring-4 ring-white/80 transition hover:bg-orange-600 active:scale-95 max-sm:w-32"
        aria-label="오늘의 식당 추천"
        title="오늘의 식당 추천"
      >
        <svg className="h-5 w-5 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 3v12" />
          <path d="M10 3v12" />
          <path d="M6 8h4" />
          <path d="M18 3v18" />
          <path d="M14 7a4 4 0 0 1 4-4" />
        </svg>
        <span className="text-sm font-black leading-4">오늘 식당추천</span>
      </button>

      {open && (
        <section className="pointer-events-auto relative w-80 overflow-hidden rounded-2xl border border-orange-100 bg-white shadow-2xl max-sm:w-[calc(100vw-1.5rem)]">
          {celebrating && (
            <div className="menu-confetti" aria-hidden="true">
              {Array.from({ length: 18 }, (_, i) => <span key={i} />)}
            </div>
          )}

          <div className="border-b border-gray-100 px-4 py-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-orange-500">63빌딩 근처 DB 기준</p>
                <h2 className="text-base font-bold text-gray-950">오늘의 식당 추천</h2>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="flex h-7 w-7 items-center justify-center rounded-full text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
                aria-label="추천 패널 닫기"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="M6 6l12 12" />
                  <path d="M18 6L6 18" />
                </svg>
              </button>
            </div>
          </div>

          <div className="space-y-4 px-4 py-4">
            <div className="grid grid-cols-3 gap-2">
              {PREFERENCES.map(item => {
                const active = preference === item
                const count = counts.get(item) ?? 0
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => { setPreference(item); setPicked(null); setRollingName('') }}
                    disabled={item !== '전체' && count === 0}
                    className={[
                      'min-h-12 rounded-xl border px-2 py-2 text-center transition disabled:cursor-not-allowed disabled:opacity-40',
                      active ? 'border-orange-500 bg-orange-500 text-white shadow-md' : 'border-gray-200 bg-white text-gray-700 hover:border-orange-200 hover:bg-orange-50',
                    ].join(' ')}
                  >
                    <span className="block text-sm font-bold leading-4">{item}</span>
                    <span className={active ? 'block text-[11px] text-orange-50' : 'block text-[11px] text-gray-400'}>{count}곳</span>
                  </button>
                )
              })}
            </div>

            <div className="min-h-32 rounded-2xl border border-gray-100 bg-gray-50 px-4 py-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-gray-500">추천 결과</span>
                <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-gray-500 shadow-sm">{candidates.length}곳 후보</span>
              </div>

              <div className="mt-3 flex min-h-16 items-center justify-center text-center">
                {loading ? (
                  <span className="text-sm text-gray-500">식당 정보를 불러오는 중입니다</span>
                ) : candidates.length === 0 ? (
                  <span className="text-sm text-gray-500">선택한 분류에 후보가 없습니다</span>
                ) : rolling ? (
                  <strong className="line-clamp-2 text-xl font-black text-orange-500">{rollingName}</strong>
                ) : picked ? (
                  <div className="min-w-0">
                    <strong className="block truncate text-xl font-black text-gray-950">{picked.name}</strong>
                    <span className="mt-1 block text-xs text-gray-500">{picked.mainCategory} · {picked.categoryName.split(' > ').pop()}</span>
                  </div>
                ) : (
                  <span className="text-sm text-gray-500">선호 분류를 고르고 추천을 눌러주세요</span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={recommend}
              disabled={loading || candidates.length === 0 || rolling}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gray-950 px-4 text-sm font-bold text-white shadow-lg transition hover:bg-gray-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-gray-300"
            >
              {rolling ? '고르는 중...' : picked ? '다시 추천' : '추천 시작'}
            </button>
          </div>
        </section>
      )}
    </div>
  )
}
