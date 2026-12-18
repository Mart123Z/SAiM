/* SAiM : l'application (interface, conversations, clés d'API, mode conversation). */
import { samSVG, samState, startBlinking, setSamAnims, SAM_ANIMS } from "./sam.js?v=2";
import { createGate, SAM_ACCOUNT } from "./connexion.js?v=2";
import { PROVIDERS, byId, detect, identify, listModels, chat, explain, canSee, nativePdf } from "./providers.js";
import { fromFile, dataURL, blobOf, MAX_FILES } from "./attach.js";
import { Convs, Local, uidGen } from "./store.js";
import { KB, SEMESTERS } from "./kb.js";
import { buildRequest } from "./prompt.js";
import { renderMarkdown, speakable, scrub } from "./render.js";
import { createVoice, speak, stopSpeaking, isSpeaking, canListen, unlockSpeech } from "./voice.js?v=2";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const el = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const k in attrs) { const v = attrs[k]; if (v == null || v === false) continue; if (k === "class") e.className = v; else if (k === "text") e.textContent = v; else if (k === "html") e.innerHTML = v; else if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? "" : v); } kids.flat().forEach(c => c != null && e.append(c.nodeType ? c : document.createTextNode(c))); return e; };
const ICON = {
  copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>',
  redo: '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5"/></svg>',
  speak: '<svg viewBox="0 0 24 24"><path d="M4 10v4h4l5 4V6L8 10H4zM16.5 8.5a5 5 0 0 1 0 7"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  cloud: '<svg viewBox="0 0 24 24"><path d="M7 18h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.5 1.5A3.5 3.5 0 0 0 7 18z"/></svg>',
  device: '<svg viewBox="0 0 24 24"><rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/></svg>',
  pdf: '<svg viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>',
  cam: '<svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  file: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/></svg>'
};

/* ---------------- État ---------------- */
const S = { user: null, convs: [], cur: null, keys: [], active: null, prefs: {}, busy: null, voiceTurn: false, cloud: null };

/* ---------------- Démarrage ---------------- */
/* Écran de connexion commun (connexion.js, identique dans les 5 dépôts), avec SAM en logo */
const gateUI = createGate({
  el: $("#gate"),
  app: { key: "saim", name: "SAiM", sub: "Pose tes questions à SAM, ton assistant de révision." },
  mountLogo: el => { el.innerHTML = samSVG("draw s-idle"); el.addEventListener("click", () => samState(el, "wake")); },
  api: {
    signIn: (e, p) => cloud.signInEmail(e, p),
    createUser: (e, p) => cloud.createUser(e, p),
    setName: (u, n) => cloud.setName(u, n),
    resetPassword: e => cloud.resetPassword(e),
    signOut: () => cloud.signOutOnly()
  },
  onStudentCreated: (u, name) => cloud.initStudent(u, name),
  onError: () => samState($("#sg-logo"), "error")
});
$$(".acct-sam").forEach(a => a.href = SAM_ACCOUNT + "#mes-parents");
$("#btn-sam").innerHTML = samSVG("s-idle");
$("#convo-sam").innerHTML = samSVG("s-idle");
startBlinking();
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});

let cloud = null;
import("./cloud.js").then(m => {
  cloud = m;
  m.initCloud(onUser);
}).catch(() => gate("form", "Impossible de charger la connexion. Vérifie ta connexion internet puis recharge la page."));

function gate(state, msg) {
  document.documentElement.classList.add("locked");
  gateUI.show(state, msg);
}

