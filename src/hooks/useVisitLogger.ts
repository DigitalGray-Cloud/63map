import { useEffect, useState } from 'react'
import { doc, runTransaction, serverTimestamp } from 'firebase/firestore'
import { db } from '../firebase'

const TRACK_VISIT_URL = 'https://asia-northeast3-map63-database.cloudfunctions.net/trackVisit'
const pageVisitId = typeof crypto !== 'undefined' && 'randomUUID' in crypto
  ? crypto.randomUUID()
  : String(Date.now()) + '-' + Math.random().toString(36).slice(2)

type TrackVisitResponse = {
  count: number
  date: string
  sequence: number
}

function todayInSeoul() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

async function trackVisitViaApi(signal: AbortSignal) {
  const res = await fetch(TRACK_VISIT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requestId: pageVisitId }),
    signal,
  })
  if (!res.ok) throw new Error('trackVisit failed: ' + res.status)
  return res.json() as Promise<TrackVisitResponse>
}

async function trackVisitViaFirestore() {
  const date = todayInSeoul()
  const statsRef = doc(db, 'visit_stats', date)
  const logRef = doc(db, 'visit_logs', pageVisitId)

  return runTransaction(db, async tx => {
    const existingLog = await tx.get(logRef)
    if (existingLog.exists()) {
      const data = existingLog.data()
      const sequence = (data.sequence as number | undefined) ?? 0
      return { count: (data.count as number | undefined) ?? sequence, date, sequence }
    }

    const snap = await tx.get(statsRef)
    const current = snap.exists() ? ((snap.data().count as number) || 0) : 0
    const next = current + 1
    tx.set(statsRef, { count: next, date, updatedAt: serverTimestamp() }, { merge: true })
    tx.set(logRef, { count: next, date, sequence: next, createdAt: serverTimestamp() })
    return { count: next, date, sequence: next }
  })
}

export function useVisitLogger() {
  const [todayCount, setTodayCount] = useState<number | null>(null)

  useEffect(() => {
    const controller = new AbortController()

    trackVisitViaApi(controller.signal)
      .catch(error => {
        if (error instanceof DOMException && error.name === 'AbortError') throw error
        return trackVisitViaFirestore()
      })
      .then(data => setTodayCount(data.count))
      .catch(error => {
        if (error instanceof DOMException && error.name === 'AbortError') return
        console.error(error)
      })

    return () => controller.abort()
  }, [])

  return { todayCount }
}
