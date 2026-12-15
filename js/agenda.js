/* Agenda personnel (abonnement Ultra et compte administrateur) — partagé par SAiM et Admifreeble.
   Admifreeble le charge depuis SAiM (même origine mart123z.github.io), comme les autres modules de SAM.

   Trois sources, affichées ensemble dans le calendrier d'Admifreeble et lues par SAM :
   - les dates publiées par l'admin (collection events, gérée par Admifreeble) ;
   - le calendrier Outlook de l'élève : lien iCal (.ics) relu à chaque ouverture via le relais
     Cloudflare (RELAIS ci-dessous). Le calendrier n'est JAMAIS enregistré sur Firebase :
     seul le lien l'est (document users/{uid}/agenda/_ics), pour le retrouver sur tous les appareils ;
   - les dates perso de l'élève et celles ajoutées par SAM : users/{uid}/agenda/{id}
     { date, time, end, title, type, course, note, src: "perso" | "sam", ts }.

   Les règles Firestore réservent users/{uid}/agenda à son propriétaire, s'il est Ultra ou admin. */
import { getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, collection, doc, getDoc, getDocs, setDoc, addDoc, deleteDoc, writeBatch }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

/* Adresse du relais Cloudflare (voir relais-calendrier/LISEZ-MOI.txt dans le dépôt Admifreeble).
   Vide : le calendrier Outlook est désactivé, les dates perso marchent quand même. */
export const RELAIS = "https://admifreeble-calendrier.martinziegler2007.workers.dev/";
const ADMIN = "mat";
export const TYPES = { exam: "Examen", rendu: "Rendu / devoir", cours: "Cours / TD", revision: "Révision", info: "Info" };
const ICS_ID = "_ics";
const PAST_DAYS = 31, FUTURE_DAYS = 240;        // fenêtre d'événements Outlook gardée en mémoire (~8 mois)

const pad = n => String(n).padStart(2, "0");
export const ymd = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const hm = d => pad(d.getHours()) + ":" + pad(d.getMinutes());
const ctx = () => { const app = getApp(); const u = getAuth(app).currentUser; return { db: getFirestore(app), u }; };
const nameOf = u => String((u && u.email) || "").split("@")[0];

/* ---------- Accès : admin, ou abonnement Ultra actif ---------- */
let accessCache = null;
export async function access() {
  const { db, u } = ctx();
  if (!u) return { ok: false, why: "signin" };
  if (accessCache && accessCache.uid === u.uid && Date.now() - accessCache.at < 5 * 60e3) return accessCache.v;
  let v;
  if (nameOf(u) === ADMIN) v = { ok: true, admin: true };
  else {
    try {
      const s = await getDoc(doc(db, "abonnements", u.uid)), a = s.exists() ? s.data() : {};
      const fin = a.fin && (a.fin.toDate ? a.fin.toDate() : new Date(a.fin));   /* abonnement offert : date de fin */
      v = a.plan === "ultra" && a.statut !== "expire" && !(fin && !isNaN(fin) && fin < new Date()) ? { ok: true } : { ok: false, why: "ultra" };
    } catch (e) { v = { ok: false, why: "ultra" }; }
  }
  accessCache = { uid: u.uid, at: Date.now(), v };
  return v;
}

/* ---------- Dates perso et lien iCal (Firestore) ---------- */
const col = () => { const { db, u } = ctx(); return collection(db, "users", u.uid, "agenda"); };
export async function readMine() {
  const qs = await getDocs(col());
  let ics = "";
  const list = [];
  qs.forEach(d => { if (d.id === ICS_ID) ics = String(d.data().url || ""); else list.push(Object.assign({ id: d.id }, d.data())); });
  return { list: list.filter(e => /^\d{4}-\d{2}-\d{2}$/.test(e.date || "")), ics };
}
export async function setIcs(url) {
  const { u } = ctx(); const clean = normalizeUrl(url);
  if (!clean) throw new Error("Ce lien ne ressemble pas à un lien de calendrier (.ics).");
  await setDoc(doc(ctx().db, "users", u.uid, "agenda", ICS_ID), { url: clean, ts: Date.now() });
  icsCache = null;
  return clean;
}
export async function clearIcs() { const { db, u } = ctx(); await deleteDoc(doc(db, "users", u.uid, "agenda", ICS_ID)); icsCache = null; }
export async function removeEvent(id) { const { db, u } = ctx(); if (id && id !== ICS_ID) await deleteDoc(doc(db, "users", u.uid, "agenda", id)); }