async function onUser(u) {
  if (!u) {
    S.user = null; S.convs = []; S.cur = null;
    gate("form", "");
    return;
  }
  /* Compte parent : il n'a pas de conversations ; on l'envoie vers son espace parent */
  if (u.parent) { S.user = null; document.documentElement.classList.add("locked"); gateUI.parent({ email: u.email, displayName: u.displayName }); return; }
  gate("loading", "");
  S.user = u;
  S.prefs = Local.prefs(u.uid);
  KB.setSems(S.prefs.sems);
  setSamAnims(S.prefs.anim);
  S.keys = Local.keys(u.uid);
  S.active = Local.active(u.uid);
  $$(".acct-name").forEach(x => x.textContent = u.name);
  // Badge « Admin » à côté du nom, comme sur Admifreeble
  if (u.isAdmin) $$(".acct-name").forEach(x => x.insertAdjacentHTML("beforeend", '<span class="adm-badge" title="Compte administrateur">Admin</span>'));
  $("#avatar").textContent = u.name.slice(0, 1);
  // Lecture Firebase : les 3 dernières conversations (toutes pour le compte admin) + clés si synchronisées
  try {
    const d = await cloud.pull();
    if (d) {
      const local = await Convs.all(u.uid);
      for (const c of d.convs || []) {
        const l = local.find(x => x.id === c.id);
        if (!l || (c.updated || 0) > (l.updated || 0)) {
          // Les pièces jointes ne sont que sur l'appareil : on les remet sur les messages venus du compte.
          const keepAtt = new Map(((l && l.msgs) || []).filter(m => m.att && m.att.length).map(m => [m.r + m.ts, m.att]));
          const msgs = (c.msgs || []).map(m => keepAtt.has(m.r + m.ts) ? Object.assign({}, m, { att: keepAtt.get(m.r + m.ts) }) : m);
          await Convs.put(Object.assign({}, c, { msgs, uid: u.uid }));
        }
      }
      if (d.keys && d.keys.length) {
        S.prefs.sync = true;
        d.keys.forEach(k => { if (!S.keys.some(x => x.key === k.key)) S.keys.push({ id: k.id || uidGen(), p: k.p, key: k.key, model: k.model, label: k.label, models: [] }); });
        Local.setKeys(u.uid, S.keys); Local.setPrefs(u.uid, S.prefs);
      }
    }
  } catch (e) { toast("Hors ligne : historique de cet appareil seulement."); }
  S.convs = await Convs.all(u.uid);
  // Conversations commencées ailleurs sur cet appareil (post-it SAM d'Admifreeble) : recopiées sur le compte si besoin.
  if (S.convs.some(c => c.src && c.msgs.length)) pushCloud();
  if (S.active && !S.keys.some(k => k.id === S.active.key)) S.active = null;
  if (!S.active && S.keys.length) setActive(S.keys[0].id, S.keys[0].model);
  document.documentElement.classList.remove("locked");
  gateUI.show("off");
  $("#app").setAttribute("aria-hidden", "false");
  KB.load().then(() => { if (!S.cur || !S.cur.msgs.length) showHello(); }).catch(() => toast("Les cours n’ont pas pu être chargés."));
  updatePill();
  renderHistory();
  // Lien direct vers une conversation (« Ouvrir dans SAiM » depuis le post-it d'Admifreeble) : #c=identifiant
  const want = (location.hash.match(/^#c=([\w-]+)$/) || [])[1];
  if (want) history.replaceState(null, "", location.pathname + location.search);
  openConv(want && S.convs.some(c => c.id === want) ? want : S.convs[0] && S.convs[0].msgs.length && Date.now() - S.convs[0].updated < 6 * 3600e3 ? S.convs[0].id : null);
  refreshModelsQuietly();
}

/* ---------------- Clés & modèles ---------------- */
function saveKeys() {
  Local.setKeys(S.user.uid, S.keys.map(k => ({ id: k.id, p: k.p, key: k.key, model: k.model, label: k.label, models: k.models || [], err: k.err })));
  if (S.prefs.sync) pushCloud();
}
function setActive(keyId, model) {
  const k = S.keys.find(x => x.id === keyId); if (!k) return;
  if (model) k.model = model;
  S.active = { key: k.id, model: k.model };
  Local.setActive(S.user.uid, S.active);
  saveKeys(); updatePill();
}
function activeKey() { return S.active && S.keys.find(k => k.id === S.active.key) || null; }
const shortModel = m => String(m || "").replace(/^models\//, "").replace(/^[\w.-]+\//, "").replace(/-(latest|preview|instruct|versatile)$/i, "").replace(/:free$/, " (gratuit)");
function updatePill() {
  const k = activeKey(), pill = $("#btn-model");
  pill.classList.toggle("ok", !!k && !k.err);
  pill.classList.toggle("warn", !!k && !!k.err);
  $(".lbl", pill).textContent = k ? shortModel(k.model) : "Ajouter une clé";
  pill.title = k ? byId(k.p).name + " · " + k.model : "Ajouter une clé d’API";
}
async function refreshModelsQuietly() {
  for (const k of S.keys) {
    if (k.models && k.models.length && k.checked && Date.now() - k.checked < 3 * 864e5) continue;
    const p = byId(k.p); if (!p) continue;
    try { k.models = await listModels(p, k.key); k.checked = Date.now(); k.err = null; if (!k.model || !k.models.some(m => m.id === k.model)) k.model = k.models[0].id; }
    catch (e) { if (e.kind === "auth") k.err = explain(e, p); }
  }
  saveKeys(); updatePill();
}

/* ---------------- Conversations ---------------- */
function newConv() { return { id: uidGen(), uid: S.user.uid, title: "", created: Date.now(), updated: Date.now(), msgs: [] }; }
function openConv(id) {
  stopAll();
  S.cur = (id && S.convs.find(c => c.id === id)) || newConv();
  renderAll();
  renderHistory();
  closeDrawer();
  if (desk.matches && S.user) setTimeout(() => input.focus(), 50);
}
async function saveConv(c, push = true) {
  c.updated = Date.now();
  if (!c.title) { const f = c.msgs.find(m => m.r === "u"); if (f) c.title = (stripMode(f.t).replace(/\s+/g, " ").trim() || attTitle(f)).slice(0, 60); }
  if (!S.convs.includes(c)) S.convs.unshift(c);
  S.convs.sort((a, b) => b.updated - a.updated);
  await Convs.put(c);
  renderHistory();
  if (push) pushCloud();
}
function pushCloud() {
  if (!cloud || !S.user) return;
  cloud.schedule({ convs: S.convs.filter(c => c.msgs.length), prefs: { sync: !!S.prefs.sync }, keys: S.keys });
}
const MODE_RE = /^\[Mode exercice : ([^\]]+)\]\s*/;
const stripMode = t => String(t || "").replace(MODE_RE, "");

/* ---------------- Affichage des messages ---------------- */
const chatEl = $("#chat"), msgsEl = $("#msgs");
function renderAll() {
  msgsEl.innerHTML = "";
  if (!S.cur.msgs.length) { showHello(); return; }
  S.cur.msgs.forEach((m, i) => msgsEl.append(m.r === "u" ? userNode(m) : samNode(m, i)));
  requestAnimationFrame(() => chatEl.scrollTop = chatEl.scrollHeight);
}
const attTitle = m => { const a = (m.att || [])[0]; return a ? (a.k === "pdf" ? "📄 " + a.name.replace(/\.pdf$/i, "") : "📷 Photo") : (m.pj && m.pj.length ? "📎 Pièce jointe" : ""); };
function attNode(m) {
  if (m.att && m.att.length) return el("div", { class: "m-att" }, m.att.map(a => a.k === "img"
    ? el("button", { type: "button", class: "att-img", title: "Agrandir", "aria-label": "Agrandir la photo", onclick: () => showImage(a) }, el("img", { src: dataURL(a), alt: a.name, loading: "lazy", width: a.w, height: a.h }))
    : el("button", { type: "button", class: "att-pdf", title: "Ouvrir le PDF", onclick: () => openPdf(a), html: ICON.pdf }, el("span", {}, el("b", { text: a.name }), el("small", { text: a.n ? a.n + " page" + (a.n > 1 ? "s" : "") : "PDF" })))));
  if (m.pj && m.pj.length) return el("div", { class: "m-att" }, el("span", { class: "att-gone", text: "📎 " + (m.pj.length > 1 ? m.pj.length + " pièces jointes restées" : (m.pj[0] === "pdf" ? "PDF resté" : "Photo restée")) + " sur l’autre appareil" }));
  return null;
}
function showImage(a) {
  const box = el("div", { class: "lightbox", role: "dialog", "aria-label": a.name, onclick: () => box.remove() }, el("img", { src: dataURL(a), alt: a.name }));
  const esc = e => { if (e.key === "Escape") { box.remove(); document.removeEventListener("keydown", esc); } };
  document.addEventListener("keydown", esc);
  document.body.append(box);
}
function openPdf(a) {
  const url = URL.createObjectURL(blobOf(a));
  const w = window.open(url, "_blank", "noopener");
  if (!w) { const l = el("a", { href: url, download: a.name }); document.body.append(l); l.click(); l.remove(); }
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function userNode(m) {
  const at = attNode(m);
  if (at) { const wrap = el("div", { class: "m-user-wrap" }, at); if (m.t) wrap.append(userNode(Object.assign({}, m, { att: null, pj: null }))); return wrap; }
  const node = el("div", { class: "m-user" });
  const mm = MODE_RE.exec(m.t);
  if (mm) {
    const labels = { reponse: "La réponse", "réponse": "La réponse", detail: "Le détail", "détail": "Le détail", methode: "La méthode", "méthode": "La méthode" };
    node.append(el("div", { class: "chips" }, mm[1].split(/\s*\+\s*/).map(x => el("span", { class: "chip", text: labels[x.trim()] || x }))));
    const rest = stripMode(m.t); if (rest) node.append(el("div", { text: rest }));
  } else node.textContent = m.t;
  return node;
}
function samNode(m, i) {
  const body = el("div", { class: "m-body md" });
  const wrap = el("div", { class: "m-sam" }, el("div", { class: "who", html: samSVG() }), el("div", {}, body, footer(m, i)));
  m._cache = m._cache || new Map();
  if (m.err) body.replaceWith(errNode(m));
  else renderMarkdown(body, m.t, ctxFor(m, i));
  return wrap;
}
function ctxFor(m, i) {
  const later = S.cur.msgs.slice(i + 1).some(x => x.r === "u");
  return { cache: m._cache, choiceDone: later, onChoice: (modes) => sendMessage("[Mode exercice : " + modes.map(x => ({ reponse: "réponse", detail: "détail", methode: "méthode" }[x])).join(" + ") + "]") };
}
function footer(m, i) {
  const f = el("div", { class: "m-foot" });
  if (m.err) return f;
  f.append(el("button", { type: "button", title: "Copier", html: ICON.copy + "Copier", onclick: e => { navigator.clipboard && navigator.clipboard.writeText(m.t); flash(e.currentTarget, "Copié"); } }));
  f.append(el("button", { type: "button", title: "Écouter", html: ICON.speak + "Écouter", onclick: () => isSpeaking() ? stopSpeaking() : speak(speakable(m.t)) }));
  if (i === S.cur.msgs.length - 1) f.append(el("button", { type: "button", title: "Régénérer", html: ICON.redo + "Autre réponse", onclick: () => regenerate() }));
  if (m.model) f.append(el("span", { class: "m-meta", text: shortModel(m.model) }));
  return f;
}
function flash(btn, txt) { const o = btn.innerHTML; btn.lastChild.textContent = txt; setTimeout(() => btn.innerHTML = o, 1400); }
function errNode(m) {
  const box = el("div", { class: "m-err" }, el("b", { text: "SAM n’a pas pu répondre. " }), m.err);
  const row = el("div", { class: "row" });
  row.append(el("button", { type: "button", class: "btn-ghost", text: "Réessayer", onclick: () => regenerate() }));
  S.keys.filter(k => k.id !== (S.active && S.active.key)).slice(0, 2).forEach(k => row.append(el("button", { type: "button", class: "btn-ghost", text: "Essayer avec " + byId(k.p).name, onclick: () => { setActive(k.id); regenerate(); } })));
  row.append(el("button", { type: "button", class: "btn-ghost", text: "Changer de modèle", onclick: openPicker }));
  box.append(row);
  return box;
}
function showHello() {
  if (S.cur && S.cur.msgs.length) return;
  msgsEl.innerHTML = "";
  const name = S.user ? S.user.name : "";
  const hello = el("div", { class: "hello" }, el("div", { class: "big", html: samSVG("draw s-idle") }),
    el("h2", { text: "Salut" + (name ? " " + name : "") + ", moi c’est SAM !" }),
    el("p", { text: "Je connais tous les cours d’Admifreeble. Pose-moi une question, donne-moi un exercice ou demande-moi un QCM : je te dis toujours d’où vient la réponse." }));
  hello.append(el("div", { class: "sems-row" }, el("span", { text: "Je révise :" }), semPicker()));
  if (!S.keys.length) hello.append(el("div", { class: "needkey" }, el("b", { text: "Pour discuter, ajoute une clé d’API (gratuite)" }),
    el("p", { text: "Google Gemini ou Groq : 2 minutes, sans carte bancaire. Les clés restent sur ton appareil." }),
    el("button", { type: "button", class: "btn-main", text: "Ajouter une clé gratuite", onclick: () => openSettings("guide") })));
  const sug = [["Comprendre", "Explique-moi le modèle IS-LM avec un schéma"], ["Exercice", "Détermine le domaine de définition de f(x) = √((x−2)/(x+1))"],
    ["Situer", "Montre-moi sur une carte les comptoirs portugais en Asie"], ["S’entraîner", "Fais-moi un QCM sur les libertés publiques"],
    ["Retrouver", "Où est-ce qu’on a vu la courbe de Lorenz ?"], ["L’écosystème", "À quoi sert Scrollib et comment l’utiliser ?"]];
  hello.append(el("div", { class: "sugg" }, sug.map(([t, q]) => el("button", { type: "button", onclick: () => sendMessage(q) }, el("b", { text: t }), q))));
  msgsEl.append(hello);
}

/* ---------------- Envoi ---------------- */
const input = $("#input"), sendBtn = $("#btn-send");
function grow() { input.style.height = "auto"; input.style.height = Math.min(160, input.scrollHeight) + "px"; sendBtn.classList.toggle("ready", !!input.value.trim() || pending.some(x => x.att)); }
input.addEventListener("input", grow);
input.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing && !matchMedia("(pointer:coarse)").matches) { e.preventDefault(); submit(); } });
$("#ask").onsubmit = e => { e.preventDefault(); submit(); };
sendBtn.onclick = () => S.busy ? stopAll() : submit();
function submit() {
  const t = input.value.trim(), ready = pending.filter(x => x.att);
  if ((!t && !ready.length) || S.busy) return;
  if (pending.some(x => !x.att && !x.err)) { toast("Le fichier est encore en préparation…"); return; }
  const att = ready.map(x => x.att);
  if (att.length && !attOK(att)) return;
  input.value = ""; pending = []; renderTray(); grow();
  sendMessage(t, { att });
}

