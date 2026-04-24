import type { CategoryConfig } from '../types'

export const categories: CategoryConfig[] = [
  {
    id: 'all',
    label: '전체',
    emoji: '🗺️',
    activeClass: 'bg-gray-800 text-white',
    inactiveClass: 'bg-white text-gray-700 border border-gray-200',
    markerColor: '#6B7280',
  },
  {
    id: 'restaurant',
    label: '맛집',
    emoji: '🍽️',
    activeClass: 'bg-orange-500 text-white',
    inactiveClass: 'bg-white text-orange-500 border border-orange-200',
    markerColor: '#F97316',
  },
  {
    id: 'cafe',
    label: '카페',
    emoji: '☕',
    activeClass: 'bg-green-500 text-white',
    inactiveClass: 'bg-white text-green-600 border border-green-200',
    markerColor: '#22C55E',
  },
  {
    id: 'convenience',
    label: '편의시설',
    emoji: '🏪',
    activeClass: 'bg-blue-500 text-white',
    inactiveClass: 'bg-white text-blue-600 border border-blue-200',
    markerColor: '#3B82F6',
  },
  {
    id: 'attraction',
    label: '관광명소',
    emoji: '🏛️',
    activeClass: 'bg-purple-500 text-white',
    inactiveClass: 'bg-white text-purple-600 border border-purple-200',
    markerColor: '#A855F7',
  },
]
