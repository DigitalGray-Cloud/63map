export type Category = 'all' | 'restaurant' | 'cafe' | 'convenience' | 'attraction'

export interface Place {
  id: string
  name: string
  category: Exclude<Category, 'all'>
  categoryName: string
  address: string
  roadAddress: string
  phone: string
  placeUrl: string
  lat: number
  lng: number
  distance?: string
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