/* ---------------- Pièces jointes (photos, PDF) : gardées sur l'appareil seulement ---------------- */
let pending = [];   // [{ id, name, att?, err? }]
const tray = $("#tray"), camIn = $("#file-cam"), pickIn = $("#file-pick");
function addFiles(files) {
  files = [...(files || [])]; if (!files.length) return;
  if (!S.user) return;
  const room = MAX_FILES - pending.length;
  if (room <= 0) { toast(`${MAX_FILES} fichiers maximum par message.`); return; }
  if (files.length > room) toast(`${MAX_FILES} fichiers maximum par message : seuls les ${room} premiers sont gardés.`);
  files.slice(0, room).forEach(f => {
    const item = { id: uidGen(), name: f.name || "Photo", pdf: f.type === "application/pdf" || /\.pdf$/i.test(f.name || "") };
    pending.push(item);
    fromFile(f).then(a => { item.att = a; }, e => { item.err = e.message || "Fichier illisible."; toast(item.err); })
      .then(() => { if (item.err) pending = pending.filter(x => x !== item); renderTray(); grow(); });
  });
  renderTray(); grow();
}
function renderTray() {
  tray.innerHTML = "";
  tray.hidden = !pending.length;
  $("#ask").classList.toggle("has-att", !!pending.length);
  pending.forEach(x => {
    const a = x.att;
    const thumb = !a ? el("span", { class: "tr-wait", "aria-label": "Préparation…" })
      : a.k === "img" ? el("img", { src: dataURL(a), alt: "" }) : el("span", { class: "tr-pdf", html: ICON.pdf });
    tray.append(el("div", { class: "tr-item" + (a ? "" : " wait"), title: x.name }, thumb,
      x.pdf || (a && a.k === "pdf") ? el("span", { class: "tr-name", text: x.name.replace(/\.pdf$/i, "") }) : null,
      el("button", { type: "button", class: "tr-x", "aria-label": "Retirer " + x.name, html: ICON.x, onclick: () => { pending = pending.filter(y => y !== x); renderTray(); grow(); } })));
  });
}
/* Le modèle choisi peut-il lire ces pièces jointes ? Sinon on prévient avant d'envoyer. */
function attOK(att) {
  const k = activeKey(); if (!k) return true;
  const p = byId(k.p), see = canSee(p, k.model, (k.models || []).find(m => m.id === k.model));
  const needEyes = att.some(a => a.k === "img" || (a.k === "pdf" && !nativePdf(p) && !(a.text && a.text.replace(/--- Page \d+ ---/g, "").trim().length > 20)));
  if (see === false && needEyes) {
    const alt = S.keys.find(x => x.id !== k.id && canSee(byId(x.p), x.model, (x.models || []).find(m => m.id === x.model)) === true);
    toast(`${shortModel(k.model)} ne lit pas les ${att.some(a => a.k === "img") ? "photos" : "PDF scannés"}. ` + (alt ? "Choisis par exemple " + byId(alt.p).name + "." : "Prends un modèle Gemini (gratuit), par exemple."));
    openPicker();
    return false;
  }
  return true;
}
function attMenu() {
  if (!matchMedia("(pointer:coarse)").matches) { pickIn.click(); return; }
  const old = $(".att-menu"); if (old) { old.remove(); return; }
  const menu = el("div", { class: "att-menu", role: "menu" },
    el("button", { type: "button", role: "menuitem", html: ICON.cam + "Prendre une photo", onclick: () => { menu.remove(); camIn.click(); } }),
    el("button", { type: "button", role: "menuitem", html: ICON.file + "Photo ou PDF", onclick: () => { menu.remove(); pickIn.click(); } }));
  $("#composer").append(menu);
  setTimeout(() => document.addEventListener("pointerdown", function close(e) { if (!menu.contains(e.target)) { menu.remove(); document.removeEventListener("pointerdown", close); } }), 0);
}
$("#btn-att").onclick = attMenu;
[camIn, pickIn].forEach(inp => inp.onchange = () => { addFiles(inp.files); inp.value = ""; });
input.addEventListener("paste", e => { const f = [...((e.clipboardData && e.clipboardData.files) || [])]; if (f.length) { e.preventDefault(); addFiles(f); } });
document.addEventListener("dragover", e => { if (S.user && e.dataTransfer && [...e.dataTransfer.types].includes("Files")) { e.preventDefault(); document.body.classList.add("dropping"); } });
document.addEventListener("dragleave", e => { if (!e.relatedTarget) document.body.classList.remove("dropping"); });
document.addEventListener("drop", e => { document.body.classList.remove("dropping"); if (S.user && e.dataTransfer && e.dataTransfer.files.length) { e.preventDefault(); addFiles(e.dataTransfer.files); } });

