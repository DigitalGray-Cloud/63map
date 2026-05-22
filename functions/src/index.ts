import * as admin from 'firebase-admin'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import { onRequest } from 'firebase-functions/v2/https'
import axios from 'axios'

admin.initializeApp()
const db = admin.firestore()

// 63빌딩 중심 좌표 및 주변 그리드 포인트 (약 400m 간격)
const SEARCH_POINTS = [
  { lat: 37.5208, lng: 126.9401 }, // 63빌딩 중심
  { lat: 37.5240, lng: 126.9401 }, // 북
  { lat: 37.5176, lng: 126.9401 }, // 남
  { lat: 37.5208, lng: 126.9450 }, // 동
  { lat: 37.5208, lng: 126.9352 }, // 서
  { lat: 37.5240, lng: 126.9450 }, // 북동
  { lat: 37.5240, lng: 126.9352 }, // 북서
  { lat: 37.5176, lng: 126.9450 }, // 남동
  { lat: 37.5176, lng: 126.9352 }, // 남서
]

const CENTER = { lat: 37.5208, lng: 126.9401 }

interface KakaoPlace {
  id: string
  place_name: string
  category_name: string
  phone: string
  address_name: string
  road_address_name: string
  x: string
  y: string
  place_url: string
  distance?: string
}

function calcDistance(lat: number, lng: number): number {
  const dlat = (lat - CENTER.lat) * 111000
  const dlng = (lng - CENTER.lng) * 88000
  return Math.round(Math.sqrt(dlat * dlat + dlng * dlng))
}

function normalizeMainCategory(categoryName = ''): '한식' | '중식' | '분식' | '양식' | '기타' {
  if (categoryName.includes('한식')) return '한식'
  if (categoryName.includes('중식')) return '중식'
  if (categoryName.includes('분식')) return '분식'
  if (categoryName.includes('양식')) return '양식'
  return '기타'
}

function isReachableRestaurant(r: KakaoPlace): boolean {
  const text = [r.place_name, r.address_name, r.road_address_name].filter(Boolean).join(' ')
  return !r.address_name?.startsWith('서울 동작구') && !text.includes('노량진')
}

async function fetchPagedRestaurants(lat: number, lng: number, radius = 500): Promise<KakaoPlace[]> {
  const REST_KEY = process.env.KAKAO_REST_KEY ?? ''
  const results: KakaoPlace[] = []

  for (let page = 1; page <= 3; page++) {
    try {
      const res = await axios.get('https://dapi.kakao.com/v2/local/search/category.json', {
        params: { category_group_code: 'FD6', x: lng, y: lat, radius, page, size: 15, sort: 'distance' },
        headers: { Authorization: `KakaoAK ${REST_KEY}` },
        timeout: 8000,
      })
      results.push(...(res.data.documents as KakaoPlace[]))
      if (res.data.meta.is_end) break
    } catch (e) {
      console.error(`fetchPagedRestaurants error page=${page}`, e)
      break
    }
    await sleep(200)
  }
  return results
}

async function fetchPlacePhoto(placeId: string): Promise<string | null> {
  try {
    const res = await axios.get(`https://place.map.kakao.com/${placeId}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
        'Referer': 'https://map.kakao.com/',
      },
      timeout: 6000,
      responseType: 'text',
    })
    const html = String(res.data)
    const image = html.match(/<meta property="og:image" content="([^\"]+)"/)?.[1]
    if (!image || image.includes('staticmap.kakao.com')) return null
    return image.startsWith('//') ? `https:${image}` : image
  } catch {
    return null
  }
}

function sleep(ms: number) { return new Promise(r => setTimeout(r, ms)) }

async function syncAllRestaurants(): Promise<number> {
  const REST_KEY = process.env.KAKAO_REST_KEY ?? ''
  if (!REST_KEY) throw new Error('KAKAO_REST_KEY secret not configured')

  // 각 그리드 포인트에서 식당 수집 후 중복 제거
  const seen = new Set<string>()
  const all: KakaoPlace[] = []

  for (const pt of SEARCH_POINTS) {
    const results = await fetchPagedRestaurants(pt.lat, pt.lng)
    for (const r of results) {
      if (!isReachableRestaurant(r)) continue
      if (!seen.has(r.id)) {
        seen.add(r.id)
        all.push(r)
      }
    }
    await sleep(300)
  }

  console.log(`[63map] 총 ${all.length}개 고유 식당 수집`)

  // Firestore에 저장 (100개씩 배치)
  const BATCH = 100
  for (let i = 0; i < all.length; i += BATCH) {
    const batch = db.batch()
    const chunk = all.slice(i, i + BATCH)

    for (const r of chunk) {
      const lat = parseFloat(r.y)
      const lng = parseFloat(r.x)
      const photoUrl = await fetchPlacePhoto(r.id)
      await sleep(80)

      batch.set(
        db.collection('restaurants').doc(r.id),
        {
          id: r.id,
          name: r.place_name,
          categoryName: r.category_name,
          mainCategory: normalizeMainCategory(r.category_name),
          address: r.address_name,
          roadAddress: r.road_address_name,
          phone: r.phone,
          placeUrl: r.place_url,
          photoUrl,
          lat,
          lng,
          distance: calcDistance(lat, lng),
          isCustom: false,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true },
      )
    }

    await batch.commit()
    console.log(`[63map] batch ${Math.floor(i / BATCH) + 1} committed`)
  }

  return all.length
}

// 매일 새벽 3시 (KST) 자동 실행
export const scheduledSync = onSchedule(
  { schedule: '0 18 * * *', timeZone: 'UTC', secrets: ['KAKAO_REST_KEY'], region: 'asia-northeast3' },
  async () => { await syncAllRestaurants() },
)

// 수동 트리거 (초기 데이터 로드 및 강제 갱신)
export const manualSync = onRequest(
  { secrets: ['KAKAO_REST_KEY'], region: 'asia-northeast3', cors: true },
  async (req, res) => {
    if (req.method !== 'POST') { res.status(405).send('Method Not Allowed'); return }
    try {
      const count = await syncAllRestaurants()
      res.json({ success: true, count })
    } catch (e) {
      console.error(e)
      res.status(500).json({ success: false, error: String(e) })
    }
  },
)
