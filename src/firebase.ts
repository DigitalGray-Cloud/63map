import { initializeApp } from 'firebase/app'
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore'
import { getFunctions } from 'firebase/functions'

const app = initializeApp({
  apiKey: 'AIzaSyCyKcdtIUye7mNtVjnstDC483ELZ1TuBuU',
  authDomain: 'map63-database.firebaseapp.com',
  projectId: 'map63-database',
  storageBucket: 'map63-database.firebasestorage.app',
  messagingSenderId: '963507061438',
  appId: '1:963507061438:web:2b3ac95009ff52ca1a94ef',
})

export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
})

export const functions = getFunctions(app, 'asia-northeast3')
