import { useState, useEffect } from 'react'
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore'
import { db } from '../firebase'

export interface Restaurant {
  id: string
  name: string
  categoryName: string
  mainCategory: '한식' | '중식' | '분식' | '양식' | '기타'
  address: string
  roadAddress: string
  phone: string
  placeUrl: string
  photoUrl: string | null
  lat: number
  lng: number
  distance: number
  isCustom: boolean
}

export function useRestaurants() {
  const [restaurants, setRestaurants] = useState<Restaurant[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const q = query(collection(db, 'restaurants'), orderBy('distance', 'asc'))
    const unsub = onSnapshot(q, snap => {
      setRestaurants(snap.docs.map(doc => doc.data() as Restaurant))
      setLoading(false)
    }, () => setLoading(false))
    return unsub
  }, [])

  return { restaurants, loading }
}
