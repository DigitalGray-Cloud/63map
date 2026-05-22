export type Category = 'all' | 'restaurant' | 'cafe' | 'convenience' | 'attraction'

export type PlaceType = Exclude<Category, 'all'>

export interface Place {
  id: string
  kakaoId: string
  name: string
  placeType: PlaceType
  categoryName: string
  mainCategory?: '한식' | '중식' | '분식' | '양식' | '기타'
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

export interface CategoryConfig {
  id: Category
  label: string
  emoji: string
  activeClass: string
  inactiveClass: string
  markerColor: string
  kakaoCode: string
}
