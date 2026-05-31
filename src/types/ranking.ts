import type { Restaurant } from '../hooks/usePlaces'

export type RestaurantActionType = 'WANT' | 'VISITED'

export type RestaurantStats = {
  id: string
  restaurant_id: string
  want_count: number
  visited_count: number
  weekly_rank: number | null
  weekly_rank_change: number
  created_at?: unknown
  updated_at?: unknown
}

export type RankedRestaurant = {
  restaurant: Restaurant
  stats: RestaurantStats
  score: number
}
