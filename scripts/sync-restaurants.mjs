/**
 * 63빌딩 근처 식당 데이터를 카카오 REST API로 수집해서 Firestore에 저장
 * 실행: node scripts/sync-restaurants.mjs
 */

import { initializeApp, cert } from 'firebase-admin/app'
import { getFirestore, FieldValue } from 'firebase-admin/firestore'

const KAKAO_REST_KEY = 'd0c1d211fd2131b5701cfb83f9a90c3e'
const CENTER = { lat: 37.5208, lng: 126.9401 }

const SEARCH_POINTS = [
  { lat: 37.5208, lng: 126.9401 },
  { lat: 37.5240, lng: 126.9401 },
  { lat: 37.5176, lng: 126.9401 },
  { lat: 37.5208, lng: 126.9450 },
  { lat: 37.5208, lng: 126.9352 },
  { lat: 37.5240, lng: 126.9450 },
  { lat: 37.5240, lng: 126.9352 },
  { lat: 37.5176, lng: 126.9450 },
  { lat: 37.5176, lng: 126.9352 },
]

initializeApp({ projectId: 'map63-database' })
const db = getFirestore()

function sleep(ms) { return new Promise(r => setTimeout(r, ms)) }

function calcDistance(lat, lng) {
  const dlat = (lat - CENTER.lat) * 111000
  const dlng = (lng - CENTER.lng) * 88000
  return Math.round(Math.sqrt(dlat * dlat + dlng * dlng))
}

function normalizeMainCategory(categoryName = '') {
  if (categoryName.includes('한식')) return '한식'
  if (categoryName.includes('중식')) return '중식'
  if (categoryName.includes('분식')) return '분식'
  if (categoryName.includes('양식')) return '양식'
  return '기타'
}

function isReachableRestaurant(r) {
  const text = [r.place_name, r.address_name, r.road_address_name].filter(Boolean).join(' ')
  return !r.address_name?.startsWith('서울 동작구') && !text.includes('노량진')
}

async function fetchRestaurants(lat, lng, radius = 500) {
  const results = []
  for (let page = 1; page <= 3; page++) {
    const params = new URLSearchParams({
      category_group_code: 'FD6', x: lng, y: lat, radius, page, size: 15, sort: 'distance'
    })
    const res = await fetch(`https://dapi.kakao.com/v2/local/search/category.json?${params}`, {
      headers: { Authorization: `KakaoAK ${KAKAO_REST_KEY}` }
    })
    const data = await res.json()
    results.push(...data.documents)
    if (data.meta.is_end) break
    await sleep(150)
  }
  return results
}

async async function fetchPhoto(placeId) {
  try {
    const res = await fetch(`https://place.map.kakao.com/${placeId}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120 Safari/537.36',
        Referer: 'https://map.kakao.com/',
      }
    })
    const html = await res.text()
    const image = html.match(/<meta property="og:image" content="([^\"]+)"/)?.[1]
    if (!image || image.includes('staticmap.kakao.com')) return null
    return image.startsWith('//') ? `https:${image}` : image
  } catch { return null }
}

async function main() {
  console.log('🍽️  63빌딩 근처 식당 수집 시작...')
  const seen = new Set()
  const all = []

  for (const pt of SEARCH_POINTS) {
    const results = await fetchRestaurants(pt.lat, pt.lng)
    for (const r of results) {
      if (!isReachableRestaurant(r)) continue
      if (!seen.has(r.id)) { seen.add(r.id); all.push(r) }
    }
    process.stdout.write('.')
    await sleep(300)
  }

  console.log(`\n✅ 총 ${all.length}개 고유 식당 수집됨`)
  console.log('📷 사진 수집 및 Firestore 저장 중...')

  const BATCH = 100
  for (let i = 0; i < all.length; i += BATCH) {
    const batch = db.batch()
    const chunk = all.slice(i, i + BATCH)

    for (const r of chunk) {
      const lat = parseFloat(r.y)
      const lng = parseFloat(r.x)
      const photoUrl = await fetchPhoto(r.id)
      await sleep(80)

      batch.set(db.collection('restaurants').doc(r.id), {
        id: r.id, name: r.place_name, categoryName: r.category_name,
        mainCategory: normalizeMainCategory(r.category_name),
        address: r.address_name, roadAddress: r.road_address_name,
        phone: r.phone, placeUrl: r.place_url, photoUrl,
        lat, lng, distance: calcDistance(lat, lng),
        isCustom: false, updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true })
    }

    await batch.commit()
    console.log(`  배치 ${Math.floor(i / BATCH) + 1} 저장 완료 (${Math.min(i + BATCH, all.length)}/${all.length})`)
  }

  console.log('🎉 완료!')
  process.exit(0)
}

main().catch(e => { console.error(e); process.exit(1) })
