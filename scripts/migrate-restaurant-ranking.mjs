/**
 * Initializes restaurant_stats cache documents for the ranking beta.
 *
 * Run with Firebase Admin credentials configured:
 *   node scripts/migrate-restaurant-ranking.mjs
 */
import { initializeApp } from 'firebase-admin/app'
import { getFirestore, FieldValue } from 'firebase-admin/firestore'

initializeApp()
const db = getFirestore()

async function getRestaurantDocs() {
  const places = await db.collection('places').where('placeType', '==', 'restaurant').get()
  if (!places.empty) return places.docs
  const restaurants = await db.collection('restaurants').get()
  return restaurants.docs
}

const restaurants = await getRestaurantDocs()
let created = 0
let checked = 0

for (let i = 0; i < restaurants.length; i += 450) {
  const batch = db.batch()
  for (const doc of restaurants.slice(i, i + 450)) {
    checked += 1
    const ref = db.collection('restaurant_stats').doc(doc.id)
    const snap = await ref.get()
    if (snap.exists) continue
    created += 1
    batch.set(ref, {
      restaurant_id: doc.id,
      want_count: 0,
      visited_count: 0,
      weekly_rank: null,
      weekly_rank_change: 0,
      created_at: FieldValue.serverTimestamp(),
      updated_at: FieldValue.serverTimestamp(),
    })
  }
  await batch.commit()
}

console.log('restaurant_stats checked ' + checked)
console.log('restaurant_stats created ' + created)
