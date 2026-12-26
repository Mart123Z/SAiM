/* Affichage des réponses de SAM : Markdown + LaTeX + couleurs + encadrés + boîte à outils
   (sources, choix d'exercice, carte du monde, graphiques, frise, schémas, QCM, tableaux de variations).
   Rien n'est généré en image par l'IA : tout est dessiné ici, en HTML/SVG, à partir d'un petit texte. */
import { KB } from "./kb.js";

const COLORS = { rouge: "red", bleu: "blue", vert: "green", orange: "orange", violet: "purple", or: "gold", gris: "grey", rose: "pink", turquoise: "teal",
  red: "red", blue: "blue", green: "green", purple: "purple", gold: "gold", grey: "grey", gray: "grey", pink: "pink", teal: "teal", jaune: "gold", yellow: "gold", noir: "ink", black: "ink" };
const PALETTE = ["blue", "red", "green", "orange", "purple", "teal", "gold", "pink", "grey"];
export const col = (c, i = 0) => {
  if (typeof c === "string" && /^#[0-9a-f]{3,8}$/i.test(c)) return c;
  const k = COLORS[String(c || "").toLowerCase()] || PALETTE[i % PALETTE.length];
  return k === "ink" ? "var(--ink)" : `var(--${k})`;
};
const colSoft = (c, i = 0) => { const v = col(c, i); return v.startsWith("var(--") && v !== "var(--ink)" ? v.replace(")", "-s)") : "var(--soft)"; };
const SPECIAL = new Set(["source", "sources", "choix", "carte", "map", "graphique", "graph", "chart", "frise", "timeline", "schema", "schéma", "mermaid", "qcm", "quiz", "variations", "signes", "agenda", "rappels"]);
const CALLOUTS = { definition: "Définition", theoreme: "Théorème", propriete: "Propriété", formule: "Formule", methode: "Méthode", exemple: "Exemple",
  attention: "Attention", piege: "Piège", astuce: "Astuce", retenir: "À retenir", resume: "En résumé", date: "Date clé", contexte: "Contexte" };

const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const k in attrs) { const v = attrs[k]; if (v == null || v === false) continue; if (k === "class") e.className = v; else if (k === "text") e.textContent = v; else if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (k === "style") e.style.cssText = v; else e.setAttribute(k, v === true ? "" : v); }
  kids.flat().forEach(c => c != null && e.append(c.nodeType ? c : document.createTextNode(c)));
  return e;
};
const SVGNS = "http://www.w3.org/2000/svg";
const s = (tag, attrs = {}, ...kids) => { const e = document.createElementNS(SVGNS, tag); for (const k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]); kids.flat().forEach(c => c != null && e.append(c.nodeType ? c : document.createTextNode(c))); return e; };

/* Ce que SAM n'a pas le droit d'afficher, même si le modèle se trompe. */
export function scrub(t) {
  return String(t || "")
    .replace(/https?:\/\/(www\.)?(github\.com|raw\.githubusercontent\.com|gist\.github\.com)\/\S*/gi, "[lien retiré]")
    .replace(/https?:\/\/[\w.-]*(firebaseio|firebaseapp|firestore\.googleapis)\.com\S*/gi, "[lien retiré]")
    .replace(/\bmart123z\b(?!\.github\.io)/gi, "[retiré]")
    .replace(/AIza[0-9A-Za-z_-]{35}/g, "[clé masquée]").replace(/\bAQ\.[0-9A-Za-z_.-]{20,}/g, "[clé masquée]")
    .replace(/\b(sk-(ant-|or-v1-|proj-)?|gsk_|csk-|xai-|hf_)[0-9A-Za-z_-]{20,}/g, "[clé masquée]")
    .replace(/[\w.+-]+@fiches-ieseg\.example\.com/gi, "[retiré]");
}

/* ---------------- LaTeX ---------------- */
function tex(src, display) {
  try { return window.katex.renderToString(src, { displayMode: display, throwOnError: false, strict: "ignore", output: "html", trust: false }); }
  catch (e) { return `<code>${esc(src)}</code>`; }
}
function texInto(el, str) {
  const t = String(str == null ? "" : str);
  if (/\$[^$]+\$/.test(t)) { el.innerHTML = window.DOMPurify.sanitize(t.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/).map(p => p.startsWith("$$") ? tex(p.slice(2, -2), true) : p.startsWith("$") && p.length > 2 ? tex(p.slice(1, -1), false) : esc(p)).join("")); }
  else if (/\\[a-zA-Z]+|[\^_]/.test(t) && !/\s{2,}/.test(t) && t.length < 80) el.innerHTML = window.DOMPurify.sanitize(tex(t, false));
  else el.textContent = t;
  return el;
}

