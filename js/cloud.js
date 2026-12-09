/* Compte (mêmes identifiants qu'Admifreeble et Scrollib) et sauvegarde légère sur Firebase.
   Consommation Firebase (offre gratuite Spark : 50 000 lectures et 20 000 écritures par jour) :
   - ouverture de SAiM : 1 lecture (document saim/{uid}) ;
   - après chaque réponse de SAM : au plus 1 écriture, regroupée (une toutes les 5 secondes au maximum) ;
   - seules les 3 conversations les plus récentes sont envoyées ; les autres restent sur l'appareil. */
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, serverTimestamp }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const DOMAIN = "fiches-ieseg.example.com";   // adresse fictive commune aux 3 sites : aucun e-mail n'est envoyé
export const CLOUD_CONVS = 3;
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

export function initCloud(onUser) {
  const cfg = window.FIREBASE_CONFIG;
  app = initializeApp(cfg);
  auth = getAuth(app); fdb = getFirestore(app);
  onAuthStateChanged(auth, user => {
    ref = user ? doc(fdb, "saim", user.uid) : null;
    onUser(user ? { uid: user.uid, name: (user.email || "").split("@")[0] } : null);
  });
}
export async function login(name, pass) {
  const n = String(name || "").trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,24}$/.test(n)) throw { code: "auth/invalid-email" };
  await signInWithEmailAndPassword(auth, n + "@" + DOMAIN, pass);
}
export async function logout() { await flush(); await signOut(auth); }

/* Lecture unique à l'ouverture. */
export async function pull() {
  if (!ref) return null;
  const snap = await getDoc(ref);
  return snap.exists() ? snap.data() : null;
}

/* Conversation → version compacte pour le compte (pas de texte gigantesque). */
function compact(c) {
  return { id: c.id, title: String(c.title || "").slice(0, 120), created: c.created, updated: c.updated,
    msgs: (c.msgs || []).map(m => { const o = { r: m.r, t: String(m.t || "").slice(0, 24000) }; if (m.ts) o.ts = m.ts; if (m.model) o.model = String(m.model).slice(0, 80); if (m.voice) o.voice = 1; return o; }) };
}
function fit(convs) {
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
  try { await setDoc(ref, data); }
  catch (e) { if (!pending) pending = st; timer = setTimeout(flush, 15000); }
  finally { saving = false; }
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });
window.addEventListener("pagehide", flush);
