export type Category = 'all' | 'restaurant' | 'cafe' | 'convenience' | 'attraction'

export interface Place {
  id: string
  name: string
  category: Exclude<Category, 'all'>
  rating: number
  reviewCount: number
  reviewTotal: number
  address: string
  jibunAddress: string
  phone: string
  thumbnail: string
  lat: number
  lng: number
}

export interface CategoryConfig {
  id: Category
  label: string
  emoji: string
  activeClass: string
  inactiveClass: string
  markerColor: string
}
