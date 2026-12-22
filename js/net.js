// Связь с сервером (Firebase Firestore). Всё живёт в комнатах: rooms/{room}.
//   seats/{code}                        → { room } — код места, который ведущая выдаёт гостю
//   rooms/{room}                        — фаза вечера, общий счёт, решения Деда Мороза (пишет только ведущая)
//   rooms/{room}/players/{code}         — личное сохранение игрока (видят только он и ведущая)
//   rooms/{room}/public/{code}          — витрина игрока для соперников: где он, сколько осколков, что в шкатулке
//   rooms/{room}/claims/{item}          — секреты мира: документ создаётся один раз, кто первый — того и секрет
//   rooms/{room}/inbox/{code}/items/*   — почта и способности соперников, вмешательства ведущей
//   rooms/{room}/broadcast/*            — события для всех (блэкаут, снегопад, поезд Деда Мороза)
//   rooms/{room}/events/*               — журнал сюжета каждого игрока (читает только ведущая)
//   rooms/{room}/verdicts/{code}        — печати Деда Мороза
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import { getAuth, signInAnonymously, signInWithEmailAndPassword, onAuthStateChanged, signOut, connectAuthEmulator } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import {
  getFirestore, connectFirestoreEmulator, doc, getDoc, setDoc, updateDoc, addDoc, deleteDoc, collection, onSnapshot,
  serverTimestamp, query, orderBy, limit, getDocs, writeBatch, where,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { firebaseConfig, ADMIN_UID } from './firebase-config.js';

const EMU = new URLSearchParams(location.search).has('emu'); // локальная проверка на эмуляторе Firebase
const app = initializeApp(EMU ? { ...firebaseConfig, projectId: 'demo-zvezda', apiKey: 'demo' } : firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
if (EMU) { connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true }); connectFirestoreEmulator(db, 'localhost', 8080); }
export { doc, getDoc, setDoc, updateDoc, addDoc, deleteDoc, collection, onSnapshot, serverTimestamp, query, orderBy, limit, getDocs, writeBatch, where, ADMIN_UID };

// Firestore не принимает undefined: чистим через JSON
export const clean = v => JSON.parse(JSON.stringify(v ?? null));
export const normCode = s => String(s || '').trim().toUpperCase().replace(/Ё/g, 'Е').replace(/\s+/g, '');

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

export const roomRef = room => doc(db, 'rooms', room);
export const col = (room, ...path) => collection(db, 'rooms', room, ...path);
export const rdoc = (room, ...path) => doc(db, 'rooms', room, ...path);

// Комната, которая сейчас принимает гостей по общей ссылке: config/live { room } (ставит ведущая в пульте).
// ?room=ID в адресе важнее. Возвращает { room, data, mine } или null, если вход закрыт.
export async function openRoom(roomParam) {
  const user = await signInPlayer();
  let room = roomParam;
  if (!room) {
    const cfg = await getDoc(doc(db, 'config', 'live')).catch(e => { throw friendly(e); });
    room = cfg.exists() ? cfg.data().room : null;
  }
  if (!room) return null;
  const r = await getDoc(roomRef(room)).catch(e => { throw friendly(e); });
  if (!r.exists() || !r.data().open) return null;
  const me = await getDoc(rdoc(room, 'players', user.uid)).catch(() => null);
  return { room, data: r.data(), mine: me?.exists() ? me.data() : null };
}

// кто какую роль уже взял: витрины игроков открытой комнаты
export function watchTaken(room, cb) {
  return onSnapshot(col(room, 'public'), snap => cb(snap.docs.map(d => ({ code: d.id, ...d.data() }))), () => {});
}

// Место игрока в комнате: вход по коду или по общей ссылке, сохранения, журнал, почта, секреты.
export class Seat {
  constructor(code) {
    this.code = normCode(code);
    this.pending = null;
    this.publicPending = null;
  }

