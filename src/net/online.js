// Pop-up Atlas — ONLINE: who is travelling right now (Firebase Realtime Database presence).
// Each open game tab writes one record under /online/{connectionId}: { name, status, pages, quest, seed, lang, since, last }.
// The record is removed by the server when the tab disconnects (onDisconnect), and refreshed every 30 s (heartbeat),
// so a record whose `last` is older than STALE is a ghost (crashed tab, lost network) and is not shown.
import { initializeApp } from 'firebase/app';
import { getAnalytics, isSupported } from 'firebase/analytics';
import { getDatabase, ref, push, set, update, onValue, onDisconnect, serverTimestamp } from 'firebase/database';

// The web config is public by design (it only names the project); access is controlled by the database rules.
const firebaseConfig = {
  apiKey: 'AIzaSyAva5P3Y5ERF9_S_80pL9I0BUpRK6Dvlkg',
  authDomain: 'selfness-c2e96.firebaseapp.com',
  databaseURL: 'https://selfness-c2e96-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'selfness-c2e96',
  storageBucket: 'selfness-c2e96.firebasestorage.app',
  messagingSenderId: '480583567180',
  appId: '1:480583567180:web:36f610a53e4549acce71e9',
  measurementId: 'G-R5KF4NHTCH',
};

const HEARTBEAT = 30_000, STALE = 90_000, MIN_WRITE = 1_500;

/**
 * connect({ name, seed, lang }) -> { id, players(), onChange(fn), setStatus(fields), get connected, get error }
 * players(): [{ id, me, name, status, pages, quest, seed, lang, since }] — you first, then by name
 */
export function connectOnline({ name, seed = 7, lang = 'en' }) {
  const app = initializeApp(firebaseConfig);
  isSupported().then((ok) => ok && getAnalytics(app)).catch(() => {});   // analytics where the browser allows it
  const db = getDatabase(app);
  const meRef = push(ref(db, 'online'));
  const id = meRef.key;
  let mine = { name: String(name).slice(0, 20), status: 'exploring', pages: 0, quest: '', seed: Number(seed) || 7, lang };
  let connected = false, error = null, offset = 0, all = {}, lastWrite = 0, pending = null, timer = 0;
  const subs = new Set();
  const emit = () => { for (const fn of subs) { try { fn(); } catch (e) { console.warn(e); } } };
  const fail = (e) => { error = e?.code || e?.message || String(e); console.warn('[online]', error); emit(); };

  // (re)announce on every (re)connect: arm the server-side removal first, then write the record
  onValue(ref(db, '.info/connected'), (snap) => {
    connected = snap.val() === true; emit();
    if (!connected) return;
    onDisconnect(meRef).remove()
      .then(() => set(meRef, { ...mine, since: serverTimestamp(), last: serverTimestamp() }))
      .then(() => { error = null; lastWrite = Date.now(); emit(); })
      .catch(fail);
  });
  onValue(ref(db, '.info/serverTimeOffset'), (snap) => { offset = snap.val() || 0; });
  onValue(ref(db, 'online'), (snap) => { all = snap.val() || {}; emit(); }, fail);
  const beat = setInterval(() => { if (connected) update(meRef, { last: serverTimestamp() }).catch(fail); emit(); }, HEARTBEAT);

  function flush() {
    timer = 0; if (!pending) return;
    const f = pending; pending = null; lastWrite = Date.now();
    if (connected) update(meRef, { ...f, last: serverTimestamp() }).catch(fail);
  }
  /** change your status fields; only real changes are written, at most once per MIN_WRITE */
  function setStatus(fields) {
    let changed = false;
    for (const k in fields) if (fields[k] !== mine[k]) { mine[k] = fields[k]; changed = true; }
    if (!changed) return;
    pending = { ...(pending || {}), ...fields };
    const wait = MIN_WRITE - (Date.now() - lastWrite);
    if (wait <= 0) flush(); else if (!timer) timer = setTimeout(flush, wait);
  }
  function players() {
    const now = Date.now() + offset, out = [];
    for (const [k, v] of Object.entries(all)) {
      if (!v || typeof v.name !== 'string') continue;
      if (k !== id && typeof v.last === 'number' && now - v.last > STALE) continue;
      out.push({ id: k, me: k === id, name: v.name.slice(0, 20), status: v.status || 'exploring', pages: v.pages | 0, quest: v.quest || '', seed: v.seed, lang: v.lang, since: v.since });
    }
    if (!out.some((p) => p.me)) out.push({ id, me: true, ...mine });   // before the first sync, still list yourself
    return out.sort((a, b) => (b.me - a.me) || a.name.localeCompare(b.name));
  }
  addEventListener('pagehide', () => { clearInterval(beat); });
  return {
    id, players, setStatus,
    onChange(fn) { subs.add(fn); return () => subs.delete(fn); },
    get connected() { return connected; }, get error() { return error; },
  };
}
