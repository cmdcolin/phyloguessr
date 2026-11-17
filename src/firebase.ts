import { initializeApp } from 'firebase/app'
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
} from 'firebase/auth'
import {
  collection,
  deleteDoc,
  doc,
  getCount,
  getFirestore,
  query,
  setDoc,
  where,
} from 'firebase/firestore/lite'

import type { User } from 'firebase/auth'

const app = initializeApp({
  apiKey: 'AIzaSyBmY2MC3gACK-Q6DtMmn1jCY7OVI-RF-aU',
  authDomain: 'phyloguessr.firebaseapp.com',
  projectId: 'phyloguessr',
  storageBucket: 'phyloguessr.firebasestorage.app',
  messagingSenderId: '482031111716',
  appId: '1:482031111716:web:1de25af2d6f4f3e7b752b1',
  measurementId: 'G-H60S7BXHPJ',
})

const auth = getAuth(app)
const db = getFirestore(app)
const googleProvider = new GoogleAuthProvider()

const presenceRef = collection(db, 'presence')
const PRESENCE_INTERVAL_MS = 5 * 60 * 1000
const PRESENCE_TIMEOUT_MS = 8 * 60 * 1000

interface PresenceEntry {
  lastSeen: number
}

let heartbeatId: ReturnType<typeof setInterval> | null = null
let visibilityHandler: (() => void) | null = null
let lastPresenceWrite = 0

const presenceListeners = new Set<() => void>()

function writePresence(uid: string) {
  lastPresenceWrite = Date.now()
  return setDoc(doc(presenceRef, uid), {
    lastSeen: lastPresenceWrite,
  } satisfies PresenceEntry)
    .then(() => {
      for (const listener of presenceListeners) {
        listener()
      }
    })
    .catch(console.error)
}

export function watchPresenceWrites(onWrite: () => void) {
  presenceListeners.add(onWrite)
  return () => {
    presenceListeners.delete(onWrite)
  }
}

function startPresence(uid: string) {
  stopPresence()
  heartbeatId = setInterval(() => {
    void writePresence(uid)
  }, PRESENCE_INTERVAL_MS)
  visibilityHandler = () => {
    if (
      document.visibilityState === 'visible' &&
      Date.now() - lastPresenceWrite >= PRESENCE_INTERVAL_MS
    ) {
      void writePresence(uid)
    }
  }
  document.addEventListener('visibilitychange', visibilityHandler)
  return writePresence(uid)
}

function stopPresence() {
  if (heartbeatId !== null) {
    clearInterval(heartbeatId)
    heartbeatId = null
  }
  if (visibilityHandler) {
    document.removeEventListener('visibilitychange', visibilityHandler)
    visibilityHandler = null
  }
}

type AuthListener = (user: User | null) => void

const authListeners = new Set<AuthListener>()
let settledAuth: { user: User | null } | undefined

onAuthStateChanged(auth, user => {
  settledAuth = { user }
  for (const listener of authListeners) {
    listener(user)
  }
  if (user) {
    void startPresence(user.uid)
  } else {
    stopPresence()
  }
})

export function watchAuth(onUser: AuthListener) {
  authListeners.add(onUser)
  if (settledAuth) {
    onUser(settledAuth.user)
  }
  return () => {
    authListeners.delete(onUser)
  }
}

export async function signInWithGoogle() {
  await signInWithPopup(auth, googleProvider)
}

export async function signOut() {
  stopPresence()
  const user = auth.currentUser
  if (user) {
    await deleteDoc(doc(presenceRef, user.uid)).catch(console.error)
  }
  await auth.signOut()
}

export async function getOnlineCount() {
  const cutoff = Date.now() - PRESENCE_TIMEOUT_MS
  const q = query(presenceRef, where('lastSeen', '>', cutoff))
  const snap = await getCount(q)
  return snap.data().count
}
