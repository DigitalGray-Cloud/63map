/**
 * restaurants 문서에 mainCategory 필드를 추가/갱신합니다.
 * 실행: node scripts/backfill-main-category.mjs
 */

import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'

initializeApp({ projectId: 'map63-database' })
const db = getFirestore()

function normalizeMainCategory(categoryName = '') {
  if (categoryName.includes('한식')) return '한식'
  if (categoryName.includes('중식')) return '중식'
  if (categoryName.includes('분식')) return '분식'
  if (categoryName.includes('양식')) return '양식'
  return '기타'
}

const snap = await db.collection('restaurants').get()
let updated = 0
const counts = new Map()

for (const doc of snap.docs) {
  const categoryName = doc.get('categoryName') ?? ''
  const mainCategory = normalizeMainCategory(categoryName)
  counts.set(mainCategory, (counts.get(mainCategory) ?? 0) + 1)

  if (doc.get('mainCategory') !== mainCategory) {
    await doc.ref.update({ mainCategory })
    updated += 1
  }
}

console.log('checked ' + snap.size + ' restaurants')
console.log('updated ' + updated + ' restaurants')
for (const key of ['한식', '중식', '분식', '양식', '기타']) {
  console.log(key + '\t' + (counts.get(key) ?? 0))
}