/* Chapitres liés (identifiants du catalogue, ex. "scratch-4") : liste ou texte "scratch-4, scratch-5". */
export function cleanChs(v) {
  const arr = Array.isArray(v) ? v : typeof v === "string" ? v.split(/[\s,;]+/) : [];
  return [...new Set(arr.map(x => String(x && (x.ch || x.id) || x).trim().toLowerCase()).filter(x => /^[a-z0-9]+-[a-z0-9-]{1,30}$/.test(x)))].slice(0, 12);
}
const withChs = e => { const c = cleanChs(e.chs || e.chapitres || e.chapters); return c.length ? { chs: c } : {}; };   /* champ seulement s'il y a des chapitres */
/* Nettoie un événement (venu d'un formulaire ou de SAM) avant de l'enregistrer. */
export function cleanEvent(e, src) {
  const s = (v, n) => String(v == null ? "" : v).trim().slice(0, n);
  const date = s(e.date, 10), time = s(e.time || e.heure, 5), end = s(e.end || e.fin, 5);
  const title = s(e.title || e.titre, 140);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(new Date(date + "T12:00")) || !title) return null;
  let type = s(e.type, 20).toLowerCase(); if (!TYPES[type]) type = /exam|partiel/.test(type) ? "exam" : /r[ée]vis/.test(type) ? "revision" : "info";
  return { date, time: /^\d{2}:\d{2}$/.test(time) ? time : "", end: /^\d{2}:\d{2}$/.test(end) ? end : "", title, type,
    course: s(e.course || e.matiere || e.matière, 30).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9-]/g, ""), note: s(e.note, 1000), src: src === "sam" ? "sam" : "perso", ts: Date.now(), ...withChs(e) };
}
export async function addEvents(list, src) {
  const { db, u } = ctx();
  const ok = (list || []).map(e => cleanEvent(e, src)).filter(Boolean).slice(0, 60);
  if (!ok.length) throw new Error("Aucune date valable à ajouter.");
  const b = writeBatch(db);
  ok.forEach(e => b.set(doc(collection(db, "users", u.uid, "agenda")), e));
  await b.commit();
  return ok.length;
}
export async function addEvent(e, src) { const c = cleanEvent(e, src); if (!c) throw new Error("La date et le titre sont obligatoires."); const r = await addDoc(col(), c); return r.id; }