async function sendMessage(text, opts = {}) {
  if (S.busy) return;
  if (!activeKey()) { toast("Ajoute d’abord une clé d’API."); openSettings(S.keys.length ? "keys" : "guide"); return; }
  if (msgsEl.querySelector(".hello")) msgsEl.innerHTML = "";
  const m = { r: "u", t: text, ts: Date.now() }; if (opts.voice) m.voice = 1; if (opts.att && opts.att.length) m.att = opts.att;
  S.cur.msgs.push(m);
  msgsEl.append(userNode(m));
  await saveConv(S.cur, false);
  answer(opts);
}
function regenerate() {
  if (S.busy) return;
  const last = S.cur.msgs[S.cur.msgs.length - 1];
  if (last && last.r === "a") S.cur.msgs.pop();
  renderAll();
  answer({ voice: S.voiceTurn });
}

async function answer(opts = {}) {
  const k = activeKey(), p = k && byId(k.p);
  if (!k) return;
  await KB.load().catch(() => {});
  setSam("think");
  const perso = await readPerso();
  const conv = S.cur;
  const a = { r: "a", t: "", ts: Date.now(), model: k.model, _cache: new Map() };
  const node = samNode(Object.assign({}, a, { t: "" }), conv.msgs.length);
  const body = $(".m-body", node); body.classList.add("pending", "cursor"); body.textContent = "";
  $(".m-foot", node).hidden = true;
  samState($(".who", node), "write");
  msgsEl.append(node); scrollDown(true);
  const ctl = new AbortController();
  S.busy = ctl; sendBtn.classList.add("busy"); setSam("think");
  const see = canSee(p, k.model, (k.models || []).find(x => x.id === k.model));
  const { system, messages } = buildRequest(conv, { eco: S.prefs.eco, voice: !!opts.voice, name: S.user.name, perso, agenda: perso.agenda, native: nativePdf(p), vision: see !== false });
  const sentAtt = messages.some(x => x.att && x.att.length);
  let raf = 0;
  const paint = () => { raf = 0; body.classList.remove("pending"); renderMarkdown(body, a.t, { cache: a._cache, choiceDone: true }); body.classList.add("cursor"); scrollDown(); };
  try {
    await chat({ provider: p, key: k.key, model: k.model, system, messages, signal: ctl.signal,
      onText: (_, all) => { a.t = all; if (!raf) raf = requestAnimationFrame(paint); } });
    if (!a.t.trim()) throw Object.assign(new Error("Réponse vide"), { kind: "empty" });
  } catch (e) {
    if (e.name === "AbortError") { if (!a.t) a.t = "_(Réponse arrêtée.)_"; }
    else {
      a.err = e.kind === "empty" ? "Le modèle a renvoyé une réponse vide. Réessaie ou change de modèle." : explain(e, p);
      if (sentAtt && (e.kind === "bad" || e.kind === "model" || e.kind === "format")) a.err += " Ce modèle ne sait peut-être pas lire les photos ou les PDF : essaie un modèle Gemini, qui les lit.";
      if (e.kind === "auth") { k.err = a.err; saveKeys(); updatePill(); }
    }
  } finally {
    cancelAnimationFrame(raf);
    S.busy = null; sendBtn.classList.remove("busy"); setSam(null);
  }
  if (conv !== S.cur) { if (!a.err) { conv.msgs.push(stripTmp(a)); saveConv(conv); } return; }
  const idx = conv.msgs.length;
  if (!a.err) conv.msgs.push(stripTmp(a)); else samState($("#btn-sam"), "error");
  const fresh = a.err ? el("div", { class: "m-sam" }, el("div", { class: "who", html: samSVG() }), errNode(a)) : samNode(conv.msgs[idx], idx);
  if (!a.err) conv.msgs[idx]._cache = a._cache;
  node.replaceWith(fresh);
  if (!a.err) { await saveConv(conv); samState($("#btn-sam"), "happy"); }
  scrollDown();
  if (opts.voice && !a.err) talkBack(a.t);
  else if (opts.voice) setConvo("idle", "Je n’ai pas pu répondre. Touche-moi pour réessayer.");
}
/* Notes Mieseg et progression Admifreeble : lues seulement si l'élève l'a autorisé (Réglages › Préférences).
   undefined = non autorisé ; null = autorisé mais illisible (hors ligne…). */
