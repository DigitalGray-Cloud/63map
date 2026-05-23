import { useEffect, useState } from 'react'
import {
  addDoc,
  collection,
  doc,
  getDoc,
  increment,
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

    setDoc(statsRef, { count: increment(1), date: today }, { merge: true })
      .then(() => getDoc(statsRef))
      .then(snap => {
        const count = (snap.data()?.count as number) ?? 1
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
