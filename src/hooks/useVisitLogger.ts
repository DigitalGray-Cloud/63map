import { useEffect, useRef, useState } from 'react'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

function todayInSeoul() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

function createVisitId() {
  const randomPart = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2)
  return String(Date.now()) + '-' + randomPart
}

type VisitResult = { count: number; date: string; sequence: number; duplicate?: boolean }

async function trackVisitViaSupabase(visitId: string): Promise<VisitResult> {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new Error('Supabase environment variables are not configured')
  }

  const res = await fetch(SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/rpc/track_visit', {
    method: 'POST',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: 'Bearer ' + SUPABASE_ANON_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      p_date: todayInSeoul(),
      p_request_id: visitId,
      p_user_agent: navigator.userAgent.slice(0, 300),
    }),
  })

  if (!res.ok) throw new Error('Supabase track_visit failed: ' + res.status + ' ' + await res.text())
  const rows = await res.json() as VisitResult[]
  const result = rows[0]
  if (!result) throw new Error('Supabase track_visit returned empty result')
  return result
}

export function useVisitLogger() {
  const [todayCount, setTodayCount] = useState<number | null>(null)
  const visitIdRef = useRef(createVisitId())
  const visitPromiseRef = useRef<Promise<VisitResult> | null>(null)

  useEffect(() => {
    let active = true

    if (!visitPromiseRef.current) {
      visitPromiseRef.current = trackVisitViaSupabase(visitIdRef.current)
    }

    visitPromiseRef.current
      .then(data => {
        if (active) setTodayCount(data.count)
      })
      .catch(error => {
        console.error(error)
        if (active) setTodayCount(0)
      })

    return () => { active = false }
  }, [])

  return { todayCount }
}
