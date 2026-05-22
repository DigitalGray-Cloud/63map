/**
 * 63빌딩 근처 장소 데이터를 카카오 REST API로 수집해서 Firestore places에 저장합니다.
 * 실행: node scripts/sync-places.mjs
 */

import { initializeApp } from 'firebase-admin/app'
import { getFirestore, FieldValue } from 'firebase-admin/firestore'

const KAKAO_REST_KEY = 'd0c1d211fd2131b5701cfb83f9a90c3e'
const CENTER = { lat: 37.5208, lng: 126.9401 }

const PLACE_TYPES = [
  { placeType: 'restaurant', label: '맛집', kakaoCode: 'FD6' },
  { placeType: 'cafe', label: '카페', kakaoCode: 'CE7' },
  { placeType: 'convenience', label: '편의시설', kakaoCode: 'CS2' },
  { placeType: 'attraction', label: '관광명소', kakaoCode: 'AT4' },
]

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

function sleep(ms) { return new Promise(resolve => setTimeout(resolve, ms)) }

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

function isExcludedSnackShop(place) {
  return place.category_name?.includes('떡,한과') || place.place_name?.includes('떡집')
}

function isReachablePlace(place) {
  const text = [place.place_name, place.address_name, place.road_address_name].filter(Boolean).join(' ')
  return !isExcludedSnackShop(place) && !place.address_name?.startsWith('서울 동작구') && !text.includes('노량진')
}

async function fetchPlaces(type, lat, lng, radius = 500) {
  const results = []
  for (let page = 1; page <= 3; page++) {
    const params = new URLSearchParams({
      category_group_code: type.kakaoCode,
      x: lng,
      y: lat,
      radius,
      page,
      size: 15,
      sort: 'distance',
    })
    const res = await fetch(`https://dapi.kakao.com/v2/local/search/category.json?${params}`, {
      headers: { Authorization: `KakaoAK ${KAKAO_REST_KEY}` },
    })
    const data = await res.json()
    results.push(...(data.documents ?? []))
    if (data.meta?.is_end) break
    await sleep(150)
  }
  return results
}

async function fetchPhoto(placeId) {
  try {
    const res = await fetch(`https://place.map.kakao.com/${placeId}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120 Safari/537.36',
        Referer: 'https://map.kakao.com/',
      },
    })
    const html = await res.text()
    const image = html.match(/<meta property="og:image" content="([^\"]+)"/)?.[1]
    if (!image || image.includes('staticmap.kakao.com')) return null
    return image.startsWith('//') ? `https:${image}` : image
  } catch {
    return null
  }
}

async function clearPlaces() {
  const snap = await db.collection('places').get()
  for (let i = 0; i < snap.docs.length; i += 450) {
    const batch = db.batch()
    for (const doc of snap.docs.slice(i, i + 450)) batch.delete(doc.ref)
    await batch.commit()
  }
  return snap.size
}

async function main() {
  console.log('63빌딩 근처 장소 수집 시작')
  const deleted = await clearPlaces()
  console.log(`기존 places ${deleted}개 삭제`)

  const all = []
  const seen = new Set()

  for (const type of PLACE_TYPES) {
    let typeCount = 0
    for (const pt of SEARCH_POINTS) {
      const results = await fetchPlaces(type, pt.lat, pt.lng)
      for (const place of results) {
        const id = `${type.placeType}_${place.id}`
        if (!isReachablePlace(place) || seen.has(id)) continue
        seen.add(id)
        all.push({ ...place, id, placeType: type.placeType })
        typeCount += 1
      }
      process.stdout.write('.')
      await sleep(250)
    }
    console.log(` ${type.label} ${typeCount}개`)
  }

  console.log(`총 ${all.length}개 장소 저장 시작`)
  for (let i = 0; i < all.length; i += 100) {
    const batch = db.batch()
    const chunk = all.slice(i, i + 100)

    for (const place of chunk) {
      const lat = parseFloat(place.y)
      const lng = parseFloat(place.x)
      const photoUrl = await fetchPhoto(place.id.split('_').at(-1))
      await sleep(80)

      const data = {
        id: place.id,
        kakaoId: place.id.split('_').at(-1),
        name: place.place_name,
        placeType: place.placeType,
        categoryName: place.category_name,
        address: place.address_name,
        roadAddress: place.road_address_name,
        phone: place.phone,
        placeUrl: place.place_url,
        photoUrl,
        lat,
        lng,
        distance: calcDistance(lat, lng),
        isCustom: false,
        updatedAt: FieldValue.serverTimestamp(),
      }

      if (place.placeType === 'restaurant') {
        data.mainCategory = normalizeMainCategory(place.category_name)
      }

      batch.set(db.collection('places').doc(place.id), data)
    }

    await batch.commit()
    console.log(`저장 ${Math.min(i + 100, all.length)}/${all.length}`)
  }

  console.log('완료')
}

main().catch(error => { console.error(error); process.exit(1) })
