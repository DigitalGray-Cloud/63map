import { useEffect, useState } from 'react'
import {
  addDoc,
  collection,
  doc,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore'
import { db } from '../firebase'

// visit_stats/{YYYY-MM-DD}: { count: number, date: string }
// visit_logs/{auto-id}: { date, sequence, startedAt }
export function useVisitLogger() {
  const [todayCount, setTodayCount] = useState<number | null>(null)

  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10)
    const statsRef = doc(db, 'visit_stats', today)

    runTransaction(db, async tx => {
      const snap = await tx.get(statsRef)
      const current = snap.exists() ? ((snap.data().count as number) || 0) : 0
      const next = current + 1
      tx.set(statsRef, { count: next, date: today }, { merge: true })
      return next
    })
      .then(count => {
        setTodayCount(count)
        return addDoc(collection(db, 'visit_logs'), {
          date: today,
          sequence: count,
          startedAt: serverTimestamp(),
        })
      })
      .catch(console.error)
  }, [])

  return { todayCount }
}
