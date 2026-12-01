// Pop-up Atlas — SAVE: travellers (players) and their progress, kept in localStorage.
// One record per traveller name: the world seed they walk, where they stood, Golden Pages, and every quest they took.
// db = { last: id | null, players: { [id]: { name, seed, created, updated, pages, pos: [x, z, heading] | null, quests: [...] } } }
const KEY = 'atlas.save.v1';
const empty = () => ({ last: null, players: {} });

function read() {
  try { const db = JSON.parse(localStorage.getItem(KEY)); return db && typeof db.players === 'object' ? db : empty(); } catch { return empty(); }
}
function write(db) {
  try { localStorage.setItem(KEY, JSON.stringify(db)); return true; } catch { return false; }   // private mode / quota: play on unsaved
}

export const MAX_NAME = 20;
export const cleanName = (s) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
const idOf = (name) => cleanName(name).toLocaleLowerCase();

/** the traveller remembered from last time, or null */
export function lastPlayer() { const db = read(); return (db.last && db.players[db.last]) || null; }
/** every saved traveller, most recently played first */
export function listPlayers() { return Object.values(read().players).sort((a, b) => (b.updated || 0) - (a.updated || 0)); }
export function getPlayer(name) { return read().players[idOf(name)] || null; }

/** pick (or create) a traveller and remember them as the last one; a new traveller gets `seed` as their world */
export function choosePlayer(name, seed) {
  name = cleanName(name); if (!name) return null;
  const db = read(), id = idOf(name), now = Date.now();
  let p = db.players[id];
  if (!p) p = db.players[id] = { name, seed, created: now, updated: now, pages: 0, pos: null, quests: [] };
  else p.name = name;
  db.last = id; write(db);
  return p;
}

/** merge progress into a traveller's record */
export function savePlayer(name, data) {
  const db = read(), p = db.players[idOf(name)]; if (!p) return false;
  Object.assign(p, data, { updated: Date.now() });
  return write(db);
}

/** forget a traveller and all their progress */
export function forgetPlayer(name) {
  const db = read(), id = idOf(name);
  delete db.players[id]; if (db.last === id) db.last = null;
  write(db);
}
