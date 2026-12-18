/* Compte (mêmes identifiants qu'Admifreeble et Scrollib) et sauvegarde légère sur Firebase.
   Consommation Firebase (offre gratuite Spark : 50 000 lectures et 20 000 écritures par jour) :
   - ouverture de SAiM : 1 lecture (document saim/{uid}) ;
   - après chaque réponse de SAM : au plus 1 écriture, regroupée (une toutes les 5 secondes au maximum) ;
   - seules les 3 conversations les plus récentes sont envoyées ; les autres restent sur l'appareil ;
   - si l'élève l'autorise (réglages) : 1 lecture Admifreeble et quelques-unes Mieseg, au plus toutes les 3 minutes.
   Compte administrateur (« mat ») : AUCUNE limite. Chaque conversation a son propre document
   saim/{uid}/convs/{id} ; seule la conversation modifiée est réécrite (1 écriture par réponse). */
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, createUserWithEmailAndPassword,
  updateProfile, sendPasswordResetEmail } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, deleteDoc, collection, getDocs, serverTimestamp }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const DOMAIN = "fiches-ieseg.example.com";   // adresse fictive commune aux 3 sites : aucun e-mail n'est envoyé
export const CLOUD_CONVS = 3;
export const ADMIN = "mat";                  // compte administrateur (doit correspondre aux règles Firestore)
const MAX_BYTES = 850000;                    // un document Firestore fait au plus 1 Mio

const ERR = {
  "auth/invalid-credential": "Nom d'utilisateur ou mot de passe incorrect.",
  "auth/wrong-password": "Nom d'utilisateur ou mot de passe incorrect.",
  "auth/user-not-found": "Aucun compte avec ce nom d'utilisateur. Crée-le d'abord sur Admifreeble.",
  "auth/invalid-email": "Nom d'utilisateur invalide.",
  "auth/too-many-requests": "Trop d'essais. Patiente quelques minutes avant de réessayer.",
  "auth/network-request-failed": "Pas de connexion internet.",
  "auth/user-disabled": "Ce compte est désactivé."
};
export const authError = e => ERR[e && e.code] || ("Erreur : " + ((e && (e.code || e.message)) || "inconnue"));

let app, auth, fdb, ref = null, timer = null, pending = null, saving = false;
let admin = false, uidCur = null;
const sent = new Map();                      // admin : id → date de la version déjà enregistrée sur Firebase
export const isAdmin = () => admin;
const convRef = id => doc(fdb, "saim", uidCur, "convs", id);

export function initCloud(onUser) {
  const cfg = window.FIREBASE_CONFIG;
  app = initializeApp(cfg);
  auth = getAuth(app); fdb = getFirestore(app);
  onAuthStateChanged(auth, user => {
    ref = user ? doc(fdb, "saim", user.uid) : null;
    const name = user ? (user.email || "").split("@")[0] : "";
    admin = !!user && name === ADMIN; uidCur = user ? user.uid : null; sent.clear(); forgetPerso();
    const parent = !!user && !String(user.email || "").toLowerCase().endsWith("@" + DOMAIN);
    onUser(user ? { uid: user.uid, name, isAdmin: admin, parent, email: user.email, displayName: user.displayName } : null);
    if (user) import("./connexion.js?v=2").then(m => m.syncProfile(user)).catch(() => {});   /* profil commun (identifiant, e-mail) */
  });
}
export async function login(name, pass) {
  const n = String(name || "").trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,24}$/.test(n)) throw { code: "auth/invalid-email" };
  await signInWithEmailAndPassword(auth, n + "@" + DOMAIN, pass);
}
export async function logout() { await flush(); await signOut(auth); }
/* Pour l'écran de connexion commun (connexion.js) : identifiant déjà transformé en adresse */
export const signInEmail = (e, p) => signInWithEmailAndPassword(auth, e, p);
export const createUser = async (e, p) => (await createUserWithEmailAndPassword(auth, e, p)).user;
export const setName = (u, n) => updateProfile(u, { displayName: n });
export const resetPassword = e => sendPasswordResetEmail(auth, e);
export const signOutOnly = () => signOut(auth);
/* Nouveau compte élève créé depuis SAiM : même document de départ que celui d'Admifreeble */
export const initStudent = (u, name) => setDoc(doc(fdb, "users", u.uid), { name, created: serverTimestamp(), data: {} }, { merge: true }).catch(() => {});

/* Lecture à l'ouverture : 1 document (élèves) ; pour l'admin, en plus, toutes ses conversations. */
export async function pull() {
  if (!ref) return null;
  const snap = await getDoc(ref);
  const d = snap.exists() ? snap.data() : null;
  if (!admin) return d;
  const qs = await getDocs(collection(fdb, "saim", uidCur, "convs"));
  const all = new Map(((d && d.convs) || []).map(c => [c.id, c]));
  qs.forEach(x => { const c = x.data(); sent.set(c.id, c.updated); const o = all.get(c.id); if (!o || (c.updated || 0) >= (o.updated || 0)) all.set(c.id, c); });
  return Object.assign({}, d || {}, { convs: [...all.values()] });
}

