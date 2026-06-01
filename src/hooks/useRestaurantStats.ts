import { useEffect, useState } from 'react'
import { collection, doc, onSnapshot, runTransaction, serverTimestamp } from 'firebase/firestore'
import { db } from '../firebase'
import type { RestaurantActionType, RestaurantStats } from '../types/ranking'

export const emptyStats = (restaurantId: string): RestaurantStats => ({
  id: restaurantId,
  restaurant_id: restaurantId,
  want_count: 0,
  visited_count: 0,
  weekly_rank: null,
  weekly_rank_change: 0,
})

export function normalizeStats(id: string, data: Partial<RestaurantStats> | undefined): RestaurantStats {
  return {
    ...emptyStats(id),
    ...data,
    id,
    restaurant_id: data?.restaurant_id || id,
    want_count: Number(data?.want_count ?? 0),
    visited_count: Number(data?.visited_count ?? 0),
    weekly_rank: data?.weekly_rank == null ? null : Number(data.weekly_rank),
    weekly_rank_change: Number(data?.weekly_rank_change ?? 0),
  }
}

function dayKeyInSeoul() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}

async function sha256(text: string) {
  const buffer = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(buffer)).map(b => b.toString(16).padStart(2, '0')).join('')
}

function localVisitorId() {
  const key = 'map63-visitor-id'
  const saved = localStorage.getItem(key)
  if (saved) return saved
  const next = crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2)
  localStorage.setItem(key, next)
  return next
}

function betaStatsId(restaurantId: string) {
  return 'restaurant_stats__' + restaurantId.replace(/[^a-zA-Z0-9_-]/g, '_')
}

function actionId(restaurantId: string, actionType: RestaurantActionType) {
  const random = crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2)
  return ['restaurant_action', restaurantId, actionType, random].join('__').replace(/[^a-zA-Z0-9_-]/g, '_')
}

async function recordActionInCollection(params: {
  restaurantId: string
  actionType: RestaurantActionType
  statsCollection: 'restaurant_stats' | 'visit_stats'
  actionsCollection: 'restaurant_actions' | 'visit_logs'
}) {
  const actionDay = dayKeyInSeoul()
  const userHash = await sha256([navigator.userAgent, localVisitorId(), 'map63-local-beta'].join('|'))
  const statsId = params.statsCollection === 'visit_stats' ? betaStatsId(params.restaurantId) : params.restaurantId
  const actionRef = doc(db, params.actionsCollection, actionId(params.restaurantId, params.actionType))
  const statsRef = doc(db, params.statsCollection, statsId)

  return runTransaction(db, async tx => {
    const statsSnap = await tx.get(statsRef)
    const current = normalizeStats(params.restaurantId, statsSnap.data() as Partial<RestaurantStats> | undefined)
    const now = serverTimestamp()
    const next = {
      restaurant_id: params.restaurantId,
      want_count: current.want_count + (params.actionType === 'WANT' ? 1 : 0),
      visited_count: current.visited_count + (params.actionType === 'VISITED' ? 1 : 0),
      weekly_rank: current.weekly_rank,
      weekly_rank_change: current.weekly_rank_change,
      created_at: statsSnap.exists() ? current.created_at : now,
      updated_at: now,
    }

    tx.set(actionRef, {
      restaurant_id: params.restaurantId,
      user_hash: userHash,
      action_type: params.actionType,
      action_day: actionDay,
      created_at: now,
    })
    tx.set(statsRef, next, { merge: true })
    return { stats: next }
  })
}

async function recordActionInFirestore(restaurantId: string, actionType: RestaurantActionType) {
  try {
    return await recordActionInCollection({ restaurantId, actionType, statsCollection: 'restaurant_stats', actionsCollection: 'restaurant_actions' })
  } catch {
    return recordActionInCollection({ restaurantId, actionType, statsCollection: 'visit_stats', actionsCollection: 'visit_logs' })
  }
}

export function useRestaurantStats(restaurantId?: string) {
  const [stats, setStats] = useState<RestaurantStats | null>(restaurantId ? emptyStats(restaurantId) : null)
  const [saving, setSaving] = useState<RestaurantActionType | null>(null)
  const [activeActions, setActiveActions] = useState<Record<RestaurantActionType, boolean>>({ WANT: false, VISITED: false })
  const [recordedActions, setRecordedActions] = useState<Record<RestaurantActionType, boolean>>({ WANT: false, VISITED: false })

  useEffect(() => {
    if (!restaurantId) { setStats(null); return }
    setStats(emptyStats(restaurantId))
    setActiveActions({ WANT: false, VISITED: false })
    setRecordedActions({ WANT: false, VISITED: false })
    const unsubOfficial = onSnapshot(doc(db, 'restaurant_stats', restaurantId), snap => {
      if (snap.exists()) setStats(normalizeStats(restaurantId, snap.data() as Partial<RestaurantStats> | undefined))
    }, () => {})
    const unsubBeta = onSnapshot(doc(db, 'visit_stats', betaStatsId(restaurantId)), snap => {
      if (snap.exists()) setStats(normalizeStats(restaurantId, snap.data() as Partial<RestaurantStats> | undefined))
    }, () => {})
    return () => { unsubOfficial(); unsubBeta() }
  }, [restaurantId])

  const act = async (actionType: RestaurantActionType) => {
    if (!restaurantId || saving) return
    const previous = stats
    const wasActive = activeActions[actionType]
    const delta = wasActive ? -1 : 1

    setActiveActions(current => ({ ...current, [actionType]: !current[actionType] }))
    setStats(current => {
      const next = current || emptyStats(restaurantId)
      return {
        ...next,
        want_count: Math.max(0, next.want_count + (actionType === 'WANT' ? delta : 0)),
        visited_count: Math.max(0, next.visited_count + (actionType === 'VISITED' ? delta : 0)),
      }
    })

    if (wasActive || recordedActions[actionType]) return

    setSaving(actionType)
    try {
      const data = await recordActionInFirestore(restaurantId, actionType)
      if (data.stats) setStats(normalizeStats(restaurantId, data.stats))
      setRecordedActions(current => ({ ...current, [actionType]: true }))
    } catch (e) {
      console.warn('restaurant action failed', e)
      if (previous) setStats(previous)
      setActiveActions(current => ({ ...current, [actionType]: false }))
    } finally {
      setSaving(null)
    }
  }

  return { stats, saving, activeActions, act }
}

export function useRestaurantStatsMap() {
  const [statsMap, setStatsMap] = useState<Record<string, RestaurantStats>>({})
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const applyDocs = (docs: Array<{ id: string; data: () => unknown }>, beta: boolean) => {
      setStatsMap(prev => {
        const next = { ...prev }
        docs.forEach(d => {
          if (beta && !d.id.startsWith('restaurant_stats__')) return
          const data = d.data() as Partial<RestaurantStats>
          const restaurantId = String(data.restaurant_id || d.id.replace(/^restaurant_stats__/, ''))
          next[restaurantId] = normalizeStats(restaurantId, data)
        })
        return next
      })
      setLoading(false)
    }
    const unsubOfficial = onSnapshot(collection(db, 'restaurant_stats'), snap => applyDocs(snap.docs, false), () => setLoading(false))
    const unsubBeta = onSnapshot(collection(db, 'visit_stats'), snap => applyDocs(snap.docs, true), () => setLoading(false))
    return () => { unsubOfficial(); unsubBeta() }
  }, [])

  return { statsMap, loading }
}
