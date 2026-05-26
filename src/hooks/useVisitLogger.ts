import { useEffect, useState } from 'react'

const TRACK_VISIT_URL = 'https://asia-northeast3-map63-database.cloudfunctions.net/trackVisit'
const pageVisitId = typeof crypto !== 'undefined' && 'randomUUID' in crypto
  ? crypto.randomUUID()
  : String(Date.now()) + '-' + Math.random().toString(36).slice(2)

type TrackVisitResponse = {
  count: number
  date: string
  sequence: number
}

export function useVisitLogger() {
  const [todayCount, setTodayCount] = useState<number | null>(null)

  useEffect(() => {
    const controller = new AbortController()

    fetch(TRACK_VISIT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId: pageVisitId }),
      signal: controller.signal,
    })
      .then(async res => {
        if (!res.ok) throw new Error('trackVisit failed: ' + res.status)
        return res.json() as Promise<TrackVisitResponse>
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