/* Données personnelles des autres applications, lues SEULEMENT si l'élève l'a autorisé dans les réglages.
   Lecture seule, jamais d'écriture. Gardées 3 minutes en mémoire pour économiser les lectures Firebase.
   - Mieseg : mieseg/{uid}/subjects (matières, crédits, notes et pourcentages) ;
   - Admifreeble : users/{uid} (statuts des chapitres « hub-status » et post-its « hub-notes »). */
const cache = { mieseg: null, admi: null };
const FRESH = 3 * 60e3;
export function forgetPerso() { cache.mieseg = cache.admi = null; }
export async function readMieseg() {
  if (!uidCur) return null;
  const c = cache.mieseg; if (c && c.uid === uidCur && Date.now() - c.at < FRESH) return c.v;
  const qs = await getDocs(collection(fdb, "mieseg", uidCur, "subjects"));
  const v = qs.docs.map(d => { const x = d.data(); return { name: x.name, credits: x.credits, position: x.position || 0, sem: Math.floor((x.position || 0) / 1000) + 1, grades: x.grades || [] }; })   /* Mieseg : S1 = positions 0 à 999, S2 = 1000 à 1999… */
    .sort((a, b) => a.position - b.position);
  cache.mieseg = { uid: uidCur, at: Date.now(), v };
  return v;
}
export async function readAdmi() {
  if (!uidCur) return null;
  const c = cache.admi; if (c && c.uid === uidCur && Date.now() - c.at < FRESH) return c.v;
  const snap = await getDoc(doc(fdb, "users", uidCur));
  const data = (snap.exists() && snap.data().data) || {};
  const parse = k => { try { return JSON.parse(data[k] || "null") || {}; } catch (e) { return {}; } };
  const v = { status: parse("hub-status"), notes: parse("hub-notes") };
  cache.admi = { uid: uidCur, at: Date.now(), v };
  return v;
}

/* Admin : supprime aussi sur Firebase les conversations effacées dans SAiM. */
export async function drop(ids) {
  if (!admin || !uidCur) return;
  for (const id of ids) { sent.delete(id); try { await deleteDoc(convRef(id)); } catch (e) {} }
}

/* Conversation → version compacte pour le compte (pas de texte gigantesque, pas de pièce jointe). */
function compact(c) {
  return { ...(c.src ? { src: String(c.src).slice(0, 20) } : {}), id: c.id, title: String(c.title || "").slice(0, 120), created: c.created, updated: c.updated,
    msgs: (c.msgs || []).map(m => { const o = { r: m.r, t: String(m.t || "").slice(0, 24000) }; if (m.ts) o.ts = m.ts; if (m.model) o.model = String(m.model).slice(0, 80); if (m.voice) o.voice = 1;
      // Pièces jointes : seulement leur type (« img », « pdf »), jamais leur contenu ni leur nom : elles restent sur l'appareil.
      const pj = m.att && m.att.length ? m.att.map(a => a.k) : m.pj; if (pj && pj.length) o.pj = pj.slice(0, 8).map(k => (k === "pdf" ? "pdf" : "img"));
      return o; }) };
}
export function fit(convs) {
  const out = convs.map(compact);
  const size = () => new Blob([JSON.stringify(out)]).size;
  while (size() > MAX_BYTES) {
    const big = out.reduce((a, c) => (JSON.stringify(c).length > JSON.stringify(a).length ? c : a), out[0]);
    if (!big || big.msgs.length <= 2) { out.pop(); if (!out.length) break; continue; }
    big.msgs.splice(0, 2); big.trimmed = true;
  }
  return out;
}

/* Planifie l'envoi des 3 conversations les plus récentes (+ clés si l'élève l'a demandé). */
export function schedule(state, delay = 5000) {
  pending = state;
  clearTimeout(timer);
  timer = setTimeout(flush, delay);
}
export async function flush() {
  clearTimeout(timer); timer = null;
  if (!ref || !pending) return;
  if (saving) { timer = setTimeout(flush, 1500); return; }
  const st = pending; pending = null; saving = true;
  const data = { convs: fit(st.convs.slice(0, CLOUD_CONVS)), prefs: st.prefs || {}, updated: serverTimestamp() };
  data.keys = st.prefs && st.prefs.sync ? (st.keys || []).map(k => ({ id: k.id, p: k.p, key: k.key, model: k.model || "", label: k.label || "" })) : [];
  try {
    await setDoc(ref, data);
    if (admin) for (const c of st.convs) {
      if (sent.get(c.id) === c.updated) continue;          // déjà à jour sur Firebase
      const one = fit([c])[0]; if (!one) continue;
      await setDoc(convRef(c.id), one);
      sent.set(c.id, c.updated);
    }
  }
  catch (e) { if (!pending) pending = st; timer = setTimeout(flush, 15000); }
  finally { saving = false; }
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });
window.addEventListener("pagehide", flush);