async function readPerso() {
  const p = {};
  if (!cloud || !S.user) return p;
  const tasks = [], wait = pr => Promise.race([pr, new Promise((_, no) => setTimeout(() => no(new Error("délai")), 5000))]);
  if (S.prefs.useMieseg) tasks.push(wait(cloud.readMieseg()).then(v => { p.mieseg = v || []; }, () => { p.mieseg = null; }));
  if (S.prefs.useAdmi) tasks.push(wait(cloud.readAdmi()).then(v => { p.admi = v || {}; }, () => { p.admi = null; }));
  /* Agenda (Ultra) : cours Outlook, dates Admifreeble, dates perso et dates ajoutées par SAM */
  tasks.push(wait(import("./agenda.js?v=2").then(async A => { const v = await A.loadAll(); p.agenda = { ok: !!v.ok, text: A.promptText(v), rule: A.AGENDA_RULE }; })).catch(() => {}));
  await Promise.all(tasks);
  // Objectif choisi dans Mieseg : même origine (mart123z.github.io), donc même localStorage sur cet appareil.
  let t = NaN; try { t = parseFloat(String(localStorage.getItem("objectif") || "").replace(",", ".")); } catch (e) {}
  p.target = Number.isFinite(t) && t >= 0 && t <= 20 ? t : 10;
  return p;
}
const stripTmp = a => { const o = { r: a.r, t: a.t, ts: a.ts, model: a.model }; return o; };
function stopAll() { if (S.busy) S.busy.abort(); stopSpeaking(); voice.cancel(); }
let stick = true;
chatEl.addEventListener("scroll", () => { stick = chatEl.scrollHeight - chatEl.scrollTop - chatEl.clientHeight < 120; });
function scrollDown(force) { if (force || stick) chatEl.scrollTop = chatEl.scrollHeight; }
function setSam(state) { samState($("#btn-sam"), state || "idle"); if (!$("#convo").hidden) samState($("#convo-sam"), state || "idle"); }

/* ---------------- Mode conversation (on parle à SAM) ---------------- */
const voice = createVoice({
  onInterim: t => setConvo("listen", "« " + t + " »"),
  onFinal: t => { setConvo("think", "« " + t + " »"); S.voiceTurn = true; sendMessage(t, { voice: true }); },
  onState: st => {
    if (st === "listen") setConvo("listen", "Je t’écoute…");
    else if (st === "denied") setConvo("idle", "Autorise le micro pour parler à SAM (réglages du navigateur).");
    else if (st === "nospeech") setConvo("idle", "Je n’ai rien entendu. Touche-moi pour réessayer.");
    else setConvo("idle", "Touche SAM pour parler");
  }
});
function setConvo(state, text) {
  const b = $("#convo-sam");
  samState(b, state === "idle" ? "idle" : state);
  b.classList.toggle("on", state === "listen");
  if (text != null) $("#convo-status").textContent = text;
}
$("#btn-sam").onclick = () => {
  unlockSpeech();
  samState($("#btn-sam"), "wake");
  setTimeout(enterConvo, 380);
};
function enterConvo() {
  $("#app").classList.add("talking"); $("#convo").hidden = false;
  samState($("#convo-sam"), "wake");
  $("#convo-mute").setAttribute("aria-pressed", String(!S.prefs.voice));
  if (!canListen) setConvo("idle", "La dictée vocale n’existe pas sur ce navigateur (essaie Chrome ou Safari). Tu peux écrire avec le clavier.");
  else setConvo("idle", "Touche SAM pour parler");
}
function exitConvo() { S.pendingSay = null; voice.cancel(); stopSpeaking(); $("#app").classList.remove("talking"); $("#convo").hidden = true; S.voiceTurn = false; input.focus(); }
$("#convo-keyboard").onclick = exitConvo;
$("#convo-mute").onclick = () => { S.prefs.voice = !S.prefs.voice; Local.setPrefs(S.user.uid, S.prefs); $("#convo-mute").setAttribute("aria-pressed", String(!S.prefs.voice)); $("#pref-voice").checked = S.prefs.voice; if (!S.prefs.voice) stopSpeaking(); };
$("#convo-sam").onclick = () => {
  unlockSpeech();
  if (S.pendingSay) { const say = S.pendingSay; S.pendingSay = null; sayNow(say); return; }
  if (S.busy) { stopAll(); setConvo("idle", "Réponse arrêtée."); return; }
  if (isSpeaking()) { stopSpeaking(); setConvo("idle", "Touche SAM pour parler"); return; }
  if (voice.listening) { voice.stop(); return; }
  if (!activeKey()) { openSettings("guide"); return; }
  if (!canListen) { samState($("#convo-sam"), "wake"); return; }
  voice.listen(navigator.language && /^(en|es)/.test(navigator.language) ? navigator.language : "fr-FR");
};
function talkBack(text) {
  if (!S.prefs.voice) { setConvo("idle", "Touche SAM pour répondre"); return; }
  sayNow(speakable(text));
}
function sayNow(say) {
  setConvo("think", "SAM va te répondre…");
  speak(say, { onStart: () => setConvo("speak", "SAM te répond…"),
    onBlocked: () => { S.pendingSay = say; setConvo("idle", "Touche SAM pour entendre sa réponse"); },
    onEnd: () => {
    setConvo("idle", "Touche SAM pour parler");
    if (!$("#convo").hidden && canListen && S.voiceTurn) setTimeout(() => { if (!S.busy && !isSpeaking() && !$("#convo").hidden) voice.listen(); }, 350);
  } });
}

