#!/usr/bin/env node
/* SAiM : extraction de la base de connaissances de SAM à partir d'Admifreeble.
 *
 * Même principe que Scrollib : on ouvre Admifreeble dans un navigateur sans écran,
 * sans Internet et sans se connecter, et on lit les fiches de chaque chapitre.
 * Sortie (dossier data/) :
 *   catalog.json       matières, couleurs, chapitres, onglets, QCM existants (nombre de questions par série)
 *   kb-<matière>.json  petits morceaux de texte (cours, fiche, exercices, flashcards, QCM) pour la recherche
 *
 * Les formules restent en TeX ($…$ et $$…$$) : SAM les réutilise telles quelles.
 * Admifreeble n'est jamais modifié. Rien de confidentiel n'est gardé (adresses e-mail,
 * liens vers le dépôt, comptes) : voir scrub().
 *
 * Mieseg : les informations communes à une matière (pourcentages des évaluations de templates.js,
 * « Infos pratiques » de infos-notes.js) sont ajoutées à catalog.json, champ « infos ». Ce sont des fichiers
 * publics du site : aucune note ni appréciation d'élève n'y figure, et rien n'est lu dans Firebase.
 *
 * Utilisation :  node tools/build-kb.cjs [chemin/vers/admifreeble] [dossier de sortie] [chemin/vers/moyennes-ieseg]
 *   par défaut :  ../admifreeble          data                ../moyennes-ieseg
 *   CHROME_PATH=/chemin/vers/chrome  pour utiliser un Chrome déjà installé.
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { chromium } = require("playwright");

const ADMI = path.resolve(process.argv[2] || path.join(__dirname, "..", "..", "admifreeble"));
const OUT = path.resolve(process.argv[3] || path.join(__dirname, "..", "data"));

const MIESEG = path.resolve(process.argv[4] || path.join(__dirname, "..", "..", "moyennes-ieseg"));

const COLORS = {
  droit: "#A3172C", eco: "#0E5E78", conso: "#2D6A4F", maths: "#5B3FA0", business: "#A8501A",
  excel: "#1D6B40", global: "#8A6514", lv1: "#1F6F8B", efb: "#3B5BA9", scratch: "#B8641A",
  aptb: "#9C2A6E", grand: "#3A4A6B",
  // Semestre 2
  projman: "#B4491B", compta: "#0B6E66", stats: "#1D5FA8", fakestats: "#7A5A00", algo: "#6B4226", web: "#4A5568", solid: "#4F7A1C", crea: "#C2256B", divers: "#7B2D8E", socio: "#96560C", lv2: "#A8323E"
};

/* Tout ce qui pourrait identifier le créateur ou l'infrastructure est retiré du texte. */
function scrub(s) {
  return String(s || "")
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[adresse retirée]")
    .replace(/https?:\/\/(www\.)?github\.com\/\S*/gi, "")
    .replace(/https?:\/\/[\w.-]*firebase[\w.-]*\S*/gi, "")
    .replace(/\bMart123Z\b/gi, "")
    .replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

/* Infos communes de Mieseg, par matière : { code, name, sem, ects, evals: [[nom, %]], note, source, confirmer, blocs: [[titre, [phrases]]] } */
function readInfos() {
  const box = { window: {} };
  vm.createContext(box);
  for (const f of ["templates.js", "infos-notes.js"]) vm.runInContext(fs.readFileSync(path.join(MIESEG, f), "utf8"), box, { filename: f, timeout: 5000 });
  const notes = box.window.INFOS_NOTES || {}, out = [];
  const phrase = p => typeof p === "string" ? scrub(p)
    : p && Array.isArray(p.bareme) ? "Grille de notation : " + p.bareme.map(([c, n]) => scrub(c) + " (" + n + " points)").join(" ; ") : "";
  for (const t of box.window.SEMESTER_TEMPLATES || []) for (const s of t.subjects || []) {
    const n = notes[s.code], evals = (s.evals || []).map(e => [scrub(e[0]), e[1]]);
    if (!evals.length && !n) continue;
    out.push(Object.assign({ code: s.code || "", name: scrub(s.name), sem: t.sem || 1, ects: s.ects, evals, note: scrub(s.source) },
      n ? { source: scrub(n.source), blocs: (n.blocs || []).map(([b, l]) => [scrub(b), l.map(phrase).filter(Boolean)]) } : {},
      n && n.confirmer ? { confirmer: scrub(n.confirmer) } : {}));
  }
  if (!out.length) throw new Error("aucune matière trouvée");
  return out;
}

(async () => {
  const index = path.join(ADMI, "index.html");
  if (!fs.existsSync(index)) { console.error("Admifreeble introuvable : " + index); process.exit(1); }
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.route("**/*", r => r.request().url().startsWith("file://") ? r.continue() : r.abort());
  await page.goto("file://" + index);
  await page.waitForFunction(() => typeof M !== "undefined" && typeof CH !== "undefined", null, { timeout: 30000 });
  await page.waitForTimeout(800);

  const extract = async (onlyCourse, lang) => page.evaluate(async ({ onlyCourse, lang }) => {
    if (window.MATHS) MATHS.H = (strs, ...vals) => String.raw(strs, ...vals);
    /* KaTeX rend les formules en HTML sans garder le TeX : on le remplace par le TeX brut entre $ */
    if (window.katex) {
      const esc = t => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      katex.renderToString = (t, o) => o && o.displayMode ? "<div>$$" + esc(t.trim()) + "$$</div>" : "$" + esc(t.trim()) + "$";
      katex.render = (t, el, o) => { el.innerHTML = katex.renderToString(t, o); };
    }
    if (lang === "fr" && window.GHB) { GHB.set("fr"); await GHB.loadFr(); GHB.apply && GHB.apply(); }
    const box = document.createElement("div");
    /* HTML → texte lisible : tableaux en « a | b », listes en « - », formules en $…$ */
    const tex = s => String(s || "")
      .replace(/¤¤([\s\S]+?)¤¤/g, (_, x) => "$$" + x + "$$").replace(/⟦⟦([\s\S]+?)⟧⟧/g, (_, x) => "$$" + x + "$$")
      .replace(/¤([^¤]+?)¤/g, (_, x) => "$" + x + "$").replace(/⟦([\s\S]+?)⟧/g, (_, x) => "$" + x + "$");
    const text = html => {
      box.innerHTML = tex(html);
      box.querySelectorAll(".katex-display").forEach(k => { const a = k.querySelector("annotation"); if (a) k.replaceWith("\n$$" + a.textContent.trim() + "$$\n"); });
      box.querySelectorAll(".katex").forEach(k => { const a = k.querySelector("annotation"); k.replaceWith(a ? "$" + a.textContent.trim() + "$" : k.textContent); });
      box.querySelectorAll("svg,script,style,canvas,button,img,input,textarea,select").forEach(n => n.remove());
      box.querySelectorAll("td,th").forEach(c => c.append(" | "));
      box.querySelectorAll("li").forEach(l => l.prepend("- "));
      box.querySelectorAll("br").forEach(b => b.replaceWith("\n"));
      box.querySelectorAll("h1,h2,h3,h4,h5").forEach(h => { h.prepend("\n## "); h.append("\n"); });
      box.querySelectorAll("p,div,tr,li,ul,ol,table,details,summary,section,blockquote").forEach(e => e.append("\n"));
      box.querySelectorAll(".box,.def,.mb").forEach(e => { const t = e.querySelector("b.t"); if (t) t.append(" : "); });
      return box.textContent.replace(/[ \t ]+/g, " ").replace(/ *\n */g, "\n").replace(/\| *\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
    };
    const out = [];
    for (const c of M.courses) {
      if (onlyCourse && c.id !== onlyCourse) continue;
      const course = { id: c.id, name: c.name, short: c.short, accent: c.accent || c.id, sem: c.sem || 1, unit: c.unit || "", chapters: [] };
      for (const h of c.chapters) {
        const ch = { id: h.id, num: h.num || "", label: h.label || "", title: h.title || "", lede: h.lede || "",
          final: !!h.final || /-final$/.test(h.id), extra: !!h.extra, tabs: [], qcm: [], flash: 0, chunks: [] };
        course.chapters.push(ch);
        if (typeof CH[h.id] !== "function") continue;
        let F;
        try { window.__SC = undefined; window.__TRI = undefined; F = CH[h.id](); } catch (e) { ch.error = String(e && e.message || e); continue; }
        if (!F) continue;
        const add = (k, sec, t) => { t = (t || "").trim(); if (t.length > 20) ch.chunks.push({ k, sec: sec || "", t }); };
        (F.extraTabs || []).forEach(t => t && (t.label || t.t) && ch.tabs.push(text(t.label || t.t)));
        /* QCM existants : nom de la série + nombre de questions */
        let series = (F.qcmSeries || []).slice();
        if (!series.length && F.qcm && F.qcm.length) series.push({ name: "QCM", q: F.qcm });
        const qx = (typeof QX !== "undefined" && QX[c.id] && QX[c.id].chapters && QX[c.id].chapters[h.id]) || [];
        series = series.concat(qx);
        series.forEach((s, i) => { const n = (s.q || []).length; if (n) ch.qcm.push({ name: text(s.name || s.t || ("Série " + (i + 1))), n }); });
        ch.flash = (F.flashcards || []).length;

        // 1) Cours (synthèse) : une entrée par section, découpée plus tard
        (F.sections || []).forEach(s => add("cours", text(s.title || ""), text(s.html || "")));
        // 2) Fiche de révision
        if (F.ess) {
          if (F.ess.idea) add("fiche", "Idée clé", text(F.ess.idea));
          (F.ess.blocks || []).forEach(b => {
            const items = (b.items || []).map(it => Array.isArray(it) ? it.map(text).join(" : ") : text(it));
            const rows = (b.rows || []).map(r => (r || []).map(text).join(" | "));
            const head = b.head ? b.head.map(text).join(" | ") + "\n" : "";
            add("fiche", text(b.t || ""), head + items.concat(rows).map(x => "- " + x).join("\n") + (b.html ? "\n" + text(b.html) : ""));
          });
        }
        // 3) Maths : exercices corrigés, évaluations, flashcards
        let fcs = F.flashcards || [];
        if (window.MATHS && MATHS.ch && MATHS.ch[h.id]) {
          try {
            const m = MATHS.ch[h.id]();
            if (m.flashcards && m.flashcards.length) { fcs = m.flashcards; ch.flash = fcs.length; }
            (m.parts || []).forEach(p => (p.ex || []).forEach(e => {
              if (e && e.q) add("exo", text(p.t) + (e.t ? " · Exercice " + e.t : ""), "Énoncé : " + text(e.q) + (e.a ? "\nCorrigé : " + text(e.a) : ""));
            }));
            (m.evals || []).concat(m.quick ? [m.quick] : []).forEach(ev => (ev && (ev.ex || ev.parts) || []).forEach(part => {
              (part.items || []).forEach(it => {
                if (it && it.q) add("exo", (ev.title ? text(ev.title) + " · " : "") + text(part.h || ""),
                  "Énoncé : " + (part.intro ? text(part.intro) + "\n" : "") + text(it.q) + (it.c ? "\nCorrigé : " + text(it.c) : ""));
              });
            }));
          } catch (e) { ch.mathsError = String(e && e.message || e); }
        }
        // 4) Flashcards, par paquets de 8
        for (let i = 0; i < fcs.length; i += 8)
          add("flash", "Flashcards", fcs.slice(i, i + 8).filter(f => f && f.q).map(f => "Q : " + text(f.q) + "\nR : " + text(f.a)).join("\n\n"));
        // 5) QCM : questions + bonne réponse (sert à savoir si une notion a été vue et à rediriger)
        const seen = new Set(); const qs = [];
        series.forEach(s => (s.q || []).forEach(q => {
          if (!q || !q.q || !Array.isArray(q.o)) return;
          const key = text(q.q).toLowerCase(); if (seen.has(key)) return; seen.add(key);
          const a = (Array.isArray(q.a) ? q.a : [q.a]).map(i => q.o[i]).filter(x => x != null).map(text).join(" / ");
          qs.push("Q : " + text(q.q) + "\nBonne réponse : " + a + (q.e ? "\nExplication : " + text(q.e) : ""));
        }));
        for (let i = 0; i < qs.length; i += 6) add("qcm", "Questions de QCM", qs.slice(i, i + 6).join("\n\n"));
        // 6) Exercices « Que se passe-t-il ? »
        (window.__SC || []).forEach(s => s && s.t && s.res && add("exo", "Que se passe-t-il ?", "Situation : " + text(s.t) + "\nAnalyse : " + text(s.res)));
      }
      out.push(course);
    }
    return out;
  }, { onlyCourse, lang });

  const raw = await extract(null, "default");
  let ghFr = null;
  try { ghFr = (await extract("global", "fr"))[0]; } catch (e) { console.log("Global History FR non extrait : " + e.message); }
  await browser.close();

  /* ---------- Découpage, nettoyage, écriture ---------- */
  const MAX = 1400;
  const split = t => {
    if (t.length <= MAX) return [t];
    const parts = []; let cur = "";
    for (const para of t.split(/\n(?=## )|\n\n|\n(?=- )/)) {
      if ((cur + "\n" + para).length > MAX && cur) { parts.push(cur); cur = ""; }
      if (para.length > MAX) { for (let i = 0; i < para.length; i += MAX) parts.push(para.slice(i, i + MAX)); continue; }
      cur = cur ? cur + "\n" + para : para;
    }
    if (cur) parts.push(cur);
    return parts;
  };
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of fs.readdirSync(OUT)) if (/^kb-.*\.json$/.test(f)) fs.unlinkSync(path.join(OUT, f));
  /* Mieseg illisible : on garde les infos de la dernière mise à jour, les cours sont mis à jour quand même. */
  let infos = [];
  try { infos = readInfos(); }
  catch (e) {
    console.log("::warning::Infos pratiques de Mieseg non lues, version précédente gardée : " + e.message);
    try { infos = JSON.parse(fs.readFileSync(path.join(OUT, "catalog.json"), "utf8")).infos || []; } catch (_) {}
  }
  const catalog = { courses: [], infos };
  const summary = [];
  for (const c of raw) {
    const chunks = [];
    const push = (ch, k, sec, t, lang) => split(scrub(t)).forEach(p => chunks.push(Object.assign({ ch: ch.id, k, s: scrub(sec), t: p }, lang ? { l: lang } : {})));
    const chapters = [];
    for (const ch of c.chapters) {
      ch.chunks.forEach(x => push(ch, x.k, x.sec, x.t));
      chapters.push(Object.assign({ id: ch.id, num: ch.num, label: scrub(ch.label), title: scrub(ch.title), lede: scrub(ch.lede) },
        ch.final ? { final: true } : {}, ch.extra ? { extra: true } : {},
        ch.tabs.length ? { tabs: ch.tabs } : {}, ch.qcm.length ? { qcm: ch.qcm } : {}, ch.flash ? { flash: ch.flash } : {}));
    }
    if (c.id === "global" && ghFr) {
      for (const ch of ghFr.chapters) ch.chunks.forEach(x => push(ch, x.k, x.sec, x.t, "fr"));
      chapters.forEach(ch => { const f = ghFr.chapters.find(x => x.id === ch.id); if (f && f.title && f.title !== ch.title) ch.title_fr = scrub(f.title); });
    }
    catalog.courses.push({ id: c.id, name: scrub(c.name), short: c.short, sem: c.sem, color: COLORS[c.accent] || COLORS[c.id] || "#3A4A6B",
      unit: c.unit, n: chunks.length, chapters });
    if (chunks.length) fs.writeFileSync(path.join(OUT, "kb-" + c.id + ".json"), JSON.stringify(chunks));
    const size = chunks.reduce((a, x) => a + x.t.length, 0);
    summary.push(c.id.padEnd(9) + String(chunks.length).padStart(5) + " morceaux  " + Math.round(size / 1024) + " Ko");
  }
  fs.writeFileSync(path.join(OUT, "catalog.json"), JSON.stringify(catalog));
  console.log(summary.join("\n"));
  console.log("Mieseg : " + infos.length + " matières avec pourcentages, " + infos.filter(i => i.blocs).length + " avec infos pratiques");
  if (errors.length) console.log("Avertissements de la page (" + errors.length + ") : " + errors.slice(0, 3).join(" | "));
})().catch(e => { console.error(e); process.exit(1); });