/* ---------- Calendrier Outlook (iCal) via le relais ---------- */
export function normalizeUrl(u) {
  let x = String(u || "").trim().replace(/^webcals?:\/\//i, "https://");
  try { const p = new URL(x); return p.protocol === "https:" && x.length <= 1500 ? p.href : ""; } catch (e) { return ""; }
}
let icsCache = null;
export async function fetchIcs(url, maxAge = 60e3) {
  if (!url) return { events: [], at: 0 };
  if (!RELAIS) throw new Error("Le relais du calendrier n’est pas encore configuré.");
  if (icsCache && icsCache.url === url && Date.now() - icsCache.at < maxAge) return icsCache;
  const r = await fetch(RELAIS + (RELAIS.includes("?") ? "&" : "?") + "url=" + encodeURIComponent(url), { cache: "no-store" });
  const t = await r.text();
  if (!r.ok) throw new Error(r.status === 403 ? "Ce lien n’est pas accepté (seuls Outlook, Google et iCloud le sont)." : "Le calendrier n’a pas pu être lu (" + r.status + "). Vérifie le lien.");
  icsCache = { url, at: Date.now(), events: parseIcs(t) };
  return icsCache;
}

/* Lecteur iCal : événements simples, journées entières, répétitions (RRULE), exceptions (EXDATE)
   et occurrences modifiées (RECURRENCE-ID). Les heures avec fuseau (TZID) sont prises telles quelles,
   comme heure de Paris ; les heures en UTC (…Z) sont converties en heure locale. */
export function parseIcs(text, from, to) {
  const now = new Date(); now.setHours(0, 0, 0, 0);
  from = from || new Date(now.getTime() - PAST_DAYS * 864e5); to = to || new Date(now.getTime() + FUTURE_DAYS * 864e5);
  const lines = String(text).replace(/\r\n?/g, "\n").replace(/\n[ \t]/g, "").split("\n");
  const raw = []; let cur = null, depth = 0;
  for (const l of lines) {
    if (l === "BEGIN:VEVENT") { cur = {}; depth = 0; continue; }
    if (!cur) continue;
    if (l.startsWith("BEGIN:")) { depth++; continue; }               // VALARM…
    if (l.startsWith("END:")) { if (l === "END:VEVENT" && !depth) { raw.push(cur); cur = null; } else depth--; continue; }
    if (depth) continue;
    const i = l.indexOf(":"); if (i < 0) continue;
    const head = l.slice(0, i).split(";"), name = head[0].toUpperCase(), val = l.slice(i + 1);
    const params = {}; head.slice(1).forEach(p => { const k = p.indexOf("="); if (k > 0) params[p.slice(0, k).toUpperCase()] = p.slice(k + 1); });
    (cur[name] = cur[name] || []).push({ val, params });
  }
  const unesc = s => String(s || "").replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1").replace(/\s+/g, " ").trim();
  const dt = p => {
    if (!p) return null;
    const v = p.val.trim(), m = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
    if (!m) return null;
    if (!m[4]) return { d: new Date(+m[1], +m[2] - 1, +m[3]), allDay: true };
    if (m[7]) return { d: new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0))), allDay: false };
    return { d: new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)), allDay: false };
  };
  const key = d => ymd(d) + "T" + hm(d);
  const one = (x, n) => x[n] && x[n][0];
  const overrides = new Map();                                        // UID → Map(clé d'occurrence → événement)
  raw.forEach(x => { const r = one(x, "RECURRENCE-ID"), uid = one(x, "UID"); if (r && uid) { const d = dt(r); if (d) { if (!overrides.has(uid.val)) overrides.set(uid.val, new Map()); overrides.get(uid.val).set(key(d.d), x); } } });

  const out = [];
  const push = (x, start, dur, allDay) => {
    if (/CANCELLED/i.test((one(x, "STATUS") || {}).val || "")) return;
    const end = new Date(start.getTime() + dur);
    if (end < from || start > to) return;
    const title = unesc((one(x, "SUMMARY") || {}).val) || "(Sans titre)";
    out.push({ date: ymd(start), time: allDay ? "" : hm(start), end: allDay ? "" : hm(end),
      endDate: allDay ? ymd(new Date(end.getTime() - 1)) : ymd(end), title: title.slice(0, 160),
      loc: unesc((one(x, "LOCATION") || {}).val).slice(0, 120), src: "ics", type: guessType(title, allDay) });
  };
  raw.forEach(x => {
    if (one(x, "RECURRENCE-ID")) return;                              // traité avec son événement principal
    const s = dt(one(x, "DTSTART")); if (!s) return;
    const e = dt(one(x, "DTEND"));
    let dur = e ? e.d - s.d : s.allDay ? 864e5 : 0;
    const durP = one(x, "DURATION"); if (!e && durP) dur = isoDur(durP.val);
    if (!(dur >= 0)) dur = 0;
    const uid = (one(x, "UID") || {}).val, ov = uid && overrides.get(uid);
    const rr = one(x, "RRULE");
    if (!rr) { push(x, s.d, dur, s.allDay); return; }
    const ex = new Set();
    (x.EXDATE || []).forEach(p => p.val.split(",").forEach(v => { const d = dt({ val: v, params: p.params }); if (d) ex.add(s.allDay ? ymd(d.d) : key(d.d)); }));
    expand(rr.val, s.d, to, d => {
      const k = key(d);
      if (ex.has(s.allDay ? ymd(d) : k)) return;
      const o = ov && ov.get(k);
      if (o) { const os = dt(one(o, "DTSTART")) || { d, allDay: s.allDay }, oe = dt(one(o, "DTEND")); push(o, os.d, oe ? oe.d - os.d : dur, os.allDay); ov.delete(k); }
      else push(x, d, dur, s.allDay);
    });
  });
  overrides.forEach(m => m.forEach(o => { const os = dt(one(o, "DTSTART")); if (os) { const oe = dt(one(o, "DTEND")); push(o, os.d, oe ? oe.d - os.d : 0, os.allDay); } }));
  return out.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}