/* ---------------- Markdown ---------------- */
let mdReady = false;
const blocks = [];   // contenu des blocs spéciaux du rendu en cours
function setupMarked() {
  if (mdReady) return; mdReady = true;
  const M = window.marked;
  M.use({
    gfm: true, breaks: false,
    extensions: [
      { name: "callout", level: "block", start: src => { const i = src.search(/^:::/m); return i < 0 ? undefined : i; },
        tokenizer(src) {
          const m = /^:::[ \t]*([a-zA-Zéèê]+)[ \t]*([^\n]*)\n([\s\S]*?)(?:\n:::[ \t]*(?:\n|$)|$)/.exec(src);
          if (!m) return;
          const type = m[1].toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
          return { type: "callout", raw: m[0], kind: CALLOUTS[type] ? type : "retenir", title: m[2].trim(), tokens: this.lexer.blockTokens(m[3]) };
        },
        renderer(t) { return `<div class="call ${t.kind}"><div class="call-t">${esc(t.title || CALLOUTS[t.kind])}</div>${this.parser.parse(t.tokens)}</div>`; } },
      { name: "blockMath", level: "block", start: src => { const i = src.search(/\$\$|\\\[/); return i < 0 ? undefined : i; },
        tokenizer(src) { const m = /^(?:\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\])[ \t]*(?:\n|$)/.exec(src); if (m) return { type: "blockMath", raw: m[0], text: (m[1] || m[2]).trim() }; },
        renderer(t) { return tex(t.text, true); } },
      { name: "inlineMath", level: "inline", start: src => { const i = src.search(/\$|\\\(/); return i < 0 ? undefined : i; },
        tokenizer(src) {
          let m = /^\$\$([^$]+?)\$\$/.exec(src); if (m) return { type: "inlineMath", raw: m[0], text: m[1], display: true };
          m = /^\$(?!\s)((?:\\\$|[^$\n])+?)(?<!\s)\$(?![0-9])/.exec(src); if (m) return { type: "inlineMath", raw: m[0], text: m[1] };
          m = /^\\\(([\s\S]+?)\\\)/.exec(src); if (m) return { type: "inlineMath", raw: m[0], text: m[1] };
        },
        renderer(t) { return tex(t.text, !!t.display); } },
      { name: "color", level: "inline", start: src => { const i = src.indexOf("{{"); return i < 0 ? undefined : i; },
        tokenizer(src) {
          const m = /^\{\{\s*([a-zA-Zé]+)\s*:([\s\S]+?)\}\}/.exec(src);
          if (m && COLORS[m[1].toLowerCase()]) return { type: "color", raw: m[0], c: COLORS[m[1].toLowerCase()], tokens: this.lexer.inlineTokens(m[2].trim()) };
        },
        renderer(t) { const n = { red: "rouge", blue: "bleu", green: "vert", orange: "orange", purple: "violet", gold: "or", grey: "gris", pink: "rose", teal: "turquoise", ink: "" }[t.c]; return `<span class="c-${n}">${this.parser.parseInline(t.tokens)}</span>`; } },
      { name: "hl", level: "inline", start: src => { const i = src.indexOf("=="); return i < 0 ? undefined : i; },
        tokenizer(src) { const m = /^==(?!=)([^=\n]+?)==/.exec(src); if (m) return { type: "hl", raw: m[0], tokens: this.lexer.inlineTokens(m[1]) }; },
        renderer(t) { return `<mark>${this.parser.parseInline(t.tokens)}</mark>`; } }
    ],
    renderer: {
      code(t) {
        const lang = String(t.lang || "").trim().toLowerCase();
        if (SPECIAL.has(lang)) {
          const closed = /\n\s*(```|~~~)\s*$/.test(t.raw) || /(```|~~~)\s*$/.test(t.raw.trim()) && t.raw.trim().split("\n").length > 1;
          const i = blocks.push({ lang, text: t.text, closed }) - 1;
          return `<div data-w="${i}"></div>`;
        }
        return `<pre><button type="button" class="copy">Copier</button><code>${esc(t.text)}</code></pre>`;
      },
      link(t) {
        const href = String(t.href || "");
        if (!/^(https?:|mailto:|#)/i.test(href)) return this.parser.parseInline(t.tokens);
        return `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${this.parser.parseInline(t.tokens)}</a>`;
      },
      image(t) { return esc(t.text || ""); }   // aucune image externe
    }
  });
}

/* Rend un message de SAM dans el. cache : Map gardée par message pour ne pas redessiner les outils à chaque mot. */
export function renderMarkdown(el, text, ctx = {}) {
  setupMarked();
  blocks.length = 0;
  const clean = scrub(text);
  const html = window.marked.parse(clean);
  const safe = window.DOMPurify.sanitize(html, { ADD_ATTR: ["data-w", "target"], FORBID_TAGS: ["img", "iframe", "form", "input", "style"], FORBID_ATTR: ["onerror", "onload"] });
  const list = blocks.slice();
  el.innerHTML = safe;
  el.querySelectorAll("[data-w]").forEach(ph => {
    const b = list[+ph.dataset.w]; if (!b) return ph.remove();
    const key = b.lang + "\u0000" + b.text;
    let node = ctx.cache && ctx.cache.get(key);
    if (!node || !b.closed) {
      node = b.closed ? widget(b, ctx) : h("div", { class: "wdg wdg-err", text: waiting(b.lang) });
      if (b.closed && ctx.cache) ctx.cache.set(key, node);
    }
    ph.replaceWith(node);
  });
  el.querySelectorAll("pre .copy").forEach(btn => btn.onclick = () => {
    navigator.clipboard && navigator.clipboard.writeText(btn.nextElementSibling.textContent).then(() => { btn.textContent = "Copié"; setTimeout(() => btn.textContent = "Copier", 1500); });
  });
}
const waiting = l => ({ rappels: "SAM prépare tes rappels…", agenda: "SAM prépare des dates pour ton calendrier…", carte: "SAM dessine une carte…", map: "SAM dessine une carte…", graphique: "SAM trace un graphique…", graph: "SAM trace un graphique…", chart: "SAM trace un graphique…", frise: "SAM construit une frise…", timeline: "SAM construit une frise…", qcm: "SAM prépare un QCM…", quiz: "SAM prépare un QCM…", choix: "…", source: "…", sources: "…" }[l] || "SAM prépare un schéma…");

function parseJSON(t) {
  let x = String(t || "").trim();
  try { return JSON.parse(x); } catch (e) {}
  // LaTeX mal échappé, virgules finales, plusieurs objets sur des lignes : on répare ce qui est courant
  try { return JSON.parse(x.replace(/,\s*([}\]])/g, "$1").replace(/\\(?![\\"\/bfnrtu])/g, "\\\\")); } catch (e) {}
  const lines = x.split(/\n+/).filter(l => l.trim().startsWith("{"));
  if (lines.length > 1) { try { return lines.map(l => JSON.parse(l.trim().replace(/,$/, ""))); } catch (e) {} }
  return null;
}
function widget(b, ctx) {
  try {
    switch (b.lang) {
      case "source": case "sources": return sources(parseJSON(b.text) || b.text);
      case "choix": return choice(parseJSON(b.text) || {}, ctx);
      case "carte": case "map": return mapW(parseJSON(b.text));
      case "graphique": case "graph": case "chart": return chartW(parseJSON(b.text));
      case "frise": case "timeline": return timelineW(parseJSON(b.text));
      case "qcm": case "quiz": return qcmW(parseJSON(b.text));
      case "variations": case "signes": return variationsW(parseJSON(b.text));
      case "agenda": return agendaW(parseJSON(b.text));
      case "rappels": return rappelsW(parseJSON(b.text));
      default: return mermaidW(b.text);
    }
  } catch (e) {
    console.warn(e);
    return h("div", { class: "wdg wdg-err", text: "Cet élément n’a pas pu être affiché." });
  }
}

/* ---------------- Sources ---------------- */
function sources(data) {
  let list = Array.isArray(data) ? data : data && typeof data === "object" ? [data] : [];
  if (typeof data === "string") list = (data.match(/[a-z]+-[\w-]+/g) || []).map(ch => ({ ch })).concat(/mieseg/i.test(data) ? [{ mieseg: true }] : []);
  const wrap = h("div", { class: "srcs" });
  const seen = new Set();
  list.forEach(o => {
    if (typeof o === "string") o = /^mieseg$/i.test(o.trim()) ? { mieseg: true } : { ch: o };
    if (o && (o.mieseg || /^mieseg$/i.test(String(o.ch || o.id || "")))) { const k = o.infos ? "mieseg-infos" : "mieseg"; if (!seen.has(k)) { seen.add(k); wrap.append(miesegSrc(o)); } return; }
    const id = String(o.ch || o.chapitre || o.id || "").trim();
    const info = KB.chapter(id); if (!info) return;
    const key = id + (o.qcm ? "q" : ""); if (seen.has(key)) return; seen.add(key);
    const { c, ch } = info;
    const nq = (ch.qcm || []).reduce((a, x) => a + x.n, 0);
    const sec = String(o.section || o.sec || "").trim();
    const a = h("a", { class: "src" + (o.qcm ? " qcm" : ""), href: KB.link(id), target: "_blank", rel: "noopener", style: `--cc:${c.color}`, title: "Ouvrir dans Admifreeble" },
      h("span", { class: "bar" }),
      h("span", { class: "t" },
        h("small", { text: c.short + " · " + ch.label }),
        h("b", { text: o.qcm ? (nq ? `Faire les QCM · ${nq} questions` : "S’entraîner sur ce chapitre") : ch.title }),
        sec || o.qcm ? h("em", { text: o.qcm ? ch.title : sec }) : null),
      h("span", { class: "go" }));
    a.querySelector(".go").innerHTML = '<svg viewBox="0 0 24 24"><path d="M7 17L17 7M9 7h8v8"/></svg>';
    wrap.append(a);
  });
  return wrap.children.length ? wrap : document.createComment("source inconnue");
}

/* Carte vers Mieseg : quand SAM s'est servi des notes de l'élève (moyennes, note nécessaire…). */
function miesegSrc(o) {
  const mat = String(o.matiere || o.matière || o.subject || (typeof o.mieseg === "string" ? o.mieseg : "") || "").trim();
  const a = h("a", { class: "src mieseg", href: (window.ECOSYSTEM || {}).mieseg || "#", target: "_blank", rel: "noopener", title: "Ouvrir dans Mieseg" },
    h("span", { class: "bar" }),
    h("span", { class: "t" },
      h("small", { text: o.infos ? "Mieseg · Infos pratiques" : "Mieseg · Tes notes" }),
      h("b", { text: mat || (o.infos ? "Évaluations par matière" : "Voir mes moyennes") }),
      h("em", { text: o.infos ? "Pourcentages, examens et règles de rendu" : mat ? "Notes, moyenne et objectif dans Mieseg" : "Notes, moyennes et objectif" })),
    h("span", { class: "go" }));
  a.querySelector(".go").innerHTML = '<svg viewBox="0 0 24 24"><path d="M7 17L17 7M9 7h8v8"/></svg>';
  return a;
}

/* ---------------- Dates proposées par SAM pour le calendrier d'Admifreeble ---------------- */
/* SAM propose, l'élève ajoute d'un clic (Ultra). Les dates ajoutées par SAM ont leur propre couleur dans le calendrier. */
function agendaW(d) {
  const list = (Array.isArray(d) ? d : (d && (d.evenements || d.events || d.dates)) || []).filter(e => e && /^\d{4}-\d{2}-\d{2}$/.test(String(e.date || "").trim()) && (e.titre || e.title));
  if (!list.length) return h("div", { class: "wdg wdg-err", text: "Aucune date valable dans cette proposition." });
  const sig = "saim-ag-" + hash(JSON.stringify(list));
  let done = false; try { done = !!localStorage.getItem(sig); } catch (e) {}
  const day = s => { const [y, m, dd] = s.split("-").map(Number); return new Date(y, m - 1, dd).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" }); };
  const TY = { revision: "Révision", exam: "Examen", rendu: "Rendu", cours: "Cours", info: "Info" };
  const msg = h("span", { class: "ag-msg", role: "status" });
  const btn = h("button", { type: "button", class: "btn-main", text: done ? "Déjà ajouté au calendrier" : (list.length > 1 ? "Ajouter ces " + list.length + " dates au calendrier" : "Ajouter au calendrier") });
  if (done) btn.disabled = true;
  btn.onclick = async () => {
    btn.disabled = true; msg.textContent = "Ajout…";
    try {
      const A = await import("./agenda.js?v=2");
      const acc = await A.access();
      if (!acc.ok) throw new Error(acc.why === "signin" ? "Connecte-toi d’abord." : "Le calendrier perso est réservé à l’abonnement Ultra.");
      const n = await A.addEvents(list, "sam"); A.forget();
      try { localStorage.setItem(sig, String(Date.now())); } catch (e) {}
      btn.textContent = n > 1 ? n + " dates ajoutées ✓" : "Date ajoutée ✓";
      msg.textContent = ""; msg.append(h("a", { href: ((window.ECOSYSTEM || {}).admifreeble || (location.pathname.includes("/admifreeble") ? "" : "../admifreeble/")) + "#calendrier", target: "_blank", rel: "noopener", text: "Voir le calendrier" }));
    } catch (e) { btn.disabled = false; msg.textContent = (e && e.code === "permission-denied") ? "Refusé par Firebase : réservé à Ultra (ou règles pas à jour)." : (e && e.message) || "Impossible d’ajouter."; }
  };
  return h("div", { class: "wdg agw" },
    h("p", { class: "agw-h" }, h("b", { text: "Proposé pour ton calendrier" }), h("small", { text: "Couleur SAM dans Admifreeble" })),
    h("ul", {}, list.slice(0, 60).map(e => h("li", {},
      h("span", { class: "agw-d", text: day(String(e.date).trim()) + (e.heure || e.time ? " · " + (e.heure || e.time) + (e.fin || e.end ? "–" + (e.fin || e.end) : "") : "") }),
      h("span", { class: "agw-t" }, h("b", { text: String(e.titre || e.title).slice(0, 140) }), e.note ? h("small", { text: String(e.note).slice(0, 200) }) : null, chChips(e.chapitres || e.chs || e.chapters)),
      h("span", { class: "agw-y", text: TY[String(e.type || "").toLowerCase()] || "" })))),
    h("div", { class: "agw-f" }, btn, msg));
}
/* Rappels proposés par SAM pour l'onglet Rappels d'Admifreeble (Ultra) */
function rappelsW(d) {
  const list = (Array.isArray(d) ? d : (d && (d.rappels || d.taches || d.tâches || d.tasks)) || []).filter(e => e && (e.titre || e.title));
  if (!list.length) return h("div", { class: "wdg wdg-err", text: "Aucun rappel valable dans cette proposition." });
  const sig = "saim-rp-" + hash(JSON.stringify(list));
  let done = false; try { done = !!localStorage.getItem(sig); } catch (e) {}
  const P = ["", "!", "!!", "!!!"];
  const day = s => { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ""))) return ""; const [y, m, dd] = s.split("-").map(Number); return new Date(y, m - 1, dd).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" }); };
  const msg = h("span", { class: "ag-msg", role: "status" });
  const btn = h("button", { type: "button", class: "btn-main", text: done ? "Déjà ajouté aux rappels" : (list.length > 1 ? "Ajouter ces " + list.length + " rappels" : "Ajouter aux rappels") });
  if (done) btn.disabled = true;
  btn.onclick = async () => {
    btn.disabled = true; msg.textContent = "Ajout…";
    try {
      const A = await import("./agenda.js?v=2");
      const acc = await A.access();
      if (!acc.ok) throw new Error(acc.why === "signin" ? "Connecte-toi d’abord." : "Les rappels sont réservés à l’abonnement Ultra.");
      const n = await A.addRappels(list, "sam"); A.forget();
      try { localStorage.setItem(sig, String(Date.now())); } catch (e) {}
      btn.textContent = n > 1 ? n + " rappels ajoutés ✓" : "Rappel ajouté ✓";
      msg.textContent = ""; msg.append(h("a", { href: ((window.ECOSYSTEM || {}).admifreeble || (location.pathname.includes("/admifreeble") ? "" : "../admifreeble/")) + "#rappels", target: "_blank", rel: "noopener", text: "Voir les rappels" }));
    } catch (e) { btn.disabled = false; msg.textContent = (e && e.code === "permission-denied") ? "Refusé par Firebase : réservé à Ultra (ou règles pas à jour)." : (e && e.message) || "Impossible d’ajouter."; }
  };
  return h("div", { class: "wdg agw rpw" },
    h("p", { class: "agw-h" }, h("b", { text: "Proposé pour tes rappels" }), h("small", { text: "Onglet Rappels d’Admifreeble" })),
    h("ul", {}, list.slice(0, 60).map(e => {
      const pr = Math.max(0, Math.min(3, +(e.priorite != null ? e.priorite : e.prio) || 0)), ev = e.evaluation === true || e.eval === true, du = +(e.duree || e.dur) || 0;
      const sub = [String(e.matiere || e.course || ""), day(e.echeance || e.due || e.date), ev ? "évaluation" : "", du ? "≈ " + du + " min" : ""].filter(Boolean).join(" · ");
      return h("li", {}, h("span", { class: "agw-d", text: sub }), h("span", { class: "agw-t" }, h("b", { text: (pr ? P[pr] + " " : "") + String(e.titre || e.title).slice(0, 200) }), e.note ? h("small", { text: String(e.note).slice(0, 200) }) : null, chChips(e.chapitres || e.chs || e.chapters)), h("span", { class: "agw-y", text: ev ? "Éval." : "" }));
    })),
    h("div", { class: "agw-f" }, btn, msg));
}
/* Liens vers les chapitres d'Admifreeble cités dans une date ou un rappel proposé par SAM */
function chChips(v) {
  const arr = Array.isArray(v) ? v : typeof v === "string" ? v.split(/[\s,;]+/) : [];
  const ids = [...new Set(arr.map(x => String(x && (x.ch || x.id) || x).trim().toLowerCase()))].filter(id => KB.chapter(id));
  if (!ids.length) return null;
  return h("span", { class: "agw-chs" }, ids.slice(0, 12).map(id => { const { c, ch } = KB.chapter(id); return h("a", { href: KB.link(id), target: "_blank", rel: "noopener", style: `--cc:${c.color}`, title: ch.title }, h("b", { text: c.short }), " " + ch.label); }));
}
function hash(s) { let x = 5381; for (let i = 0; i < s.length; i++) x = ((x << 5) + x + s.charCodeAt(i)) | 0; return (x >>> 0).toString(36); }

/* ---------------- Choix pour un exercice ---------------- */
function choice(data, ctx) {
  const opts = [["reponse", "La réponse", "le résultat final, sans le détail"], ["detail", "Le détail des calculs / du raisonnement", "toutes les étapes, une par une"], ["methode", "Comment répondre", "la méthode pour le faire seul, sans la réponse"]];
  const box = h("form", { class: "choice" + (ctx.choiceDone ? " done" : "") },
    h("p", { text: "Qu’est-ce que tu veux pour cet exercice ?" }),
    opts.map(([v, t, d]) => h("label", {}, h("input", { type: "checkbox", name: "m", value: v, checked: v === "methode" ? null : null }), h("span", {}, h("b", { text: t }), h("small", { text: d })))),
    h("button", { type: "submit", class: "btn-main", text: "Valider" }));
  box.onsubmit = e => {
    e.preventDefault();
    const modes = [...box.querySelectorAll("input:checked")].map(i => i.value);
    if (!modes.length) { box.querySelector("p").textContent = "Coche au moins une case 🙂"; return; }
    box.classList.add("done");
    ctx.onChoice && ctx.onChoice(modes, data.exercice || "");
  };
  return box;
}

/* ---------------- Carte du monde ---------------- */
let worldP = null;
const loadWorld = () => worldP || (worldP = fetch("vendor/world.json").then(r => r.json()));
const ZONES = { monde: [-180, -58, 180, 84], world: [-180, -58, 180, 84], europe: [-25, 34, 45, 71], mediterranee: [-10, 29, 40, 47], "méditerranée": [-10, 29, 40, 47],
  afrique: [-20, -36, 53, 38], asie: [25, -12, 150, 60], ameriques: [-170, -57, -30, 75], "amériques": [-170, -57, -30, 75], "amerique-du-nord": [-170, 10, -50, 75], "amerique-du-sud": [-85, -57, -32, 14],
  "moyen-orient": [24, 12, 64, 43], "ocean-indien": [10, -40, 125, 32], "océan-indien": [10, -40, 125, 32], atlantique: [-100, -42, 25, 62], chine: [72, 15, 138, 55], asie_est: [95, 0, 150, 50], france: [-6, 41, 10, 51.5], "asie-du-sud-est": [90, -12, 135, 28] };
function nePoint(W, lon, lat) {
  const l = lon * Math.PI / 180, p = lat * Math.PI / 180, p2 = p * p, p4 = p2 * p2;
  const x = l * (0.8707 - 0.131979 * p2 + p4 * (-0.013791 + p4 * (0.003971 * p2 - 0.001529 * p4)));
  const y = p * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4)));
  return [W.tx + x * W.k, W.ty - y * W.k];
}
function mapW(d) {
  if (!d) throw new Error("carte");
  const box = h("div", { class: "wdg" }, d.titre || d.title ? h("div", { class: "wdg-t", text: d.titre || d.title }) : null);
  const holder = h("div", { class: "map-wrap" }); const tip = h("div", { class: "map-tip" });
  box.append(holder, tip);
  loadWorld().then(W => drawMap(W, d, holder, tip, box)).catch(() => holder.append(h("p", { class: "wdg-err", text: "Carte indisponible hors ligne." })));
  return box;
}
/* Cadre d'un pays à partir de son tracé (coordonnées absolues). main=true : seulement le plus grand morceau (pour l'étiquette). */
function pathBox(d, main) {
  const parts = main ? d.split(/(?=M)/) : [d];
  let best = null;
  for (const part of parts) {
    const n = part.match(/-?\d+(\.\d+)?/g); if (!n) continue;
    let b = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i + 1 < n.length; i += 2) { const x = +n[i], y = +n[i + 1]; if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; }
    if (!best || (b[2] - b[0]) * (b[3] - b[1]) > (best[2] - best[0]) * (best[3] - best[1])) best = b;
  }
  return best || [0, 0, 0, 0];
}
function drawMap(W, d, holder, tip, box) {
  const pts = (d.points || d.lieux || []).filter(p => isFinite(+p.lat) && isFinite(+p.lon));
  const byName = n => pts.find(p => String(p.nom || p.name || "").toLowerCase() === String(n || "").toLowerCase());
  const at = v => Array.isArray(v) && v.length === 2 ? { lat: +v[0], lon: +v[1] } : byName(v);
  const codes = new Map(); (d.pays || d.countries || []).forEach((p, i) => { const c = String(p.code || p.iso || p).toUpperCase(); codes.set(c, p.code ? p : { code: c }); });
  // Cadrage : zone demandée, sinon autour des points et des pays mis en couleur
  let bb = Array.isArray(d.zone) && d.zone.length === 4 ? d.zone.map(Number) : ZONES[String(d.zone || "").toLowerCase()];
  const proj = (lon, lat) => nePoint(W, lon, lat);
  let x0, y0, x1, y1;
  if (bb) {
    const xs = [], ys = [];
    for (let i = 0; i <= 8; i++) for (const [lo, la] of [[bb[0] + (bb[2] - bb[0]) * i / 8, bb[1]], [bb[0] + (bb[2] - bb[0]) * i / 8, bb[3]], [bb[0], bb[1] + (bb[3] - bb[1]) * i / 8], [bb[2], bb[1] + (bb[3] - bb[1]) * i / 8]]) { const [x, y] = proj(lo, la); xs.push(x); ys.push(y); }
    pts.forEach(p => { const [x, y] = proj(+p.lon, +p.lat); xs.push(x - 18, x + 18 + 7 * String(p.nom || p.name || "").length); ys.push(y - 18, y + 14); });   // la zone s'élargit pour montrer tous les lieux
    [x0, y0, x1, y1] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  } else { x0 = 0; y0 = 0; x1 = W.w; y1 = W.h; }
  const svg = s("svg", { viewBox: `0 0 ${W.w} ${W.h}`, role: "img", "aria-label": d.titre || "Carte" });
  const defs = s("defs"); svg.append(defs);
  svg.append(s("path", { d: W.sphere, class: "map-sea" }));
  const gLand = s("g"); svg.append(gLand);
  const labels = [];
  W.c.forEach(c => {
    const on = codes.get(c.a);
    const p = s("path", { d: c.d, class: "map-land" + (on ? " on" : "") });
    if (on) { p.style.fill = col(on.couleur || on.color || "bleu"); p.style.fillOpacity = ".75"; if (on.label) labels.push([c.d, on.label]); }
    const name = (() => { try { return c.a ? new Intl.DisplayNames(["fr"], { type: "region" }).of(c.a) : c.n; } catch (e) { return c.n; } })();
    p.append(s("title", {}, name));
    p.addEventListener("click", () => tip.textContent = name + (on && on.info ? " — " + on.info : ""));
    gLand.append(p);
  });
  if (!bb && (pts.length || codes.size)) {
    const xs = [], ys = [];
    pts.forEach(p => { const [x, y] = proj(+p.lon, +p.lat); xs.push(x); ys.push(y); });
    W.c.forEach(c => { if (!codes.has(c.a)) return; const b = pathBox(c.d); xs.push(b[0], b[2]); ys.push(b[1], b[3]); });
    if (xs.length) { const pad = 30; pts.forEach(p => { const [x] = proj(+p.lon, +p.lat); xs.push(x + 7 * String(p.nom || p.name || "").length); }); [x0, y0, x1, y1] = [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad]; }
    else { x0 = 0; y0 = 0; x1 = W.w; y1 = W.h; }
  }
  // garder un rapport largeur/hauteur lisible
  let w = Math.max(40, x1 - x0), hh = Math.max(30, y1 - y0);
  const ratio = 1.55;
  if (w / hh > 2.3) { const nh = w / 2.3; y0 -= (nh - hh) / 2; hh = nh; }
  if (w / hh < ratio) { const nw = hh * ratio; x0 -= (nw - w) / 2; w = nw; }
  svg.setAttribute("viewBox", `${x0.toFixed(1)} ${y0.toFixed(1)} ${w.toFixed(1)} ${hh.toFixed(1)}`);
  const shown = Math.max(280, Math.min(900, holder.clientWidth || box.clientWidth || 600));
  const k = w / shown;   // 1 unité = 1 pixel à l'écran : texte et traits gardent la même taille quel que soit le zoom
  gLand.querySelectorAll("path").forEach(p => p.style.strokeWidth = (0.7 * k).toFixed(3));
  // Routes
  (d.routes || d.trajets || []).forEach((r, i) => {
    const a = at(r.de || r.from), b = at(r.vers || r.to); if (!a || !b) return;
    const via = (r.via || []).map(at).filter(Boolean);
    const P = [a, ...via, b].map(p => proj(+p.lon, +p.lat));
    const c = col(r.couleur || r.color, i + 1);
    const id = "ar" + Math.random().toString(36).slice(2, 8);
    defs.append(s("marker", { id, viewBox: "0 0 10 10", refX: 8, refY: 5, markerWidth: 5, markerHeight: 5, orient: "auto-start-reverse" }, s("path", { d: "M0 0L10 5L0 10z", fill: c })));
    let dd;
    if (P.length === 2) { const [p, q] = P; const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, dx = q[0] - p[0], dy = q[1] - p[1]; const bend = 0.18; dd = `M${p[0]} ${p[1]}Q${mx - dy * bend} ${my + dx * bend} ${q[0]} ${q[1]}`; }
    else { dd = "M" + P[0].join(" "); for (let j = 1; j < P.length; j++) { const p0 = P[j - 2] || P[j - 1], p1 = P[j - 1], p2 = P[j], p3 = P[j + 1] || p2; dd += `C${p1[0] + (p2[0] - p0[0]) / 6} ${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6} ${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]} ${p2[1]}`; } }
    const path = s("path", { d: dd, fill: "none", stroke: c, "stroke-width": (2.2 * k).toFixed(2), "stroke-dasharray": r.pointilles ? `${6 * k} ${4 * k}` : null, "marker-end": `url(#${id})`, "stroke-linecap": "round" });
    if (r.label) { path.append(s("title", {}, r.label)); path.addEventListener("click", () => tip.textContent = r.label); }
    svg.append(path);
  });
  // Points
  pts.forEach((p, i) => {
    const [x, y] = proj(+p.lon, +p.lat);
    const c = col(p.couleur || p.color, i);
    const g = s("g", { class: "map-pt", style: "cursor:pointer" });
    g.append(s("circle", { cx: x, cy: y, r: (5.5 * k).toFixed(2), fill: c, style: `stroke-width:${(1.6 * k).toFixed(2)}` }));
    const nm = p.nom || p.name || "";
    if (nm) g.append(s("text", { x: x + 7 * k, y: y + 4 * k, class: "map-lbl", style: `font-size:${(12.5 * k).toFixed(2)}px;stroke-width:${(3 * k).toFixed(2)}px` }, nm));
    g.addEventListener("click", () => tip.textContent = nm + (p.info ? " — " + p.info : ""));
    svg.append(g);
  });
  holder.innerHTML = ""; holder.append(svg);
  // Étiquettes des pays (au centre de leur forme)
  labels.forEach(([dd, t]) => { const b = pathBox(dd, true); svg.append(s("text", { x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, "text-anchor": "middle", class: "map-lbl", style: `font-size:${(12 * k).toFixed(2)}px;stroke-width:${(3 * k).toFixed(2)}px` }, t)); });
  const leg = d.legende || d.legend;
  if (leg && leg.length) box.append(h("div", { class: "legend" }, leg.map((l, i) => h("span", { style: `--c:${col(l.couleur || l.color, i)}` }, h("i"), l.texte || l.text || ""))));
  tip.textContent = pts.length || codes.size ? "Touche un lieu pour plus de détails." : "";
}

/* ---------------- Expressions mathématiques (sans eval) ---------------- */
export function compile(expr) {
  const src = String(expr).replace(/\s+/g, "").replace(/\*\*/g, "^").replace(/[−–]/g, "-").replace(/×/g, "*").replace(/÷/g, "/").replace(/²/g, "^2").replace(/³/g, "^3").replace(/π/g, "pi").replace(/√/g, "sqrt");
  let i = 0;
  const FN = { sqrt: Math.sqrt, abs: Math.abs, exp: Math.exp, ln: Math.log, log: Math.log10, sin: Math.sin, cos: Math.cos, tan: Math.tan, floor: Math.floor, ceil: Math.ceil };
  const peek = () => src[i];
  function primary() {
    const c = peek();
    if (c === "(") { i++; const v = add(); if (peek() === ")") i++; return v; }
    if (c === "|") { i++; const v = add(); if (peek() === "|") i++; return x => Math.abs(v(x)); }
    let m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(src.slice(i));
    if (m) { i += m[0].length; const n = +m[0]; return () => n; }
    m = /^[a-z]+/i.exec(src.slice(i));
    if (m) {
      let w = m[0].toLowerCase();
      // « 2x », « xy », « sinx » : on découpe intelligemment
      if (FN[w] === undefined && w !== "x" && w !== "pi" && w !== "e") {
        const f = Object.keys(FN).find(k => w.startsWith(k));
        if (f) w = f; else if (w.startsWith("pi")) w = "pi"; else w = w[0];
      }
      i += w.length;
      if (w === "x") return x => x;
      if (w === "pi") return () => Math.PI;
      if (w === "e") return () => Math.E;
      if (FN[w]) { const a = unary(); return x => FN[w](a(x)); }
      throw new Error("inconnu : " + w);
    }
    throw new Error("expression");
  }
  function power() { const b = primary(); if (peek() === "^") { i++; const e = unary(); return x => Math.pow(b(x), e(x)); } return b; }
  function unary() { if (peek() === "-") { i++; const v = unary(); return x => -v(x); } if (peek() === "+") { i++; return unary(); } return power(); }
  function mul() {
    let a = unary();
    for (;;) {
      const c = peek();
      if (c === "*" || c === "/") { i++; const b = unary(); const p = a; a = c === "*" ? x => p(x) * b(x) : x => p(x) / b(x); }
      else if (c && /[a-z(0-9.|]/i.test(c) && c !== "|") { const b = unary(); const p = a; a = x => p(x) * b(x); }   // multiplication implicite
      else return a;
    }
  }
  function add() { let a = mul(); for (;;) { const c = peek(); if (c === "+" || c === "-") { i++; const b = mul(); const p = a; a = c === "+" ? x => p(x) + b(x) : x => p(x) - b(x); } else return a; } }
  const f = add();
  if (i < src.length) throw new Error("fin inattendue");
  return f;
}

/* ---------------- Graphiques ---------------- */
function nice(lo, hi, n = 6) {
  const span = hi - lo || 1, raw = span / n, mag = Math.pow(10, Math.floor(Math.log10(raw))), st = [1, 2, 2.5, 5, 10].map(m => m * mag).find(m => span / m <= n) || mag * 10;
  const out = []; for (let v = Math.ceil(lo / st) * st; v <= hi + 1e-9; v += st) out.push(+v.toFixed(10)); return out;
}
const fmt = v => Math.abs(v) >= 1e4 ? v.toExponential(1) : +v.toFixed(3) + "";
function axesBox(d, X, Y, opts = {}) {
  const W = 440, H = 300, L = 40, R = 14, T = 14, B = 34;
  const sx = v => L + (v - X[0]) / (X[1] - X[0]) * (W - L - R), sy = v => T + (Y[1] - v) / (Y[1] - Y[0]) * (H - T - B);
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": d.titre || "Graphique" });
  const grid = opts.grid !== false && d.graduations !== false;
  if (grid) {
    nice(X[0], X[1]).forEach(v => { svg.append(s("line", { x1: sx(v), x2: sx(v), y1: T, y2: H - B, class: "ch-grid" })); svg.append(s("text", { x: sx(v), y: H - B + 16, "text-anchor": "middle", class: "ch-tick" }, fmt(v))); });
    nice(Y[0], Y[1]).forEach(v => { svg.append(s("line", { x1: L, x2: W - R, y1: sy(v), y2: sy(v), class: "ch-grid" })); svg.append(s("text", { x: L - 6, y: sy(v) + 4, "text-anchor": "end", class: "ch-tick" }, fmt(v))); });
  }
  const ax = X[0] <= 0 && X[1] >= 0 && opts.origin !== false ? sx(0) : L, ay = Y[0] <= 0 && Y[1] >= 0 && opts.origin !== false ? sy(0) : H - B;
  svg.append(s("line", { x1: L, x2: W - R + 4, y1: ay, y2: ay, class: "ch-axis" }), s("line", { x1: ax, x2: ax, y1: T - 4, y2: H - B, class: "ch-axis" }));
  svg.append(s("path", { d: `M${W - R + 4} ${ay}l-7 -4v8z`, fill: "var(--ink2)" }), s("path", { d: `M${ax} ${T - 6}l-4 7h8z`, fill: "var(--ink2)" }));
  const axes = d.axes || {};
  if (axes.x) svg.append(s("text", { x: W - R, y: ay - 8, "text-anchor": "end", class: "ch-lbl" }, axes.x));
  if (axes.y) svg.append(s("text", { x: ax + 8, y: T + 6, class: "ch-lbl" }, axes.y));
  return { svg, sx, sy, W, H, L, R, T, B };
}
function chartW(d) {
  if (!d) throw new Error("graphique");
  const box = h("div", { class: "wdg" }, d.titre || d.title ? h("div", { class: "wdg-t", text: d.titre || d.title }) : null);
  const type = String(d.type || "").toLowerCase();
  const legend = [];
  if (type === "fonction" || type === "fonctions" || type === "function" || d.fonctions) {
    const X = (d.x || [-5, 5]).map(Number);
    const fns = (d.fonctions || d.functions || []).map((f, i) => ({ f: compile(typeof f === "string" ? f : f.expr), c: col(f.couleur || f.color, i === 0 ? 4 : i), label: f.label || f.expr, dash: f.pointilles }));
    const N = 500, samples = fns.map(F => { const a = []; for (let j = 0; j <= N; j++) { const x = X[0] + (X[1] - X[0]) * j / N; let y; try { y = F.f(x); } catch (e) { y = NaN; } a.push([x, y]); } return a; });
    let Y = d.y && d.y.map(Number);
    if (!Y) { const ys = samples.flat().map(p => p[1]).filter(isFinite).sort((a, b) => a - b); const lo = ys[Math.floor(ys.length * 0.03)] || -5, hi = ys[Math.floor(ys.length * 0.97)] || 5; const pad = (hi - lo) * 0.12 || 1; Y = [Math.min(lo - pad, 0), Math.max(hi + pad, 0)]; }
    const A = axesBox(d, X, Y);
    fns.forEach((F, k) => {
      let dd = "", pen = false; const jump = (Y[1] - Y[0]) * 1.5;
      samples[k].forEach(([x, y], j) => {
        const prev = samples[k][j - 1];
        if (!isFinite(y) || y < Y[0] - jump || y > Y[1] + jump || (prev && isFinite(prev[1]) && Math.abs(y - prev[1]) > jump)) { pen = false; return; }
        dd += (pen ? "L" : "M") + A.sx(x).toFixed(1) + " " + A.sy(Math.max(Y[0] - jump, Math.min(Y[1] + jump, y))).toFixed(1); pen = true;
      });
      A.svg.append(s("path", { d: dd, fill: "none", stroke: F.c, "stroke-width": 2.6, "stroke-linejoin": "round", "stroke-dasharray": F.dash ? "7 5" : null }));
      legend.push([F.c, F.label]);
    });
    const clip = s("clipPath", { id: "c" + Math.random().toString(36).slice(2, 7) }, s("rect", { x: A.L, y: A.T, width: A.W - A.L - A.R, height: A.H - A.T - A.B }));
    A.svg.prepend(clip); A.svg.querySelectorAll("path[fill=none]").forEach(p => p.setAttribute("clip-path", `url(#${clip.id})`));
    pointsOn(A, d.points);
    (d.verticales || d.asymptotes || []).forEach(v => { const x = typeof v === "number" ? v : v.x; A.svg.append(s("line", { x1: A.sx(x), x2: A.sx(x), y1: A.T, y2: A.H - A.B, stroke: "var(--muted)", "stroke-dasharray": "5 5" })); });
    box.append(A.svg);
  } else if (type === "courbes" || type === "curves" || type === "economie" || (d.series && d.series[0] && d.series[0].points)) {
    const all = (d.series || []).flatMap(se => se.points || []).concat((d.points || []).map(p => [p.x, p.y]));
    const xs = all.map(p => +p[0]), ys = all.map(p => +p[1]);
    const X = (d.x || [Math.min(0, ...xs), Math.max(...xs) * 1.08]).map(Number), Y = (d.y || [Math.min(0, ...ys), Math.max(...ys) * 1.1]).map(Number);
    const A = axesBox(d, X, Y, { grid: d.graduations === true });
    (d.series || []).forEach((se, i) => {
      const P = (se.points || []).map(p => [A.sx(+p[0]), A.sy(+p[1])]); if (P.length < 2) return;
      let dd = "M" + P[0].join(" ");
      if (se.lisse && P.length > 2) for (let j = 1; j < P.length; j++) { const p0 = P[j - 2] || P[j - 1], p1 = P[j - 1], p2 = P[j], p3 = P[j + 1] || p2; dd += `C${p1[0] + (p2[0] - p0[0]) / 6} ${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6} ${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]} ${p2[1]}`; }
      else P.slice(1).forEach(p => dd += "L" + p.join(" "));
      const c = col(se.couleur || se.color, i);
      A.svg.append(s("path", { d: dd, fill: "none", stroke: c, "stroke-width": 2.8, "stroke-linecap": "round", "stroke-dasharray": se.pointilles ? "8 6" : null }));
      const last = P[P.length - 1];
      if (se.label) A.svg.append(s("text", { x: last[0] + 6, y: last[1] + (last[1] < A.T + 20 ? 14 : -6), class: "ch-lbl", fill: c, style: `fill:${c}` }, se.label));
      legend.push([c, se.label]);
    });
    pointsOn(A, d.points, true);
    box.append(A.svg);
  } else if (type === "barres" || type === "bar" || type === "ligne" || type === "line") {
    const labels = d.labels || [], series = d.series || [];
    const vals = series.flatMap(x => x.valeurs || x.values || []).map(Number);
    const lo = Math.min(0, ...vals), hi = Math.max(0, ...vals); const pad = (hi - lo) * 0.1 || 1;
    const Y = [lo < 0 ? lo - pad : 0, hi + pad];
    const n = labels.length || Math.max(...series.map(x => (x.valeurs || x.values || []).length));
    const A = axesBox(Object.assign({}, d, { axes: d.axes }), [0, n], Y, { origin: true });
    A.svg.querySelectorAll(".ch-tick").forEach(t => { if (+t.getAttribute("y") > A.H - A.B) t.remove(); });
    A.svg.querySelectorAll(".ch-grid").forEach(g => { if (g.getAttribute("x1") === g.getAttribute("x2")) g.remove(); });
    const bw = (A.W - A.L - A.R) / n;
    labels.forEach((l, j) => A.svg.append(s("text", { x: A.L + bw * (j + 0.5), y: A.H - A.B + 16, "text-anchor": "middle", class: "ch-tick" }, String(l).slice(0, 14))));
    series.forEach((se, i) => {
      const c = col(se.couleur || se.color, i), v = (se.valeurs || se.values || []).map(Number);
      if (type.startsWith("bar")) {
        const w = bw * 0.72 / series.length;
        v.forEach((y, j) => { const x = A.L + bw * j + bw * 0.14 + w * i, y0 = A.sy(0), y1 = A.sy(y); A.svg.append(s("rect", { x, y: Math.min(y0, y1), width: w - 2, height: Math.abs(y1 - y0), rx: 4, fill: c }, s("title", {}, `${labels[j] || ""} : ${y}${d.unite || ""}`))); if (v.length <= 12) A.svg.append(s("text", { x: x + w / 2 - 1, y: y >= 0 ? y1 - 4 : y1 + 13, "text-anchor": "middle", class: "ch-tick", style: "fill:var(--ink2)" }, fmt(y) + (d.unite || ""))); });
      } else {
        A.svg.append(s("path", { d: v.map((y, j) => (j ? "L" : "M") + (A.L + bw * (j + 0.5)) + " " + A.sy(y)).join(""), fill: "none", stroke: c, "stroke-width": 2.8, "stroke-linejoin": "round" }));
        v.forEach((y, j) => A.svg.append(s("circle", { cx: A.L + bw * (j + 0.5), cy: A.sy(y), r: 3.5, fill: c }, s("title", {}, `${labels[j] || ""} : ${y}${d.unite || ""}`))));
      }
      legend.push([c, se.label]);
    });
    box.append(A.svg);
  } else if (type === "camembert" || type === "pie" || type === "secteurs") {
    const se = (d.series || [])[0] || { valeurs: d.valeurs || d.values };
    const v = (se.valeurs || se.values || []).map(Number), tot = v.reduce((a, b) => a + b, 0) || 1, labels = d.labels || [];
    const svg = s("svg", { viewBox: "0 0 400 260", role: "img" }); let a0 = -Math.PI / 2;
    v.forEach((x, j) => {
      const a1 = a0 + x / tot * Math.PI * 2, c = col((d.couleurs || [])[j], j), big = a1 - a0 > Math.PI ? 1 : 0, r = 110, cx = 130, cy = 130;
      svg.append(s("path", { d: v.length === 1 ? `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0` : `M${cx} ${cy}L${cx + r * Math.cos(a0)} ${cy + r * Math.sin(a0)}A${r} ${r} 0 ${big} 1 ${cx + r * Math.cos(a1)} ${cy + r * Math.sin(a1)}z`, fill: c, stroke: "var(--bg)", "stroke-width": 2 }, s("title", {}, `${labels[j] || ""} : ${x}${d.unite || ""}`)));
      legend.push([c, `${labels[j] || ""} (${Math.round(x / tot * 100)} %)`]); a0 = a1;
    });
    box.append(svg);
  } else throw new Error("type de graphique inconnu");
  if (legend.filter(l => l[1]).length > 1 || type === "camembert" || type === "pie") box.append(h("div", { class: "legend" }, legend.filter(l => l[1]).map(([c, t]) => h("span", { style: `--c:${c}` }, h("i"), texInto(h("span"), t)))));
  return box;
}
function pointsOn(A, pts, guides) {
  (pts || []).forEach((p, i) => {
    const x = A.sx(+p.x), y = A.sy(+p.y), c = col(p.couleur || p.color || "ink", i);
    if (guides || p.guides) { A.svg.append(s("path", { d: `M${x} ${y}V${A.H - A.B}M${x} ${y}H${A.L}`, stroke: "var(--muted)", "stroke-dasharray": "4 4", fill: "none" })); }
    A.svg.append(s("circle", { cx: x, cy: y, r: 5, fill: c === "var(--ink)" ? "var(--ink)" : c, stroke: "var(--surface)", "stroke-width": 2 }));
    if (p.label) A.svg.append(s("text", { x: x + 8, y: y - 8, class: "ch-lbl" }, p.label));
  });
}

/* ---------------- Frise ---------------- */
const yearOf = v => { const m = String(v).replace(/[−–]/g, "-").match(/-?\d{1,4}/); if (!m) return NaN; const n = +m[0]; return /av|bc|BCE/i.test(String(v)) ? -Math.abs(n) : n; };
function timelineW(d) {
  if (!d) throw new Error("frise");
  const box = h("div", { class: "wdg" }, d.titre || d.title ? h("div", { class: "wdg-t", text: d.titre || d.title }) : null);
  const evs = (d.evenements || d.events || []).map((e, i) => Object.assign({ y: yearOf(e.date) , i }, e)).sort((a, b) => (isFinite(a.y) && isFinite(b.y) ? a.y - b.y : 0) || a.i - b.i);
  const pers = (d.periodes || d.periods || []).map((p, i) => Object.assign({ a: yearOf(p.debut != null ? p.debut : p.start), b: yearOf(p.fin != null ? p.fin : p.end), i }, p));
  const ys = evs.map(e => e.y).concat(pers.flatMap(p => [p.a, p.b])).filter(isFinite);
  if (ys.length >= 2) {
    const lo = Math.min(...ys), hi = Math.max(...ys), span = hi - lo || 1, W = 440, L = 14, R = 14;
    const sx = v => L + (v - lo) / span * (W - L - R);
    const rows = pers.length; const H = 46 + rows * 22;
    const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Frise" });
    pers.forEach((p, j) => { if (!isFinite(p.a) || !isFinite(p.b)) return; const c = col(p.couleur || p.color, j + 2); svg.append(s("rect", { x: sx(p.a), y: 4 + j * 22, width: Math.max(4, sx(p.b) - sx(p.a)), height: 19, rx: 9.5, fill: c, opacity: .85 }, s("title", {}, `${p.texte || p.text || ""} (${p.debut ?? p.start}–${p.fin ?? p.end})`))); const label = String(p.texte || p.text || ""); if (label.length * 6.6 + 12 < sx(p.b) - sx(p.a)) svg.append(s("text", { x: sx(p.a) + 7, y: 18 + j * 22, class: "ch-tick", style: "fill:#fff;font-weight:650" }, label)); });
    const ay = 14 + rows * 22;
    svg.append(s("line", { x1: L, x2: W - R, y1: ay, y2: ay, class: "ch-axis" }));
    nice(lo, hi, 5).forEach(v => { svg.append(s("line", { x1: sx(v), x2: sx(v), y1: ay - 3, y2: ay + 3, class: "ch-axis" })); svg.append(s("text", { x: sx(v), y: ay + 18, "text-anchor": "middle", class: "ch-tick" }, v < 0 ? -v + " av." : String(v))); });
    evs.forEach((e, j) => { if (isFinite(e.y)) svg.append(s("circle", { cx: sx(e.y), cy: ay, r: 5, fill: col(e.couleur || e.color, j), stroke: "var(--bg)", "stroke-width": 2 }, s("title", {}, `${e.date} : ${e.texte || e.text || ""}`))); });
    box.append(svg);
  }
  if (pers.length) box.append(h("div", {}, pers.map((p, j) => h("span", { class: "tl-per", style: `--c:${col(p.couleur || p.color, j + 2)};--cs:${colSoft(p.couleur || p.color, j + 2)}`, text: `${p.debut ?? p.start ?? ""}–${p.fin ?? p.end ?? ""} · ${p.texte || p.text || ""}` }))));
  if (evs.length) box.append(h("div", { class: "tl" }, evs.map((e, j) => { const row = h("div", { class: "tl-ev", style: `--c:${col(e.couleur || e.color, j)}` }, h("b", { text: e.date })); row.append(texInto(h("span"), e.texte || e.text || "")); return row; })));
  return box;
}

/* ---------------- QCM ---------------- */
function qcmW(d) {
  if (!d) throw new Error("qcm");
  const qs = (d.questions || []).filter(q => q && (q.q || q.question) && (q.options || q.choix || []).length >= 2);
  const box = h("div", { class: "wdg" }, h("div", { class: "wdg-t", text: d.titre || d.title || "QCM" }));
  const state = qs.map(() => ({ sel: new Set(), done: false }));
  qs.forEach((q, qi) => {
    const good = new Set((Array.isArray(q.bonnes) ? q.bonnes : Array.isArray(q.answer) ? q.answer : [q.bonnes ?? q.bonne ?? q.answer ?? 0]).map(Number));
    const multi = good.size > 1;
    const card = h("div", { class: "qcm-q" });
    card.append(texInto(h("p"), (qi + 1) + ". " + (q.q || q.question) + (multi ? " (plusieurs réponses)" : "")));
    const btns = (q.options || q.choix).map((o, oi) => { const b = h("button", { type: "button", class: "qcm-o", "aria-pressed": "false" }, h("span", { class: "k", text: "ABCDEFGH"[oi] })); b.append(texInto(h("span"), o)); b.onclick = () => {
      const st = state[qi]; if (st.done) return;
      if (!multi) st.sel.clear(); st.sel.has(oi) ? st.sel.delete(oi) : st.sel.add(oi);
      btns.forEach((x, k) => x.setAttribute("aria-pressed", st.sel.has(k)));
      if (!multi) check();
    }; card.append(b); return b; });
    const expl = h("div", { class: "qcm-x", hidden: true });
    const okBtn = multi ? h("button", { type: "button", class: "btn-ghost", text: "Valider" }) : null;
    function check() {
      const st = state[qi]; if (!st.sel.size) return; st.done = true;
      btns.forEach((x, k) => { if (good.has(k)) x.classList.add("good"); else if (st.sel.has(k)) x.classList.add("bad"); });
      const right = [...good].every(k => st.sel.has(k)) && st.sel.size === good.size; st.right = right;
      expl.hidden = false; texInto(expl, (right ? "✅ Bonne réponse. " : "❌ Réponse : " + [...good].map(k => "ABCDEFGH"[k]).join(", ") + ". ") + (q.explication || q.explanation || ""));
      if (okBtn) okBtn.remove(); score();
    }
    if (okBtn) { okBtn.onclick = check; card.append(okBtn); }
    card.append(expl); box.append(card);
  });
  const sc = h("span", { class: "qcm-score" });
  const again = h("button", { type: "button", class: "btn-ghost", text: "Recommencer" });
  again.onclick = () => box.replaceWith(qcmW(d));
  box.append(h("div", { class: "qcm-bar" }, sc, again));
  function score() { const done = state.filter(x => x.done).length; sc.textContent = done ? `${state.filter(x => x.right).length} / ${qs.length}` + (done < qs.length ? ` · ${qs.length - done} restante${qs.length - done > 1 ? "s" : ""}` : " 🎉") : ""; }
  return box;
}

/* ---------------- Tableau de variations / de signes ---------------- */
function variationsW(d) {
  if (!d || !d.x) throw new Error("variations");
  const n = d.x.length, cols = 2 * n - 1;
  const table = h("table");
  const head = h("tr", {}, texInto(h("th"), d.variable || "x"));
  for (let j = 0; j < cols; j++) head.append(j % 2 === 0 ? texInto(h("td", { style: "font-weight:650" }), d.x[j / 2]) : h("td"));
  table.append(head);
  (d.lignes || d.rows || []).forEach(r => {
    const tr = h("tr", {}, texInto(h("th"), r.nom || r.name || ""));
    const cells = r.signes || r.signs || r.variations || r.cells || [];
    const isVar = !!r.variations;
    for (let j = 0; j < cols; j++) {
      let v = cells[j] == null ? "" : String(cells[j]);
      const td = h("td");
      if (isVar) {
        td.className = "v";
        const arrow = /↗|↘|nearrow|searrow|croiss|décroiss|decroiss|↑|↓|→/.test(v);
        if (arrow) { const up = /↗|nearrow|↑|^croiss/i.test(v); td.append(h("span", { style: "font-size:24px;color:var(--ink2)", text: up ? "↗" : "↘" })); td.style.verticalAlign = "middle"; }
        else if (v) {
          const prev = String(cells[j - 1] || ""), next = String(cells[j + 1] || "");
          const high = /↘|searrow|↓|^décr|^decr/i.test(next) || /↗|nearrow|↑|^croiss/i.test(prev);
          td.style.verticalAlign = high ? "top" : "bottom";
          texInto(td, v.replace(/\|\|/g, "‖"));
        }
      } else texInto(td, v === "||" ? "‖" : v);
      tr.append(td);
    }
    table.append(tr);
  });
  return h("div", { class: "wdg var" }, d.titre ? h("div", { class: "wdg-t", text: d.titre }) : null, table);
}

/* ---------------- Schémas (Mermaid, chargé seulement si besoin) ---------------- */
let mermaidP = null;
function loadMermaid() {
  if (mermaidP) return mermaidP;
  mermaidP = new Promise((res, rej) => { const sc = document.createElement("script"); sc.src = new URL("../vendor/mermaid.min.js", import.meta.url).href; sc.onload = () => {
    const dark = matchMedia("(prefers-color-scheme: dark)").matches;
    window.mermaid.initialize({ startOnLoad: false, securityLevel: "strict", htmlLabels: false, flowchart: { htmlLabels: false, curve: "basis" }, theme: dark ? "dark" : "base", fontFamily: "-apple-system, BlinkMacSystemFont, Inter, Segoe UI, sans-serif",
      themeVariables: dark ? {} : { primaryColor: "#EEE7FB", primaryBorderColor: "#7B4FD6", primaryTextColor: "#1C1C1E", lineColor: "#6E6E73", secondaryColor: "#E4EDFC", tertiaryColor: "#E0F3E8", fontSize: "15px" } });
    res(window.mermaid); }; sc.onerror = rej; document.head.append(sc); });
  return mermaidP;
}
let mmdN = 0;
function mermaidW(code) {
  const box = h("div", { class: "wdg" }), inner = h("div", { class: "mmd", text: "Dessin du schéma…" });
  box.append(inner);
  const clean = String(code).replace(/\$([^$]+)\$/g, "$1").trim();
  loadMermaid().then(async m => {
    try { const { svg } = await m.render("mmd" + (++mmdN), clean); inner.innerHTML = window.DOMPurify.sanitize(svg, { USE_PROFILES: { svg: true, svgFilters: true, html: true }, ADD_TAGS: ["foreignObject"] }); }
    catch (e) { inner.innerHTML = ""; inner.append(h("pre", { style: "white-space:pre-wrap;font-size:13px", text: clean })); document.querySelectorAll("body > [id^=dmmd]").forEach(x => x.remove()); }
  }).catch(() => { inner.textContent = "Schéma indisponible hors ligne."; });
  return box;
}

/* Texte lisible à voix haute (mode conversation) */
export function speakable(t) {
  return scrub(t).replace(/```[\s\S]*?```/g, " ").replace(/:::[a-z]*[^\n]*\n?/gi, " ").replace(/\{\{[a-z]+:([^}]+)\}\}/gi, "$1").replace(/==([^=]+)==/g, "$1")
    .replace(/\$\$?([^$]+)\$\$?/g, "$1").replace(/[#*_>`|]/g, " ").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\s+/g, " ").trim();
}