/* ---------------- Tiroir (historique) ---------------- */
const drawer = $("#drawer"), scrim = $("#scrim");
const desk = matchMedia("(min-width: 1024px)");
const sideKey = "saim-side-closed";
try { if (localStorage.getItem(sideKey) === "1") document.documentElement.classList.add("side-closed"); } catch (e) {}
function toggleSide(force) {
  const closed = force != null ? force : !document.documentElement.classList.contains("side-closed");
  document.documentElement.classList.toggle("side-closed", closed);
  try { localStorage.setItem(sideKey, closed ? "1" : "0"); } catch (e) {}
  drawer.setAttribute("aria-hidden", String(closed));
}
function syncDesk() {
  drawer.setAttribute("aria-hidden", String(desk.matches ? document.documentElement.classList.contains("side-closed") : !drawer.classList.contains("open")));
  input.placeholder = desk.matches ? input.dataset.deskPlaceholder : "Demande à SAM…";
}
desk.addEventListener("change", syncDesk);
$("#side-toggle").onclick = () => toggleSide(true);
function openDrawer() { drawer.classList.add("open"); drawer.setAttribute("aria-hidden", "false"); scrim.hidden = false; $("#btn-drawer").setAttribute("aria-expanded", "true"); renderHistory(); }
function closeDrawer() { drawer.classList.remove("open"); if (!desk.matches) drawer.setAttribute("aria-hidden", "true"); scrim.hidden = true; $("#btn-drawer").setAttribute("aria-expanded", "false"); }
$("#btn-drawer").onclick = () => desk.matches ? toggleSide(false) : openDrawer(); scrim.onclick = closeDrawer;
syncDesk();
$("#btn-new").onclick = () => openConv(null);
$("#drawer-new").onclick = () => openConv(null);
document.addEventListener("keydown", e => {
  if (e.key === "Escape") { closeDrawer(); closeSheets(); return; }
  const mod = e.metaKey || e.ctrlKey, typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement && document.activeElement.tagName);
  if (mod && e.shiftKey && e.key.toLowerCase() === "o") { e.preventDefault(); openConv(null); input.focus(); }          // nouvelle conversation
  else if (mod && e.key.toLowerCase() === "b" && desk.matches) { e.preventDefault(); toggleSide(); }                    // panneau
  else if (mod && e.key.toLowerCase() === "k") { e.preventDefault(); if (desk.matches) toggleSide(false); else openDrawer(); $("#kb-search").focus(); }   // chercher une notion
  else if (e.key === "/" && !typing && !mod) { e.preventDefault(); input.focus(); }
});
let tx0 = null;
document.addEventListener("touchstart", e => { const t = e.touches[0]; tx0 = (t.clientX < 22 && !drawer.classList.contains("open")) || drawer.classList.contains("open") ? { x: t.clientX, y: t.clientY, open: drawer.classList.contains("open") } : null; }, { passive: true });
document.addEventListener("touchend", e => { if (!tx0) return; const t = e.changedTouches[0], dx = t.clientX - tx0.x, dy = Math.abs(t.clientY - tx0.y); if (dy < 60) { if (!tx0.open && dx > 60) openDrawer(); if (tx0.open && dx < -70) closeDrawer(); } tx0 = null; }, { passive: true });

function renderHistory() {
  $("#conv-title").textContent = S.cur && S.cur.title ? S.cur.title : "";
  const box = $("#history"); box.innerHTML = "";
  const list = S.convs.filter(c => c.msgs.length);
  if (!list.length) { box.append(el("p", { class: "h-empty", text: "Tes conversations apparaîtront ici." })); return; }
  const item = c => {
    const b = el("div", { class: "h-item" + (S.cur && c.id === S.cur.id ? " on" : ""), role: "button", tabindex: "0", title: c.title },
      el("span", { class: "ttl", text: c.title || "Conversation" }), c.src === "admi" ? el("span", { class: "h-src", title: "Commencée depuis un post-it d’Admifreeble", text: "Admifreeble" }) : null);
    b.onclick = e => { if (!e.target.closest(".del")) openConv(c.id); };
    b.onkeydown = e => { if (e.key === "Enter") openConv(c.id); };
    const del = el("button", { type: "button", class: "del", "aria-label": "Supprimer cette conversation", html: ICON.x });
    del.onclick = async () => {
      if (!del.dataset.sure) { del.dataset.sure = "1"; del.style.opacity = 1; del.style.background = "var(--red-s)"; del.style.color = "var(--red)"; setTimeout(() => { delete del.dataset.sure; del.style.background = ""; del.style.color = ""; }, 2500); return; }
      await Convs.del(c.id); S.convs = S.convs.filter(x => x !== c); cloud.drop([c.id]); pushCloud();
      if (S.cur && S.cur.id === c.id) openConv(null); else renderHistory();
      toast("Conversation supprimée");
    };
    b.append(del); return b;
  };
  const top = cloud && cloud.isAdmin() ? list : list.slice(0, cloud ? cloud.CLOUD_CONVS : 3), rest = list.slice(top.length);
  box.append(el("div", { class: "h-grp", html: ICON.cloud + "Sur ton compte" }), ...top.map(item));
  if (rest.length) box.append(el("div", { class: "h-grp", html: ICON.device + "Sur cet appareil" }), ...rest.map(item));
}

/* Recherche locale d'une notion (sans IA, gratuite) */
let qT = null;
$("#kb-search").addEventListener("input", e => { clearTimeout(qT); qT = setTimeout(() => kbSearch(e.target.value), 160); });
async function kbSearch(q) {
  const box = $("#kb-results");
  if (q.trim().length < 2) { box.hidden = true; return; }
  await KB.load();
  const hits = KB.search(q, { k: 8, perChapter: 1 });
  box.innerHTML = ""; box.hidden = false;
  if (!hits.length) { box.append(el("p", { class: "h-empty", text: "Rien trouvé dans les cours de " + KB.sems.map(n => "S" + n).join(", ") + "." })); return; }
  const words = q.toLowerCase().split(/\s+/).filter(w => w.length > 2);
  hits.forEach(hh => {
    const info = KB.chapter(hh.ch); if (!info) return;
    const t = hh.t.replace(/\s+/g, " "); const i = Math.max(0, words.map(w => t.toLowerCase().indexOf(w)).filter(x => x >= 0).sort((a, b) => a - b)[0] - 40 || 0);
    const snip = el("span"); snip.textContent = (i > 0 ? "…" : "") + t.slice(i, i + 160) + "…";
    box.append(el("a", { class: "kbr", href: KB.link(hh.ch), target: "_blank", rel: "noopener", style: `--cc:${info.c.color}` },
      el("small", { text: info.c.short + " · " + info.ch.label }), el("b", { text: info.ch.title + (hh.s ? " › " + hh.s : "") }), snip));
  });
  box.append(el("button", { type: "button", class: "btn-ghost wide", text: "Demander à SAM", onclick: () => { closeDrawer(); sendMessage("Est-ce que la notion « " + q.trim() + " » a été vue en cours ? Où ?"); } }));
}