function isoDur(v) {
  const m = String(v).match(/^-?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/); if (!m) return 0;
  return ((+m[1] || 0) * 7 * 864e5) + ((+m[2] || 0) * 864e5) + ((+m[3] || 0) * 36e5) + ((+m[4] || 0) * 6e4) + ((+m[5] || 0) * 1e3);
}
const WD = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
/* Répétitions : DAILY, WEEKLY (BYDAY), MONTHLY (jour du mois, ou BYDAY « 2TU »), YEARLY ; INTERVAL, COUNT, UNTIL. */
function expand(rule, start, to, cb) {
  const R = {}; rule.split(";").forEach(p => { const [k, v] = p.split("="); if (k && v) R[k.toUpperCase()] = v; });
  const freq = R.FREQ, iv = Math.max(1, +R.INTERVAL || 1), count = +R.COUNT || 0;
  let until = to;
  if (R.UNTIL) { const m = R.UNTIL.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/); if (m) { const u = m[7] ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 23), +(m[5] || 59), +(m[6] || 59))) : new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 23), +(m[5] || 59), +(m[6] || 59)); if (u < until) until = u; } }
  const byday = (R.BYDAY || "").split(",").filter(Boolean).map(s => { const m = s.match(/^([+-]?\d+)?(MO|TU|WE|TH|FR|SA|SU)$/); return m ? { n: m[1] ? +m[1] : 0, wd: WD[m[2]] } : null; }).filter(Boolean);
  const at = (y, mo, d) => new Date(y, mo, d, start.getHours(), start.getMinutes(), start.getSeconds());
  let n = 0, guard = 0;
  const emit = d => { if (d < start || d > until) return d <= until; if (count && n >= count) return false; n++; cb(d); return true; };
  if (freq === "DAILY") {
    for (let d = new Date(start); d <= until && guard++ < 3000; d = at(d.getFullYear(), d.getMonth(), d.getDate() + iv)) if (!emit(d)) break;
  } else if (freq === "WEEKLY") {
    const days = byday.length ? byday.map(b => b.wd) : [start.getDay()];
    const mon = at(start.getFullYear(), start.getMonth(), start.getDate() - ((start.getDay() + 6) % 7));
    outer: for (let w = mon; w <= until && guard++ < 1500; w = at(w.getFullYear(), w.getMonth(), w.getDate() + 7 * iv)) {
      for (const wd of days.slice().sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))) {
        const d = at(w.getFullYear(), w.getMonth(), w.getDate() + ((wd + 6) % 7));
        if (d < start) continue;
        if (!emit(d)) break outer;
      }
    }
  } else if (freq === "MONTHLY" || freq === "YEARLY") {
    const step = freq === "YEARLY" ? 12 * iv : iv;
    for (let k = 0; guard++ < 600; k += step) {
      const y = start.getFullYear(), mo = start.getMonth() + k, first = at(y, mo, 1);
      if (first > until) break;
      let cands;
      if (byday.length && freq === "MONTHLY") {
        cands = [];
        const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
        byday.forEach(b => {
          const all = []; for (let d = 1; d <= last; d++) { const x = at(first.getFullYear(), first.getMonth(), d); if (x.getDay() === b.wd) all.push(x); }
          if (!b.n) cands.push(...all); else { const x = b.n > 0 ? all[b.n - 1] : all[all.length + b.n]; if (x) cands.push(x); }
        });
        cands.sort((a, b) => a - b);
      } else {
        const d = at(first.getFullYear(), first.getMonth(), +(R.BYMONTHDAY || start.getDate()));
        cands = d.getMonth() === first.getMonth() ? [d] : [];
      }
      let stop = false; for (const d of cands) if (!emit(d)) { stop = true; break; }
      if (stop) break;
    }
  } else cb(start);
}
const KEY_RE = /\b(exam|examen|partiel|partiels|midterm|final|finals|contr[ôo]le|ds|test|quiz|oral|soutenance|rendu|deadline|évaluation|evaluation|assessment)\b/i;
function guessType(t, allDay) { return /\b(exam|examen|partiel|midterm|final|contr[ôo]le|ds|évaluation|evaluation|assessment|oral|soutenance)\b/i.test(t) ? "exam" : /\b(rendu|deadline)\b/i.test(t) ? "rendu" : allDay ? "info" : "cours"; }

