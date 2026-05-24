import { useEffect, useState, type ReactNode } from 'react'
import { collection, onSnapshot, orderBy, query, where, type Timestamp } from 'firebase/firestore'
import { db } from '../firebase'

// Firestore collection: today_items
// Fields: sequence(number), title(string), content(string), active(boolean), date?(string YYYY-MM-DD)
type TodayItem = {
  id: string
  sequence: number
  title: string
  content: string
  active: boolean
  date?: string
  createdAt?: Timestamp
}

interface Props {
  visitCount?: number | null
  rightSlot?: ReactNode
}

export default function TodayBoard({ visitCount, rightSlot }: Props) {
  const [items, setItems] = useState<TodayItem[]>([])

  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10)
    const q = query(
      collection(db, 'today_items'),
      where('active', '==', true),
      orderBy('sequence', 'asc'),
    )
    return onSnapshot(q, snap => {
      const all = snap.docs.map(d => ({ id: d.id, ...d.data() } as TodayItem))
      setItems(all.filter(item => !item.date || item.date === today))
    })
  }, [])

  return (
    <div className="absolute right-4 top-3 z-30 flex items-center gap-2 pointer-events-auto max-sm:right-3">
      <span className="flex items-center gap-1.5 rounded-full bg-amber-500 px-4 py-2 text-white shadow-lg shadow-amber-500/25 ring-4 ring-white/80 h-10 select-none">
        <span className="text-sm" aria-hidden="true">📋</span>
        <span className="whitespace-nowrap text-sm font-black">TODAY</span>
        <span className="ml-0.5 text-sm font-black">{visitCount ?? items.length}</span>
      </span>
      {rightSlot}
    </div>
  )
}