/* ---------------- Réglages ---------------- */
function openSettings(tab = "keys") {
  closeDrawer();
  $("#sheet").hidden = false; selectTab(tab);
  renderKeys(); renderGuide(); renderPrefs();
}
function closeSheets() { $$(".sheet").forEach(x => x.hidden = true); }
$$(".sheet").forEach(sh => { sh.addEventListener("click", e => { if (e.target === sh || e.target.closest("[data-close]")) sh.hidden = true; }); });
$("#btn-settings").onclick = () => openSettings("keys");
function selectTab(t) { $$("#sheet [role=tab]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.tab === t))); $$("#sheet [data-panel]").forEach(p => p.hidden = p.dataset.panel !== t); }
$$("#sheet [role=tab]").forEach(b => b.onclick = () => selectTab(b.dataset.tab));

const keyInput = $("#key-input"), detectEl = $("#key-detect");
keyInput.addEventListener("input", () => {
  const c = detect(keyInput.value);
  detectEl.className = "detect";
  detectEl.innerHTML = "";
  if (!keyInput.value.trim()) return;
  if (!c.length) { detectEl.textContent = keyInput.value.trim().length < 20 ? "…" : "Fournisseur non reconnu. Vérifie la clé."; return; }
  detectEl.append("Fournisseur détecté : ", el("b", { text: c.map(p => p.name).join(" ou ") }), c.length > 1 ? " (vérification à l’ajout)" : "");
});
$("#key-form").onsubmit = async e => {
  e.preventDefault();
  const key = keyInput.value.trim(); if (!key) return;
  if (S.keys.some(k => k.key === key)) { detectEl.textContent = "Cette clé est déjà enregistrée."; return; }
  const btn = $("#key-add"); btn.disabled = true; detectEl.className = "detect"; detectEl.textContent = "Vérification de la clé…";
  try {
    const { provider, models } = await identify(key);
    const k = { id: uidGen(), p: provider.id, key, model: models[0].id, models, checked: Date.now(), label: "" };
    S.keys.push(k); keyInput.value = "";
    setActive(k.id, k.model);
    detectEl.textContent = ""; detectEl.append("✅ Clé ", el("b", { text: provider.name }), " ajoutée · " + models.length + " modèle" + (models.length > 1 ? "s" : "") + " disponible" + (models.length > 1 ? "s" : "") + ".");
    renderKeys(); samState($("#btn-sam"), "happy");
    if (S.cur && !S.cur.msgs.length) showHello();
  } catch (err) {
    const c = detect(key)[0];
    detectEl.className = "detect bad"; detectEl.textContent = explain(err, c);
  } finally { btn.disabled = false; }
};
function renderKeys() {
  const box = $("#keys"); box.innerHTML = "";
  if (!S.keys.length) { box.append(el("p", { class: "hint", text: "Aucune clé pour l’instant. Va dans « Où trouver une clé ? » : Google Gemini et Groq sont gratuits." })); return; }
  S.keys.forEach(k => {
    const p = byId(k.p); if (!p) return;
    const on = S.active && S.active.key === k.id;
    const sel = el("select", { "aria-label": "Modèle " + p.name });
    const models = k.models && k.models.length ? k.models : [{ id: k.model, name: k.model }];
    models.forEach(m => sel.append(el("option", { value: m.id, text: shortModel(m.id) + (m.free ? " · gratuit" : "") + (m === models[0] ? " (conseillé)" : "") })));
    sel.value = k.model;
    sel.onchange = () => { k.model = sel.value; if (on) setActive(k.id, k.model); else saveKeys(); };
    const card = el("div", { class: "kcard" + (on ? " on" : "") },
      el("div", { class: "row1" }, el("span", { class: "logo", style: `--pc:${p.color}`, text: p.short }),
        el("span", { class: "nm" }, el("b", { text: p.name + " " }), el("small", { text: k.key.slice(0, 6) + "…" + k.key.slice(-4) })),
        el("span", { class: "tag" + (p.free ? "" : " paid"), text: p.free ? "Gratuit" : "Payant" }),
        el("button", { type: "button", class: "x", "aria-label": "Supprimer la clé " + p.name, html: ICON.x, onclick: () => {
          if (!confirmBtn(card)) return;
          S.keys = S.keys.filter(x => x !== k);
          if (on) { S.active = null; if (S.keys[0]) setActive(S.keys[0].id); else { Local.setActive(S.user.uid, null); updatePill(); } }
          saveKeys(); renderKeys(); } })),
      el("div", { class: "row2" }, sel, on ? el("span", { class: "use", text: "✓ Utilisée" }) : el("button", { type: "button", class: "btn-ghost", text: "Utiliser", onclick: () => { setActive(k.id, k.model); renderKeys(); } })),
      k.err ? el("div", { class: "st bad", text: k.err }) : null);
    box.append(card);
  });
}
function confirmBtn(card) { if (card.dataset.sure) return true; card.dataset.sure = 1; toast("Touche encore × pour supprimer la clé"); setTimeout(() => delete card.dataset.sure, 3000); return false; }
function renderGuide() {
  const box = $("#guide"); if (box.childElementCount) return;
  const block = list => list.map(p => {
    const d = el("details", { class: "guide-p" },
      el("summary", {}, el("span", { class: "logo", style: `--pc:${p.color};width:34px;height:34px;border-radius:10px;display:grid;place-items:center;color:#fff;font-weight:800;font-size:14px;background:${p.color}`, text: p.short }),
        el("span", { class: "nm" }, el("b", { text: p.name }), el("small", { text: p.best || (p.free ? "Gratuit" : "Payant") })),
        el("span", { class: "tag" + (p.free ? "" : " paid"), text: p.free ? "Gratuit" : "Payant" })),
      el("ol", {}, p.steps.map(t => el("li", { text: t }))),
      el("a", { href: p.url, target: "_blank", rel: "noopener", class: "btn-ghost", style: "display:inline-block;text-decoration:none;color:var(--ink);margin-top:4px", text: "Ouvrir " + p.where + " ↗" }),
      el("div", { class: "lim", text: p.limits }));
    return d;
  });
  box.append(el("div", { class: "guide-sec", text: "Gratuits" }), ...block(PROVIDERS.filter(p => p.free)),
    el("div", { class: "guide-sec", text: "Payants (à l’usage)" }), ...block(PROVIDERS.filter(p => !p.free)),
    el("p", { class: "hint", style: "margin-top:14px", text: "Astuce : ajoute deux clés gratuites (par exemple Gemini et Groq). Quand une limite gratuite est atteinte, SAM te propose de passer sur l’autre en un clic." }));
  box.querySelector("details").open = true;
}
/* ---------------- Semestres (1 à 6, plusieurs possibles) ---------------- */
function semPicker() {
  const box = el("div", { class: "sems", role: "group", "aria-label": "Semestres révisés" });
  const count = KB.catalog ? KB.countBySem() : null;
  SEMESTERS.forEach(n => {
    const soon = count && !count[n];
    box.append(el("label", { title: soon ? "Semestre " + n + " : pas encore de cours sur Admifreeble" : "Semestre " + n + (count && !KB.hasContent(n) ? " : matières listées, fiches à venir" : "") },
      el("input", { type: "checkbox", value: n, checked: S.prefs.sems.includes(n), onchange: e => setSem(n, e.target) }),
      "S" + n, soon ? el("small", { text: "bientôt" }) : null));
  });
  return box;
}
function setSem(n, box) {
  let list = S.prefs.sems.filter(x => x !== n);
  if (box.checked) list.push(n);
  if (!list.length) { box.checked = true; toast("Garde au moins un semestre coché."); return; }
  S.prefs.sems = list.sort((a, b) => a - b);
  Local.setPrefs(S.user.uid, S.prefs); KB.setSems(S.prefs.sems);
  $$(".sems input").forEach(i => { i.checked = S.prefs.sems.includes(+i.value); });   // garde les deux sélecteurs d'accord
  const empty = KB.catalog && !S.prefs.sems.some(KB.hasContent), wait = KB.catalog && !empty ? S.prefs.sems.filter(x => !KB.hasContent(x)) : [];
  toast(empty ? "Fiches du " + S.prefs.sems.map(x => "S" + x).join(", ") + " à venir : SAM t’aidera sans elles en attendant."
    : "SAM révise " + S.prefs.sems.map(x => "S" + x).join(" + ") + (wait.length ? " (fiches du " + wait.map(x => "S" + x).join(", ") + " à venir)" : ""));
  if ($("#kb-search").value.trim()) $("#kb-search").dispatchEvent(new Event("input"));
}
function renderSems() { const box = $("#pref-sems"); box.replaceWith(Object.assign(semPicker(), { id: "pref-sems" })); }

/* Animations de SAM : une version au choix pour chaque état */
function renderAnims() {
  const box = $("#anim-rows"); box.innerHTML = "";
  Object.entries(SAM_ANIMS).forEach(([st, def]) => {
    const prev = el("div", { class: "anim-prev", html: samSVG() });
    const seg = el("div", { class: "anim-seg", role: "group", "aria-label": def.label });
    Object.entries(def.v).forEach(([k, name]) => seg.append(el("button", { type: "button", "aria-pressed": String((S.prefs.anim || {})[st] === k), onclick: e => {
      S.prefs.anim = Object.assign({ listen: "A", speak: "A", write: "A" }, S.prefs.anim, { [st]: k });
      Local.setPrefs(S.user.uid, S.prefs); setSamAnims(S.prefs.anim);
      $$("button", seg).forEach(b => b.setAttribute("aria-pressed", String(b === e.currentTarget)));
    } }, el("b", { text: k }), el("span", { text: name }))));
    box.append(el("div", { class: "anim-row" }, prev, el("div", { class: "anim-txt" }, el("b", { text: def.label }), seg)));
    samState(prev, st);
  });
}
function renderPrefs() {
  renderSems();
  renderAnims();
  $("#pref-eco").checked = !!S.prefs.eco; $("#pref-voice").checked = S.prefs.voice !== false; $("#pref-sync").checked = !!S.prefs.sync;
  $("#pref-mieseg").checked = !!S.prefs.useMieseg; $("#pref-admi").checked = !!S.prefs.useAdmi;
  const E = window.ECOSYSTEM || {};
  const eco = $("#eco-links"); if (!eco.childElementCount) [["Admifreeble", "Les cours, fiches, flashcards et QCM", E.admifreeble], ["Scrollib", "Réviser en scrollant, comme sur TikTok", E.scrollib], ["Mieseg", "Calculer ses moyennes", E.mieseg]]
    .forEach(([n, d, u]) => u && eco.append(el("a", { href: u, target: "_blank", rel: "noopener" }, el("b", { text: n + " ↗" }), el("small", { text: d }))));
  $("#hist-info").textContent = `${S.convs.filter(c => c.msgs.length).length} conversation(s). ` + (cloud && cloud.isAdmin() ? "Compte admin : toutes sont enregistrées sur ton compte." : "Les 3 dernières sont sur ton compte, les autres sur cet appareil.");
}
$("#pref-eco").onchange = e => { S.prefs.eco = e.target.checked; Local.setPrefs(S.user.uid, S.prefs); };
$("#pref-mieseg").onchange = e => { S.prefs.useMieseg = e.target.checked; Local.setPrefs(S.user.uid, S.prefs); if (cloud) cloud.forgetPerso(); toast(S.prefs.useMieseg ? "SAM peut maintenant lire tes notes Mieseg." : "SAM ne lit plus tes notes Mieseg."); };
$("#pref-admi").onchange = e => { S.prefs.useAdmi = e.target.checked; Local.setPrefs(S.user.uid, S.prefs); if (cloud) cloud.forgetPerso(); toast(S.prefs.useAdmi ? "SAM peut maintenant voir ta progression Admifreeble." : "SAM ne voit plus ta progression Admifreeble."); };
$("#pref-voice").onchange = e => { S.prefs.voice = e.target.checked; Local.setPrefs(S.user.uid, S.prefs); };
$("#pref-sync").onchange = e => { S.prefs.sync = e.target.checked; Local.setPrefs(S.user.uid, S.prefs); pushCloud(); toast(S.prefs.sync ? "Tes clés seront retrouvées sur tes autres appareils." : "Clés retirées de ton compte (gardées sur cet appareil)."); };
$("#btn-clear").onclick = async e => {
  const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = "Confirmer ?"; setTimeout(() => { delete b.dataset.sure; b.textContent = "Tout effacer"; }, 3000); return; }
  cloud.drop(S.convs.map(c => c.id)); await Convs.clear(S.user.uid); S.convs = []; pushCloud(); openConv(null); renderPrefs(); toast("Historique effacé");
};
$("#btn-logout").onclick = async () => { closeSheets(); stopAll(); await cloud.logout(); location.reload(); };

/* Sélecteur rapide de modèle */
$("#btn-model").onclick = openPicker;
$("#picker-manage").onclick = () => { $("#picker").hidden = true; openSettings("keys"); };
function openPicker() {
  if (!S.keys.length) { openSettings("guide"); return; }
  const box = $("#picker-list"); box.innerHTML = "";
  S.keys.forEach(k => {
    const p = byId(k.p); if (!p) return;
    const on = S.active && S.active.key === k.id;
    box.append(el("button", { type: "button", class: "pk" + (on ? " on" : ""), onclick: () => { setActive(k.id); openPicker(); } },
      el("span", { class: "logo", style: `--pc:${p.color}`, text: p.short }), el("span", {}, el("b", { text: p.name }), el("small", { text: shortModel(k.model) })),
      el("span", { class: "tag" + (p.free ? "" : " paid"), text: p.free ? "Gratuit" : "Payant" })));
    if (on && k.models && k.models.length > 1) box.append(el("div", { class: "pk-models" }, k.models.slice(0, 10).map(m => el("button", { type: "button", class: m.id === k.model ? "on" : "", text: shortModel(m.id), onclick: () => { setActive(k.id, m.id); openPicker(); } }))));
  });
  $("#picker").hidden = false;
}

/* ---------------- Divers ---------------- */
let toastT = null;
function toast(t) { const x = $("#toast"); x.textContent = t; x.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => x.classList.remove("on"), 2600); }
window.addEventListener("online", () => toast("De retour en ligne"));

/* Retour sur l'onglet : une conversation a peut-être été commencée depuis un post-it d'Admifreeble (même appareil). */
document.addEventListener("visibilitychange", async () => {
  if (document.visibilityState !== "visible" || !S.user || S.busy) return;
  try {
    const list = await Convs.all(S.user.uid);
    let fresh = false;
    S.convs = list.map(c => { if (!S.cur || c.id !== S.cur.id) return c; if (c.updated > S.cur.updated) { Object.assign(S.cur, c); fresh = true; } return S.cur; });
    if (fresh) renderAll();
    if (S.cur && S.cur.msgs.length && !S.convs.includes(S.cur)) S.convs.unshift(S.cur);
    S.convs.sort((a, b) => b.updated - a.updated);
    renderHistory();
  } catch (e) {}
});
window.addEventListener("hashchange", () => {
  const want = (location.hash.match(/^#c=([\w-]+)$/) || [])[1];
  if (want && S.user && S.convs.some(c => c.id === want)) { history.replaceState(null, "", location.pathname + location.search); openConv(want); }
});
