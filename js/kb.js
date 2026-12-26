/* Base de connaissances : les cours d'Admifreeble (data/*.json, régénérés automatiquement).
   Recherche locale (BM25) : gratuite, instantanée, aucune requête à l'IA. */
const STOP = new Set(("a ai au aux avec ce ces cet cette dans de des du elle en et est eux il ils je la le les leur lui ma mais me même mes moi mon ne nos notre nous on ou où par pas pour qu que qui sa se ses son sur ta te tes toi ton tu un une vos votre vous c d j l m n s t y été être avoir fait faire comme plus moins tout tous toute toutes très bien aussi donc alors car si sont ont était quoi quel quelle quels quelles comment pourquoi quand " +
  "the of and to in is are was were be been for on with as by at an or that this these those it its from which what who how why when can do does did not no so than then there their they we you your our explain explique expliquer moi donne donner peux peut veux voudrais svp stp merci cours chapitre chapitres notion notions aide aider question questions exercice réponse réponds").split(" "));
const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
function stem(w) {
  if (w.length > 5) w = w.replace(/(ements|ement|ations|ation|ements|ments|ment|ities|ity|ies|ions|ion|eurs|eur|euses|euse|ives|ive|ifs|if|ables|able|ing|ed)$/, "");
  if (w.length > 3) w = w.replace(/(es|s|x)$/, "");
  return w;
}
export function tokens(s) {
  return norm(s).replace(/\$[^$]*\$/g, m => " " + m.replace(/\\[a-z]+/g, " ") + " ")
    .split(/[^a-z0-9]+/).filter(w => w && (w.length > 1 || /\d/.test(w)) && !STOP.has(w)).map(stem);
}

/* Adresse des cours calculée depuis ce fichier : Admifreeble importe aussi ce module (post-it SAM). */
const DATA = new URL("../data/", import.meta.url).href;
let catalog = null, chunks = [], ready = null, idx = null;
const chap = new Map();   // id → { c: matière, ch: chapitre }
const courseSem = new Map();   // id de matière → semestre
export const SEMESTERS = [1, 2, 3, 4, 5, 6];
let sems = new Set([1]);       // semestres choisis par l'élève
const inSems = cid => sems.has(courseSem.get(cid) || 1);

export const KB = {
  get catalog() { return catalog; },
  chapter: id => chap.get(id) || null,
  /* Semestres choisis : la recherche et le catalogue envoyé à SAM se limitent à ces semestres. */
  get sems() { return [...sems].sort((a, b) => a - b); },
  setSems(list) { const s = (list || []).map(Number).filter(n => SEMESTERS.includes(n)); sems = new Set(s.length ? s : [1]); },
  courses() { return catalog ? catalog.courses.filter(c => inSems(c.id)) : []; },
  /* Mieseg : pourcentages et infos pratiques, communs à tous les élèves (aucune note personnelle). */
  infos() { return ((catalog && catalog.infos) || []).filter(i => sems.has(i.sem || 1)); },
  countBySem() { const m = {}; (catalog ? catalog.courses : []).forEach(c => { const k = c.sem || 1; m[k] = (m[k] || 0) + 1; }); return m; },
  /* Semestres qui ont déjà des fiches (une matière peut être listée avant l'arrivée de ses chapitres). */
  hasContent: n => !!catalog && catalog.courses.some(c => (c.sem || 1) === n && c.n),
  load() {
    if (ready) return ready;
    ready = (async () => {
      catalog = await (await fetch(DATA + "catalog.json")).json();
      catalog.courses.forEach(c => { courseSem.set(c.id, c.sem || 1); c.chapters.forEach(ch => chap.set(ch.id, { c, ch })); });
      const lists = await Promise.all(catalog.courses.filter(c => c.n).map(c =>
        fetch(DATA + "kb-" + c.id + ".json").then(r => r.json()).then(l => l.map(x => Object.assign(x, { c: c.id }))).catch(() => [])));
      chunks = lists.flat();
      build();
      return true;
    })();
    return ready;
  },
  link(id) { return (window.ECOSYSTEM && window.ECOSYSTEM.admifreeble || "") + "#" + encodeURIComponent(id); },
  search,
  get size() { return chunks.length; }
};

function build() {
  const df = new Map(); let total = 0;
  const docs = chunks.map(x => {
    const info = chap.get(x.ch);
    const head = (info ? info.c.name + " " + info.c.short + " " + info.ch.title + " " + (info.ch.title_fr || "") + " " : "") + (x.s || "");
    const tf = new Map();
    const add = (w, wt) => tf.set(w, (tf.get(w) || 0) + wt);
    const body = tokens(x.t), hd = tokens(head);
    body.forEach(w => add(w, 1)); hd.forEach(w => add(w, 2.5));
    const len = body.length + hd.length;
    total += len;
    tf.forEach((_, w) => df.set(w, (df.get(w) || 0) + 1));
    return { tf, len };
  });
  idx = { docs, df, avg: total / Math.max(1, docs.length), N: docs.length };
}

/* opts : { k: nombre de résultats, prefer: [ids de chapitres à favoriser], kinds: types à exclure } */
function search(q, opts = {}) {
  if (!idx) return [];
  const qt = [...new Set(tokens(q))];
  if (!qt.length) return [];
  const { docs, df, avg, N } = idx, k1 = 1.3, b = 0.72;
  const prefer = new Set(opts.prefer || []);
  const res = [];
  docs.forEach((d, i) => {
    let s = 0, hit = 0;
    for (const w of qt) {
      const f = d.tf.get(w); if (!f) continue;
      hit++;
      const n = df.get(w); const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
      s += idf * (f * (k1 + 1)) / (f + k1 * (1 - b + b * d.len / avg));
    }
    if (!s) return;
    s *= 0.6 + 0.4 * hit / qt.length;                 // les extraits qui couvrent plus de mots passent devant
    const x = chunks[i];
    if (!inSems(x.c)) return;                          // hors des semestres choisis
    if (prefer.has(x.ch)) s *= 1.35;
    if (x.k === "cours" || x.k === "fiche") s *= 1.1;
    if (opts.lang === "fr" && x.l === "fr") s *= 1.15;
    res.push({ s, x });
  });
  res.sort((a, b) => b.s - a.s);
  /* Diversité : au plus 3 extraits du même chapitre, et une seule langue par section de Global History */
  const out = [], perCh = {}, seen = new Set();
  for (const r of res) {
    const key = r.x.ch + "|" + r.x.s + "|" + r.x.t.slice(0, 60);
    if (seen.has(key)) continue;
    if ((perCh[r.x.ch] = (perCh[r.x.ch] || 0) + 1) > (opts.perChapter || 3)) continue;
    seen.add(key); out.push(Object.assign({ score: r.s }, r.x));
    if (out.length >= (opts.k || 6)) break;
  }
  return out;
}
