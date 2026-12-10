/* Pièces jointes : photos et PDF, préparés dans le navigateur.
   Elles restent SEULEMENT sur l'appareil (IndexedDB, avec la conversation) : cloud.js ne recopie sur le compte
   que le texte des messages et le type des pièces jointes (« img », « pdf »), jamais leur contenu ni leur nom.
   Forme d'une pièce jointe :
   - photo : { k: "img", name, mime: "image/jpeg", data (base64), w, h }
   - PDF   : { k: "pdf", name, mime: "application/pdf", data (base64), size, n (pages), text (texte extrait),
               pages (base64 JPEG des premières pages, seulement si le PDF est scanné) } */
export const MAX_FILES = 4;
export const MAX_PDF = 8 * 1024 * 1024;
const SIDE = 1600, QUALITY = 0.82, PDF_PAGES_TEXT = 60, PDF_TEXT_MAX = 80000, SCAN_PAGES = 4;

export async function fromFile(file) {
  const name = String(file.name || "").slice(0, 120);
  const type = file.type || "";
  if (type === "application/pdf" || /\.pdf$/i.test(name)) return pdfAtt(file, name);
  if (type.startsWith("image/") || /\.(jpe?g|png|webp|gif|heic|heif|avif|bmp)$/i.test(name)) return imgAtt(file, name);
  throw new Error("Seuls les photos et les PDF sont acceptés.");
}

export const dataURL = a => "data:" + a.mime + ";base64," + a.data;
export function blobOf(a) {
  const bin = atob(a.data), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return new Blob([u], { type: a.mime });
}

/* ---------- Photos : remises dans le bon sens, réduites à 1600 px et recompressées en JPEG ---------- */
async function decode(blob) {
  if (window.createImageBitmap) { try { return await createImageBitmap(blob, { imageOrientation: "from-image" }); } catch (e) {} }
  const url = URL.createObjectURL(blob);
  try { const img = new Image(); img.src = url; await img.decode(); return img; }
  catch (e) { throw new Error("Cette image n’a pas pu être lue (format non pris en charge par le navigateur ?)."); }
  finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}
function toJpeg(src, w, h, max = SIDE) {
  const r = Math.min(1, max / Math.max(w, h)), cw = Math.max(1, Math.round(w * r)), ch = Math.max(1, Math.round(h * r));
  const c = document.createElement("canvas"); c.width = cw; c.height = ch;
  const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, cw, ch); g.drawImage(src, 0, 0, cw, ch);
  return { data: c.toDataURL("image/jpeg", QUALITY).split(",")[1], w: cw, h: ch };
}
async function imgAtt(file, name) {
  const src = await decode(file);
  const w = src.width || src.naturalWidth, h = src.height || src.naturalHeight;
  if (!w || !h) throw new Error("Cette image est vide.");
  const j = toJpeg(src, w, h);
  if (src.close) src.close();
  return { k: "img", name: name || "Photo", mime: "image/jpeg", data: j.data, w: j.w, h: j.h };
}

/* ---------- PDF : gardé tel quel (Gemini et Claude le lisent directement) + texte extrait pour les autres modèles ---------- */
let pdfjsP = null;
function pdfjs() {
  if (!pdfjsP) pdfjsP = import("../vendor/pdfjs/pdf.min.mjs").then(m => {
    m.GlobalWorkerOptions.workerSrc = new URL("../vendor/pdfjs/pdf.worker.min.mjs", import.meta.url).href;
    return m;
  }).catch(e => { pdfjsP = null; throw e; });
  return pdfjsP;
}
const readB64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] || ""); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });

async function pdfAtt(file, name) {
  if (file.size > MAX_PDF) throw new Error(`Ce PDF est trop lourd (${(file.size / 1048576).toFixed(1)} Mo). Maximum : ${MAX_PDF / 1048576} Mo.`);
  const data = await readB64(file);
  const att = { k: "pdf", name: name || "Document.pdf", mime: "application/pdf", data, size: file.size, n: 0, text: "" };
  let doc;
  try {
    const lib = await pdfjs();
    doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
  } catch (e) {
    if (e && e.name === "PasswordException") throw new Error("Ce PDF est protégé par un mot de passe.");
    if (e && /Invalid PDF|InvalidPDF/i.test(e.name + e.message)) throw new Error("Ce fichier n’est pas un PDF valide.");
    return att;   // lecteur PDF indisponible (hors ligne…) : Gemini et Claude pourront quand même le lire
  }
  try {
    att.n = doc.numPages;
    const out = [];
    let len = 0;
    for (let i = 1; i <= Math.min(doc.numPages, PDF_PAGES_TEXT) && len < PDF_TEXT_MAX; i++) {
      const page = await doc.getPage(i);
      const tc = await page.getTextContent();
      let t = "", lastY = null;
      tc.items.forEach(it => { if (!("str" in it)) return; const y = it.transform ? it.transform[5] : null; if (lastY != null && y != null && Math.abs(y - lastY) > 2) t += "\n"; else if (t && !/\s$/.test(t) && it.str && !/^\s/.test(it.str)) t += " "; t += it.str; if (it.hasEOL) t += "\n"; lastY = y; });
      t = t.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
      if (t) { out.push(`--- Page ${i} ---\n${t}`); len += t.length; }
      page.cleanup && page.cleanup();
    }
    att.text = out.join("\n\n").slice(0, PDF_TEXT_MAX);
    if (doc.numPages > PDF_PAGES_TEXT && len < PDF_TEXT_MAX) att.text += `\n\n[… ${doc.numPages - PDF_PAGES_TEXT} pages de plus non extraites]`;
    // PDF scanné (presque pas de texte) : on garde une image des premières pages pour les modèles qui voient les images.
    if (att.text.replace(/--- Page \d+ ---/g, "").trim().length < 60 * Math.min(doc.numPages, 3)) {
      att.pages = [];
      for (let i = 1; i <= Math.min(doc.numPages, SCAN_PAGES); i++) {
        const page = await doc.getPage(i);
        const v0 = page.getViewport({ scale: 1 }), scale = Math.min(2.5, SIDE / Math.max(v0.width, v0.height));
        const v = page.getViewport({ scale });
        const c = document.createElement("canvas"); c.width = Math.round(v.width); c.height = Math.round(v.height);
        const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
        await page.render({ canvasContext: g, viewport: v }).promise;
        att.pages.push(c.toDataURL("image/jpeg", QUALITY).split(",")[1]);
        page.cleanup && page.cleanup();
      }
    }
  } catch (e) { console.warn(e); }
  finally { try { doc.destroy(); } catch (e) {} }
  return att;
}
