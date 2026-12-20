// Связь с сервером (Firebase). Игрок входит анонимно и привязывает свою личную ссылку к устройству.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import { getAuth, signInAnonymously, signInWithEmailAndPassword, onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import {
  getFirestore, doc, getDoc, setDoc, updateDoc, addDoc, deleteDoc, collection, onSnapshot,
  serverTimestamp, query, orderBy, limit, getDocs, writeBatch,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { firebaseConfig, ADMIN_UID } from './firebase-config.js';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export { doc, getDoc, setDoc, updateDoc, addDoc, deleteDoc, collection, onSnapshot, serverTimestamp, query, orderBy, limit, getDocs, writeBatch, ADMIN_UID };

// Firestore не принимает undefined: чистим через JSON
const clean = v => JSON.parse(JSON.stringify(v ?? null));

function currentUser() {
  return new Promise(res => { const off = onAuthStateChanged(auth, u => { off(); res(u); }); });
}

export async function signInPlayer() {
  const u = await currentUser();
  if (u) return u;
  return (await signInAnonymously(auth)).user;
}

export async function signInAdmin(email, password) {
  return (await signInWithEmailAndPassword(auth, email, password)).user;
}
export const signOutUser = () => signOut(auth);
export const waitUser = currentUser;

export class PlayerLink {
  constructor(token) {
    this.token = token;
    this.ref = doc(db, 'players', token);
    this.pending = null;
  }

  // Открыть ссылку: проверить, что она существует и принадлежит этому устройству.
  async claim() {
    const user = await signInPlayer();
    this.uid = user.uid;
    const snap = await getDoc(this.ref);
    if (!snap.exists()) throw new Error('Ссылка не найдена. Проверь, что скопировала её целиком.');
    const data = snap.data();
    if (!data.claimedBy) {
      await updateDoc(this.ref, { claimedBy: user.uid, claimedAt: serverTimestamp() });
    } else if (data.claimedBy !== user.uid) {
      throw new Error('Эта ссылка уже открыта на другом устройстве. Попроси ведущую сбросить её.');
    }
    this.data = data;
    return data;
  }

  // Сохранение прогресса (не чаще раза в 1.5 с, последнее состояние побеждает)
  save(state, location) {
    this.pending = { state: clean(state), location: location ?? null };
    if (this.timer) return;
    this.timer = setTimeout(() => this.flush(), 1500);
  }

  async flush() {
    clearTimeout(this.timer);
    this.timer = null;
    if (!this.pending) return;
    const p = this.pending;
    this.pending = null;
    try {
      await updateDoc(this.ref, { ...p, updatedAt: serverTimestamp() });
    } catch (e) {
      console.warn('save failed', e.code || e);
      this.onError?.(e);
    }
  }

  // Журнал сюжета: каждое решение и шаг сцены, со снимком переменных
  async log(ev) {
    try {
      await addDoc(collection(db, 'story_events'), {
        token: this.token,
        at: serverTimestamp(),
        type: ev.type,
        scene: ev.scene ?? null,
        data: clean(ev.data),
        snapshot: clean(ev.state?.player),
      });
    } catch (e) {
      console.warn('log failed', e.code || e);
    }
  }

  // Секрет мира: документ claims/{item} создаётся один раз. Кто создал первым, того и секрет.
  async claimSecret(item) {
    const ref = doc(db, 'claims', item);
    try {
      await setDoc(ref, { by: this.token, at: serverTimestamp(), name: this.data.name });
      return { ok: true };
    } catch (e) {
      const s = await getDoc(ref).catch(() => null);
      if (s?.exists()) return { ok: s.data().by === this.token, by: s.data().name };
      console.warn('claim failed', e.code || e);
      return { ok: false, by: null };
    }
  }

  watchMe(cb) { return onSnapshot(this.ref, s => cb(s.data())); }
}

export function watchConfig(cb) {
  return onSnapshot(doc(db, 'config', 'live'), s => cb(s.exists() ? s.data() : { phase: 'lobby' }));
}

export function watchClaims(cb) {
  return onSnapshot(collection(db, 'claims'), s => cb(Object.fromEntries(s.docs.map(d => [d.id, d.data()]))));
}

export function watchWorld(cb) {
  return onSnapshot(doc(db, 'world', 'public'), s => cb(s.exists() ? s.data() : {}));
}
