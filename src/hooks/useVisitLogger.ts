import { useEffect, useState } from 'react'
import {
  addDoc,
  collection,
  doc,
  increment,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore'
import { db } from '../firebase'

// visit_stats/{YYYY-MM-DD}: { count: number, date: string }
// visit_logs/{auto-id}: { date, sequence, startedAt }
export function useVisitLogger() {
  const [todayCount, setTodayCount] = useState<number | null>(null)

  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10)
    const statsRef = doc(db, 'visit_stats', today)

    // 방문 카운트 증가 (백그라운드)
    setDoc(statsRef, { count: increment(1), date: today }, { merge: true })
      .then(async () => {
        const { getDoc } = await import('firebase/firestore')
        const snap = await getDoc(statsRef)
        const count = (snap.data()?.count as number) ?? 1
        return addDoc(collection(db, 'visit_logs'), {
          date: today,
          sequence: count,
          startedAt: serverTimestamp(),
        })
      })
      .catch(console.error)

    // 실시간 구독으로 캐시에서 즉시 표시
    const unsub = onSnapshot(statsRef, snap => {
      const count = snap.data()?.count as number | undefined
      if (count !== undefined) setTodayCount(count)
    })

    return unsub
  }, [])

  return { todayCount }
}
