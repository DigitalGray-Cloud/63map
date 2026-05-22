/**
 * 노량진/동작구 식당 제거 및 남은 식당 사진 URL 백필.
 * 실행: node scripts/cleanup-restaurants.mjs
 */

import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'

initializeApp({ projectId: 'map63-database' })
const db = getFirestore()

function isDiscardedRestaurant(d) {
  const text = [d.name, d.address, d.roadAddress].filter(Boolean).join(' ')
  return d.address?.startsWith('서울 동작구') || text.includes('노량진')
}

async function fetchPhoto(placeId) {
  try {
    const res = await fetch('https://place.map.kakao.com/' + placeId, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120 Safari/537.36',
        Referer: 'https://map.kakao.com/',
      },
    })
    const html = await res.text()
    const image = html.match(/<meta property="og:image" content="([^\"]+)"/)?.[1]
    if (!image || image.includes('staticmap.kakao.com')) return null
    return image.startsWith('//') ? 'https:' + image : image
  } catch {
    return null
  }
}

const snap = await db.collection('restaurants').get()
let deleted = 0
let photoUpdated = 0
let photoMissing = 0

for (const doc of snap.docs) {
  const d = doc.data()
  if (isDiscardedRestaurant(d)) {
    await doc.ref.delete()
    deleted += 1
    continue
  }

  if (!d.photoUrl) {
    const photoUrl = await fetchPhoto(doc.id)
    if (photoUrl) {
      await doc.ref.update({ photoUrl })
      photoUpdated += 1
    } else {
      photoMissing += 1
    }
    await new Promise(resolve => setTimeout(resolve, 120))
  }
}

console.log('checked ' + snap.size + ' restaurants')
console.log('deleted ' + deleted + ' noryangjin/dongjak restaurants')
console.log('photoUpdated ' + photoUpdated)
console.log('photoStillMissing ' + photoMissing)