  async open() {
    const user = await signInPlayer();
    this.uid = user.uid;
    const seat = await getDoc(doc(db, 'seats', this.code)).catch(e => { throw friendly(e); });
    if (!seat.exists()) throw new Error('Такого кода нет. Проверьте буквы и цифры: код есть в письме ведущей.');
    this.room = seat.data().room;
    this.ref = rdoc(this.room, 'players', this.code);
    const snap = await getDoc(this.ref).catch(e => {
      // чужое место сервер не показывает вовсе: значит, код уже привязан к другому устройству
      if (e?.code === 'permission-denied') throw new Error('Этот код уже открыт на другом устройстве или в другом браузере. Ведущая может его сбросить.');
      throw friendly(e);
    });
    if (!snap.exists()) throw new Error('Место есть, но комната закрыта. Напишите ведущей.');
    const data = snap.data();
    if (!data.claimedBy) {
      await updateDoc(this.ref, { claimedBy: user.uid, claimedAt: serverTimestamp() });
    } else if (data.claimedBy !== user.uid) {
      throw new Error('Этот код уже открыт на другом устройстве или в другом браузере. Ведущая может его сбросить.');
    }
    this.data = data;
    this.kind = data.kind || 'player';
    return data;
  }

  // вход без кода: место = анонимный id устройства. Повторный вход с того же браузера продолжает игру.
  async join(room, { name, roleId }) {
    const user = await signInPlayer();
    this.uid = user.uid;
    this.code = user.uid;
    this.room = room;
    this.ref = rdoc(room, 'players', user.uid);
    const snap = await getDoc(this.ref).catch(e => { throw friendly(e); });
    let data;
    if (snap.exists()) data = snap.data();
    else {
      const fresh = { name: String(name).trim().slice(0, 24), roleId, kind: 'player', claimedBy: user.uid, state: null, location: null, self: true };
      await setDoc(this.ref, { ...fresh, claimedAt: serverTimestamp(), createdAt: serverTimestamp() }).catch(e => {
        if (e?.code === 'permission-denied') throw new Error('Вход по ссылке закрыт. Ведущая откроет его перед началом.');
        throw friendly(e);
      });
      data = fresh;
    }
    this.data = data;
    this.kind = 'player';
    return data;
  }

  // личное сохранение: не чаще раза в 1.2 с, последнее состояние побеждает
  save(state, location) {
    this.pending = { state: clean(state), location: location ?? null };
    this.savePublic(state);
    if (this.timer) return;
    this.timer = setTimeout(() => this.flush(), 1200);
  }

  async flush() {
    clearTimeout(this.timer);
    this.timer = null;
    if (!this.pending) return;
    const p = this.pending;
    this.pending = null;
    try {
      await updateDoc(this.ref, { ...p, updatedAt: serverTimestamp() });
      this.onSaved?.(true);
    } catch (e) {
      console.warn('save failed', e.code || e);
      this.onSaved?.(false, e);
    }
    await this.flushPublic();
  }

  // витрина для соперников и ведущей
  savePublic(state, extra = {}) {
    const p = state.player;
    this.publicPending = {
      name: this.data.name, roleId: this.data.roleId, kind: this.kind,
      location: p.location ?? null, act: p.act ?? 1,
      shards: p.shards || 0, light: p.light || 0, dark: p.dark || 0,
      items: (p.items || []).slice(0, 20),
      abilityUsed: !!p.abilityUsed, ending: p.ending ?? null,
      exposed: p.exposed ?? null, status: p.status ?? null,
      trust: p.aferTrust || 0, gave: p.gave ?? null, gaveChoice: p.gaveChoice ?? null, verdict: p.verdict ?? null,
      aferTalks: p.aferTalks || 0, debt: p.debt || 0, knowsTruth: p.knowsTruth ?? null, truthChoice: p.truthChoice ?? null, treeTold: !!p.treeTold,
      questStep: p.questStep ?? null, questDone: !!p.questDone, questResult: p.questResult ?? null, headline: p.headline ?? null,
      ...extra,
    };
  }

  async flushPublic() {
    if (!this.publicPending) return;
    const pub = this.publicPending;
    this.publicPending = null;
    try {
      await setDoc(rdoc(this.room, 'public', this.code), { ...clean(pub), seen: serverTimestamp() }, { merge: true });
    } catch (e) { console.warn('public failed', e.code || e); }
  }

