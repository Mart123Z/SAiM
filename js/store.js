/* Stockage sur l'appareil.
   - Conversations : IndexedDB (toutes). Seules les 3 plus récentes sont aussi recopiées sur le compte (voir cloud.js).
   - Clés d'API et préférences : localStorage, séparées par compte. */
const DB_NAME = "saim", STORE = "convs";
let dbP = null;
function db() {
  if (!dbP) dbP = new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => { const s = r.result.createObjectStore(STORE, { keyPath: "id" }); s.createIndex("uid", "uid"); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbP;
}
const tx = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => {
  const t = d.transaction(STORE, mode); const s = t.objectStore(STORE); let out;
  Promise.resolve(fn(s)).then(v => { out = v; });
  t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
}); };
const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

/* Repli si IndexedDB est indisponible (navigation privée de certains navigateurs) : mémoire seulement. */
const mem = new Map();
let idbOK = true;
try { if (!("indexedDB" in window)) idbOK = false; } catch (e) { idbOK = false; }

export const Convs = {
  async all(uid) {
    if (!idbOK) return [...mem.values()].filter(c => c.uid === uid).sort((a, b) => b.updated - a.updated);
    try { const list = await tx("readonly", s => req(s.index("uid").getAll(uid))); return list.sort((a, b) => b.updated - a.updated); }
    catch (e) { idbOK = false; return Convs.all(uid); }
  },
  async put(c) {
    mem.set(c.id, c);
    if (!idbOK) return;
    try { await tx("readwrite", s => req(s.put(c))); } catch (e) { idbOK = false; }
  },
  async del(id) {
    mem.delete(id);
    if (!idbOK) return;
    try { await tx("readwrite", s => req(s.delete(id))); } catch (e) {}
  },
  async clear(uid) {
    for (const c of await Convs.all(uid)) await Convs.del(c.id);
  }
};

const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} }
};
export const Local = {
  keys: uid => LS.get("saim-keys-" + uid, []),
  setKeys: (uid, v) => LS.set("saim-keys-" + uid, v),
  active: uid => LS.get("saim-active-" + uid, null),
  setActive: (uid, v) => LS.set("saim-active-" + uid, v),
  prefs: uid => {
    const p = Object.assign({ eco: false, voice: true, sync: false, useMieseg: false, useAdmi: false, sems: [1], anim: { listen: "A", speak: "A", write: "A" } }, LS.get("saim-prefs-" + uid, {}));
    /* Semestres révisés (1 à 6, plusieurs possibles) ; au moins un. */
    p.sems = [...new Set((Array.isArray(p.sems) ? p.sems : [1]).map(Number).filter(n => n >= 1 && n <= 6))].sort((a, b) => a - b);
    if (!p.sems.length) p.sems = [1];
    return p;
  },
  setPrefs: (uid, v) => LS.set("saim-prefs-" + uid, v),
  forget(uid) { ["keys", "active", "prefs"].forEach(k => LS.del("saim-" + k + "-" + uid)); }
};

export const uidGen = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