/* ---------- Rappels (tâches) : users/{uid}/rappels/{id} ---------- */
export async function readRappels() {
  const { db, u } = ctx();
  const qs = await getDocs(collection(db, "users", u.uid, "rappels"));
  return qs.docs.map(d => Object.assign({ id: d.id }, d.data())).filter(t => t.title);
}
export function cleanRappel(e, src) {
  const s = (v, n) => String(v == null ? "" : v).trim().slice(0, n);
  const title = s(e.title || e.titre, 200); if (!title) return null;
  const due = s(e.due || e.echeance || e.échéance || e.date, 10), time = s(e.time || e.heure, 5);
  const prio = Math.max(0, Math.min(3, Math.round(+(e.prio != null ? e.prio : e.priorite != null ? e.priorite : e.priorité) || 0)));
  const ev = e.eval != null ? e.eval : e.evaluation != null ? e.evaluation : e.évaluation;
  return { title, note: s(e.note, 2000), course: s(e.course || e.matiere || e.matière, 30).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9-]/g, ""),
    due: /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : "", time: /^\d{2}:\d{2}$/.test(time) ? time : "", prio, eval: ev === true || ev === "oui" || ev === 1,
    dur: Math.max(0, Math.min(600, Math.round(+(e.dur || e.duree || e.durée) || 0))), done: false, src: src === "sam" ? "sam" : "perso", ts: Date.now(), ...withChs(e) };
}
export async function addRappels(list, src) {
  const { db, u } = ctx();
  const ok = (list || []).map(e => cleanRappel(e, src)).filter(Boolean).slice(0, 60);
  if (!ok.length) throw new Error("Aucun rappel valable à ajouter.");
  const b = writeBatch(db);
  ok.forEach(e => b.set(doc(collection(db, "users", u.uid, "rappels")), e));
  await b.commit();
  return ok.length;
}

/* ---------- Tout charger d'un coup (SAM) ---------- */
let allCache = null;
export async function loadAll(maxAge = 3 * 60e3) {
  const a = await access();
  if (!a.ok) return { ok: false, why: a.why };
  const { u } = ctx();
  if (allCache && allCache.uid === u.uid && Date.now() - allCache.at < maxAge) return allCache.v;
  const mine = await readMine();
  let ics = [], icsErr = "";
  if (mine.ics) { try { ics = (await fetchIcs(mine.ics, maxAge)).events; } catch (e) { icsErr = e.message || "illisible"; } }
  let pub = [];
  try { const qs = await getDocs(collection(ctx().db, "events")); pub = qs.docs.map(d => Object.assign({ src: "admin" }, d.data())); } catch (e) {}
  let tasks = [];
  try { tasks = await readRappels(); } catch (e) {}
  const v = { ok: true, mine: mine.list, hasIcs: !!mine.ics, ics, icsErr, pub, tasks };
  allCache = { uid: u.uid, at: Date.now(), v };
  return v;
}
export function forget() { allCache = null; }

