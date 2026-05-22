import { useState, useEffect } from 'react'
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore'
import { db } from '../firebase'
import type { Category } from '../types'

export type PlaceType = Exclude<Category, 'all'>
export type MainCategory = '한식' | '중식' | '분식' | '양식' | '기타'

export interface Place {
  id: string
  kakaoId: string
  name: string
  placeType: PlaceType
  categoryName: string
  mainCategory?: MainCategory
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

export type Restaurant = Place & { placeType: 'restaurant'; mainCategory: MainCategory }

export function usePlaces() {
  const [places, setPlaces] = useState<Place[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const q = query(collection(db, 'places'), orderBy('distance', 'asc'))
    const unsub = onSnapshot(q, snap => {
      setPlaces(snap.docs.map(doc => doc.data() as Place))
      setLoading(false)
    }, () => setLoading(false))
    return unsub
  }, [])

  return { places, loading }
}
