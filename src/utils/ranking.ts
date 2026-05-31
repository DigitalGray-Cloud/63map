import type { Restaurant } from '../hooks/usePlaces'
import type { RankedRestaurant, RestaurantStats } from '../types/ranking'
import { emptyStats } from '../hooks/useRestaurantStats'

export function rankingScore(stats: RestaurantStats) {
  return stats.want_count + stats.visited_count * 3
}

export function rankRestaurants(restaurants: Restaurant[], statsMap: Record<string, RestaurantStats>): RankedRestaurant[] {
  return restaurants
    .map(restaurant => {
      const stats = statsMap[restaurant.id] || emptyStats(restaurant.id)
      return { restaurant, stats, score: rankingScore(stats) }
    })
    .sort((a, b) => b.score - a.score || b.stats.visited_count - a.stats.visited_count || b.stats.want_count - a.stats.want_count || a.restaurant.distance - b.restaurant.distance)
}

export function changeLabel(value: number) {
  if (value > 0) return '+' + value
  if (value < 0) return String(value)
  return '변동없음'
}