/* ---------- Texte pour SAM ---------- */
export function promptText(a) {
  if (!a) return "";
  if (!a.ok) return "AGENDA ET RAPPELS DE L’ÉLÈVE : non disponibles (fonctions réservées à l’abonnement Ultra). Si l’élève te demande de lire son emploi du temps ou ses rappels, d’ajouter des dates à son calendrier ou de planifier ses devoirs, explique que c’est possible avec Ultra (calendrier et onglet Rappels d’Admifreeble, ou page Abonnements) ; tu peux quand même l’aider à faire un plan dans la conversation. N’écris pas de bloc ```agenda ni ```rappels.";
  const today = ymd(new Date()), soon = ymd(new Date(Date.now() + 14 * 864e5));
  const day = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString("fr-FR", { weekday: "short", day: "2-digit", month: "2-digit", year: s.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric" }); };
  const tm = e => e.time ? e.time + (e.end ? "–" + e.end : "") + " " : "";
  const src = { ics: "Outlook", admin: "Admifreeble", perso: "perso", sam: "ajouté par SAM" };
  const all = [].concat(a.ics || [], a.pub || [], a.mine || []).filter(e => (e.endDate || e.date) >= today).sort((x, y) => (x.date + (x.time || "")).localeCompare(y.date + (y.time || "")));
  const label = e => tm(e) + e.title + (e.endDate && e.endDate > e.date ? " (jusqu’au " + day(e.endDate) + ")" : "") + (e.loc ? " (" + e.loc + ")" : "") + (e.src !== "ics" ? " [" + (TYPES[e.type] || "Info") + " · " + src[e.src] + "]" : "") + (e.note ? " — " + e.note.slice(0, 160) : "") + (e.chs && e.chs.length ? " {chapitres : " + e.chs.join(", ") + "}" : "");
  const near = all.filter(e => e.date <= soon), byDay = new Map();
  near.forEach(e => { if (!byDay.has(e.date)) byDay.set(e.date, []); byDay.get(e.date).push(label(e)); });
  const far = all.filter(e => e.date > soon && (e.src !== "ics" || KEY_RE.test(e.title))).slice(0, 120);
  const lastIcs = (a.ics || []).filter(e => e.date >= today).slice(-1)[0];
  const L = ["AGENDA DE L’ÉLÈVE (abonnement Ultra ; lecture à jour). Sources : emploi du temps Outlook" + (a.hasIcs ? (a.icsErr ? " (illisible pour le moment : " + a.icsErr + ")" : "") : " (pas encore relié)") + ", dates publiées sur Admifreeble, dates perso de l’élève et dates que tu as ajoutées."];
  L.push("14 prochains jours :" + (byDay.size ? "" : " rien de prévu."));
  byDay.forEach((v, d) => L.push("- " + day(d) + " : " + v.join(" ; ")));
  L.push("Ensuite, dates importantes (examens, rendus, dates perso et dates ajoutées) :" + (far.length ? "" : " aucune pour l’instant."));
  far.forEach(e => L.push("- " + day(e.date) + " : " + label(e)));
  if (lastIcs) L.push("Dernier cours Outlook connu : " + day(lastIcs.date) + ".");
  const P = ["", "basse", "moyenne", "haute"];
  const open = (a.tasks || []).filter(t => !t.done).sort((x, y) => ((x.due || "9999") + (x.time || "")).localeCompare((y.due || "9999") + (y.time || "")) || (y.prio || 0) - (x.prio || 0)).slice(0, 150);
  const doneN = (a.tasks || []).filter(t => t.done).length;
  L.push("\nRAPPELS DE L’ÉLÈVE (travail à faire, onglet Rappels d’Admifreeble) : " + open.length + " à faire" + (doneN ? ", " + doneN + " terminés" : "") + (open.length ? " :" : "."));
  open.forEach(t => L.push("- " + t.title + " — " + [t.course ? "matière " + t.course : "", t.due ? "pour le " + day(t.due) + (t.time ? " " + t.time : "") + (t.due < today ? " (EN RETARD)" : "") : "sans échéance", t.prio ? "priorité " + P[t.prio] : "", t.eval ? "ÉVALUATION" : "", t.dur ? "≈ " + t.dur + " min" : "durée non estimée", t.src === "sam" ? "ajouté par SAM" : ""].filter(Boolean).join(" · ") + (t.note ? " — " + String(t.note).slice(0, 200) : "") + (t.chs && t.chs.length ? " {chapitres : " + t.chs.join(", ") + "}" : "")));
  return L.join("\n");
}
export const AGENDA_RULE = `AJOUTER DES DATES AU CALENDRIER D’ADMIFREEBLE : quand l’élève te demande un planning de révision, te donne une date d’examen ou de rendu, ou accepte que tu l’ajoutes, mets un bloc
\`\`\`agenda
{"evenements":[{"date":"AAAA-MM-JJ","heure":"HH:MM","fin":"HH:MM","titre":"Révision Scratch · ch. 4 à 6","type":"revision","matiere":"scratch","chapitres":["scratch-4","scratch-5","scratch-6"],"note":"Fiches puis QCM des chapitres 4 à 6"}]}
\`\`\`
type : revision, exam, rendu, cours ou info ; matiere : début des identifiants de chapitre (eco, droit, maths…) ou vide ; heure, fin et note facultatives. chapitres : TOUJOURS la liste des identifiants exacts du CATALOGUE pour chaque chapitre à travailler dans ce créneau, un par chapitre (« chapitres 4 à 6 » → ["scratch-4","scratch-5","scratch-6"]) ; l’élève y verra un lien vers chacun. Laisse la liste vide seulement si aucun chapitre ne correspond. L’élève voit les dates et un bouton pour les ajouter : rien n’est ajouté sans son clic. Place les révisions sur des créneaux libres (évite ses cours), étale-les jusqu’à l’examen, 40 dates au plus par bloc, et n’ajoute jamais ses cours Outlook (déjà dans le calendrier). Les dates que tu ajoutes s’affichent dans une couleur à part.
PLANIFIER LES DEVOIRS (RAPPELS) : si l’élève te demande de planifier ses devoirs (« je veux avoir tout fini pour vendredi »), fais un rétroplanning : pars de l’échéance de chaque rappel (ou de la date qu’il te donne), découpe le travail en créneaux précis d’après la durée estimée (« 15 min : finir l’exercice 3 », « 2 × 25 min pour le dossier »), place-les sur ses créneaux libres entre ses cours, les plus urgents et prioritaires d’abord, avec une marge avant chaque échéance et les évaluations préparées sur plusieurs jours (révision espacée). Si une durée manque, estime-la et dis-le. Écris chaque créneau dans le bloc agenda avec "heure" et "fin" exactes et le titre du rappel dans "titre" (ex. "15 min · Exercice 3 maths"), et résume le plan en quelques lignes. Pour une ÉVALUATION, propose les exercices précis d’Admifreeble (QCM, flashcards, exercices corrigés des chapitres concernés, voir le CATALOGUE) dans les créneaux, et un bloc source avec "qcm": true.
AJOUTER DES RAPPELS : si l’élève te dicte du travail à faire, propose de l’ajouter à ses rappels avec un bloc
\`\`\`rappels
{"rappels":[{"titre":"Exercices 4 à 7 p. 154","matiere":"maths","chapitres":["maths-2"],"echeance":"AAAA-MM-JJ","heure":"","priorite":2,"evaluation":false,"duree":30,"note":""}]}
\`\`\`
priorite : 0 (aucune) à 3 (haute) ; duree en minutes ; echeance, heure et note facultatives ; chapitres : identifiants du CATALOGUE concernés (un lien par chapitre). L’élève les ajoute d’un clic.`;