  // «я здесь» для пульта ведущей
  heartbeat() {
    const beat = () => setDoc(rdoc(this.room, 'public', this.code), { seen: serverTimestamp(), name: this.data.name, roleId: this.data.roleId, kind: this.kind }, { merge: true }).catch(() => {});
    beat();
    this.hb = setInterval(beat, 20000);
  }

  // журнал сюжета: каждое решение и шаг сцены, со снимком переменных
  async log(ev) {
    try {
      await addDoc(col(this.room, 'events'), {
        code: this.code, name: this.data.name,
        at: serverTimestamp(), type: ev.type, scene: ev.scene ?? null,
        data: clean(ev.data), snapshot: clean(ev.state?.player),
      });
    } catch (e) { console.warn('log failed', e.code || e); }
  }

  // секрет мира достаётся первому: сервер не даст создать документ второй раз
  async claimSecret(item) {
    const ref = rdoc(this.room, 'claims', item);
    try {
      await setDoc(ref, { by: this.code, name: this.data.name, at: serverTimestamp() });
      return { ok: true };
    } catch (e) {
      const s = await getDoc(ref).catch(() => null);
      if (s?.exists()) return { ok: s.data().by === this.code, by: s.data().name };
      console.warn('claim failed', e.code || e);
      return { ok: false, by: null, error: true };
    }
  }

  // письмо или способность сопернику
  send(to, msg) {
    return addDoc(col(this.room, 'inbox', to, 'items'), { ...clean(msg), from: this.code, fromName: this.data.name, at: serverTimestamp(), done: false });
  }
  markDone(id, extra = {}) {
    return updateDoc(rdoc(this.room, 'inbox', this.code, 'items', id), { done: true, doneAt: serverTimestamp(), ...clean(extra) });
  }
  watchInbox(cb) {
    return onSnapshot(query(col(this.room, 'inbox', this.code, 'items'), where('done', '==', false)), s => cb(s.docs.map(d => ({ id: d.id, ...d.data() }))));
  }

  watchRoom(cb) { return onSnapshot(roomRef(this.room), s => cb(s.exists() ? s.data() : {})); }
  watchPublic(cb) { return onSnapshot(col(this.room, 'public'), s => cb(Object.fromEntries(s.docs.map(d => [d.id, d.data()])))); }
  watchClaims(cb) { return onSnapshot(col(this.room, 'claims'), s => cb(Object.fromEntries(s.docs.map(d => [d.id, d.data()])))); }
  watchBroadcast(cb) {
    return onSnapshot(query(col(this.room, 'broadcast'), orderBy('at', 'desc'), limit(20)), s => cb(s.docs.map(d => ({ id: d.id, ...d.data() }))));
  }
  // тайна крота: документ читается, только если крот — ты. Иначе сервер отказывает, и это тоже ответ
  async readMole() {
    try {
      const s = await getDoc(rdoc(this.room, 'hidden', 'mole'));
      return s.exists() && s.data().by === this.code ? s.data() : null;
    } catch (e) {
      if (e?.code === 'permission-denied') return null;
      throw e;
    }
  }

  // упаковочный стол: две коробки на игрока, перепаковать можно, пока ведущая не открыла
  packBox(n, { to, content, note }) {
    return setDoc(rdoc(this.room, 'boxes', `${this.code}_${n}`), { from: this.code, fromName: this.data.name, to, content, note: String(note || '').slice(0, 160), at: serverTimestamp() });
  }
  async myBoxes() {
    const out = {};
    for (const n of [1, 2]) {
      const s = await getDoc(rdoc(this.room, 'boxes', `${this.code}_${n}`)).catch(() => null);
      if (s?.exists()) out[n] = s.data();
    }
    return out;
  }

  watchVerdicts(cb) { return onSnapshot(col(this.room, 'verdicts'), s => cb(Object.fromEntries(s.docs.map(d => [d.id, d.data()])))); }
  setVerdict(target, verdict) {
    return setDoc(rdoc(this.room, 'verdicts', target), { ...clean(verdict), by: this.code, at: serverTimestamp() });
  }
}

function friendly(e) {
  if (e?.code === 'permission-denied') return new Error('Сервер не пустил. Возможно, ведущая ещё не обновила правила доступа.');
  if (e?.code === 'unavailable') return new Error('Нет связи с сервером. Проверьте интернет и обновите страницу.');
  return e;
}
