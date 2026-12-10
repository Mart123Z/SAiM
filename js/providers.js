/* Fournisseurs d'IA : reconnaissance de la clé, liste des modèles, envoi des messages (en direct, réponse au fil de l'eau).
   Tout se passe dans le navigateur : la clé ne part que chez le fournisseur.
   Seuls les fournisseurs qui acceptent les appels depuis un site web sont listés
   (testé depuis mart123z.github.io le 9 décembre 2026 : GitHub Models, NVIDIA, SambaNova et Z.ai les refusent). */

const NOT_CHAT = /(embed|whisper|tts|transcri|speech|audio|moderation|guard|imagen|image-|-image|dall-e|veo|lyria|rerank|ocr|aqa|native-audio|live|realtime|computer-use|robotics|learnlm|search-preview|babbage|davinci|instruct-0|codex|sora|safeguard|distil|prompt-guard|tool-use-preview|deep-research|nano-banana)/i;

export const PROVIDERS = [
  /* ---------------- Gratuits ---------------- */
  { id: "gemini", name: "Google Gemini", short: "G", color: "#1A73E8", free: true, kind: "gemini",
    base: "https://generativelanguage.googleapis.com/v1beta",
    match: k => /^AIza[0-9A-Za-z_-]{30,}$/.test(k) || /^AQ\.[0-9A-Za-z_.-]{20,}$/.test(k),   // AQ. = nouveau format (clé d’authentification), AIza = ancien
    prefer: [/^gemini-[\d.]+-flash$/, /^gemini-[\d.]+-flash(?!-lite)/, /flash-lite/, /^gemma/, /pro/],
    url: "https://aistudio.google.com/app/apikey", where: "Google AI Studio",
    steps: ["Ouvre Google AI Studio et connecte-toi avec un compte Google.", "Clique sur « Create API key » (Créer une clé API), choisis un projet ou crée-le.", "Copie la clé (elle commence par AQ. ou, pour les anciennes, par AIza) et colle-la dans SAiM."],
    limits: "Gratuit, sans carte bancaire, sur les modèles Flash et Flash-Lite. Limites par minute et par jour, visibles dans AI Studio. Sur l’offre gratuite, Google peut utiliser les échanges pour améliorer ses produits : n’y mets pas d’informations personnelles.",
    best: "Le meilleur choix pour commencer : rapide, bon en maths et en langues." },
  { id: "groq", name: "Groq", short: "Gq", color: "#F55036", free: true, kind: "openai",
    base: "https://api.groq.com/openai/v1",
    match: k => /^gsk_[0-9A-Za-z]{20,}$/.test(k),
    prefer: [/gpt-oss-120b/, /llama-4-maverick/, /llama-3\.3-70b/, /qwen3?-32b/, /kimi/, /llama-4/, /gpt-oss-20b/],
    url: "https://console.groq.com/keys", where: "la console Groq",
    steps: ["Crée un compte gratuit sur la console Groq.", "Menu « API Keys » puis « Create API Key ».", "Copie la clé (elle commence par gsk_…) : elle ne s’affiche qu’une fois."],
    limits: "Gratuit, sans carte bancaire. Très rapide. Limites par minute et par jour selon le modèle (de l’ordre de 1 000 requêtes par jour).",
    best: "Réponses quasi instantanées." },
  { id: "openrouter", name: "OpenRouter", short: "OR", color: "#6467F2", free: true, kind: "openai",
    base: "https://openrouter.ai/api/v1", check: "https://openrouter.ai/api/v1/key",
    match: k => /^sk-or-(v1-)?[0-9a-f]{32,}$/i.test(k),
    prefer: [/deepseek.*:free$/, /gpt-oss-120b:free$/, /qwen3.*:free$/, /llama-3\.3-70b.*:free$/, /gemini.*:free$/, /:free$/],
    headers: { "HTTP-Referer": "https://mart123z.github.io/", "X-Title": "SAiM" },
    url: "https://openrouter.ai/settings/keys", where: "OpenRouter",
    steps: ["Crée un compte sur OpenRouter.", "Va dans « Keys » puis « Create Key ».", "Copie la clé (sk-or-v1-…). Choisis ensuite un modèle qui finit par « :free »."],
    limits: "Des dizaines de modèles gratuits (nom en « :free ») : environ 50 requêtes par jour, 1 000 par jour si tu as crédité 10 $ une fois.",
    best: "Beaucoup de modèles au même endroit." },
  { id: "mistral", name: "Mistral AI", short: "M", color: "#FA520F", free: true, kind: "openai",
    base: "https://api.mistral.ai/v1",
    match: k => /^[0-9A-Za-z]{32}$/.test(k),
    prefer: [/^mistral-medium-latest$/, /^mistral-large-latest$/, /^mistral-small-latest$/, /^magistral-medium-latest$/, /^mistral-(medium|large|small)/],
    url: "https://console.mistral.ai/api-keys", where: "la console Mistral",
    steps: ["Crée un compte sur la console Mistral (vérification par téléphone possible).", "Choisis l’offre gratuite « Experiment » si elle est proposée.", "« API Keys » puis « Create new key », copie la clé (32 caractères)."],
    limits: "Offre gratuite pour tester, limites affichées dans la console. Européen, très bon en français.",
    best: "Excellent en français." },
  { id: "cerebras", name: "Cerebras", short: "C", color: "#F05A28", free: true, kind: "openai",
    base: "https://api.cerebras.ai/v1",
    match: k => /^csk-[0-9a-z]{20,}$/i.test(k),
    prefer: [/gpt-oss-120b/, /qwen-3-235b/, /llama-4/, /llama-3\.3-70b/, /qwen/],
    url: "https://cloud.cerebras.ai/", where: "Cerebras Cloud",
    steps: ["Crée un compte sur Cerebras Cloud.", "Ouvre « API Keys » et génère une clé.", "Copie la clé (elle commence par csk-…)."],
    limits: "Gratuit avec des limites par minute et par jour (ou crédits d’essai selon les périodes). Extrêmement rapide.",
    best: "Très rapide sur de gros modèles." },
  { id: "cohere", name: "Cohere", short: "Co", color: "#39594D", free: true, kind: "openai",
    base: "https://api.cohere.ai/compatibility/v1",
    match: k => /^[0-9A-Za-z]{40}$/.test(k),
    prefer: [/^command-a-03/, /^command-a(?!-vision|-reasoning|-translate)/, /^command-r-plus/, /^command-r/],
    url: "https://dashboard.cohere.com/api-keys", where: "le tableau de bord Cohere",
    steps: ["Crée un compte Cohere.", "Dans « API Keys », copie la clé d’essai (Trial key), gratuite.", "Colle-la dans SAiM (40 caractères)."],
    limits: "Clé d’essai gratuite, limitée (environ 1 000 appels par mois), pour un usage personnel.",
    best: "Bonne roue de secours." },
  { id: "huggingface", name: "Hugging Face", short: "HF", color: "#FFB000", free: true, kind: "openai",
    base: "https://router.huggingface.co/v1", noCheck: true,
    match: k => /^hf_[0-9A-Za-z]{20,}$/.test(k),
    prefer: [/gpt-oss-120b/, /Llama-3\.3-70B-Instruct/, /Qwen3-235B/, /DeepSeek-V3/, /Qwen/],
    url: "https://huggingface.co/settings/tokens", where: "Hugging Face",
    steps: ["Crée un compte Hugging Face.", "Settings > Access Tokens > « Create new token », type « Fine-grained ».", "Coche « Make calls to Inference Providers », crée le jeton et copie-le (hf_…)."],
    limits: "Petit crédit gratuit chaque mois, vite consommé : plutôt en secours.",
    best: "Accès à beaucoup de modèles ouverts." },

  /* ---------------- Payants ---------------- */
  { id: "openai", name: "OpenAI", short: "AI", color: "#10A37F", free: false, kind: "openai",
    base: "https://api.openai.com/v1", noTemp: true,
    match: k => /^sk-(proj|svcacct|admin)-[0-9A-Za-z_-]{20,}$/.test(k) || (/^sk-[0-9A-Za-z_-]{40,}$/.test(k) && !/^sk-(or|ant)-/.test(k)),
    prefer: [/^gpt-5(\.\d+)?-mini$/, /^gpt-5(\.\d+)?$/, /^gpt-4\.1-mini$/, /^gpt-4o-mini$/, /^gpt-/],
    url: "https://platform.openai.com/api-keys", where: "la plateforme OpenAI",
    steps: ["Connecte-toi sur la plateforme OpenAI et ajoute du crédit (Billing).", "« API keys » puis « Create new secret key ».", "Copie la clé (sk-proj-…)."],
    limits: "Payant à l’usage (quelques centimes par conversation avec un modèle « mini »)." },
  { id: "anthropic", name: "Anthropic (Claude)", short: "A", color: "#D97757", free: false, kind: "anthropic",
    base: "https://api.anthropic.com/v1",
    match: k => /^sk-ant-[0-9A-Za-z_-]{20,}$/.test(k),
    prefer: [/sonnet/, /haiku/, /opus/],
    url: "https://console.anthropic.com/settings/keys", where: "la console Anthropic",
    steps: ["Connecte-toi sur la console Anthropic et ajoute du crédit.", "« API Keys » puis « Create Key ».", "Copie la clé (sk-ant-…)."],
    limits: "Payant à l’usage. Excellent pour expliquer et rédiger." },
  { id: "xai", name: "xAI (Grok)", short: "X", color: "#111111", free: false, kind: "openai",
    base: "https://api.x.ai/v1",
    match: k => /^xai-[0-9A-Za-z]{20,}$/.test(k),
    prefer: [/grok-4.*fast(?!.*non)/, /grok-4/, /grok-3-mini/, /grok/],
    url: "https://console.x.ai/", where: "la console xAI",
    steps: ["Crée un compte sur la console xAI et ajoute du crédit.", "« API Keys » puis « Create API Key ».", "Copie la clé (xai-…)."],
    limits: "Payant à l’usage." },
  { id: "deepseek", name: "DeepSeek", short: "DS", color: "#4D6BFE", free: false, kind: "openai",
    base: "https://api.deepseek.com",
    match: k => /^sk-[0-9a-f]{32}$/.test(k),
    prefer: [/deepseek-chat/, /deepseek-reasoner/],
    url: "https://platform.deepseek.com/api_keys", where: "la plateforme DeepSeek",
    steps: ["Crée un compte sur la plateforme DeepSeek et ajoute quelques euros.", "« API keys » puis « Create new API key ».", "Copie la clé (sk-…)."],
    limits: "Payant mais très bon marché." },
  { id: "together", name: "Together AI", short: "T", color: "#0F6FFF", free: false, kind: "openai",
    base: "https://api.together.xyz/v1",
    match: k => /^tgp_v1_[0-9A-Za-z_-]{20,}$/.test(k) || /^[0-9a-f]{64}$/.test(k),
    prefer: [/gpt-oss-120b/, /Llama-3\.3-70B-Instruct-Turbo/, /Qwen3/, /DeepSeek-V3/],
    url: "https://api.together.ai/settings/api-keys", where: "Together AI",
    steps: ["Crée un compte Together AI et ajoute du crédit.", "Settings > API Keys.", "Copie la clé."],
    limits: "Payant à l’usage." }
];
export const byId = id => PROVIDERS.find(p => p.id === id);

/* Fournisseurs possibles pour une clé (plusieurs si le format est ambigu : on teste ensuite). */
export function detect(raw) {
  const k = String(raw || "").trim();
  if (k.length < 20) return [];
  return PROVIDERS.filter(p => p.match(k));
}

/* ---------------- Modèles ---------------- */
const num = s => (String(s).match(/\d+(\.\d+)?/g) || []).map(Number);
function cmpVersion(a, b) {
  const x = num(a), y = num(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (y[i] || 0) - (x[i] || 0); if (d) return d; }
  return 0;
}
export function rankModels(p, models) {
  const tier = m => { const i = p.prefer.findIndex(r => r.test(m.id)); return i < 0 ? 99 : i; };
  return models.slice().sort((a, b) =>
    (b.free ? 1 : 0) - (a.free ? 1 : 0) || tier(a) - tier(b) || (/preview|exp|beta/i.test(a.id) - /preview|exp|beta/i.test(b.id)) || cmpVersion(a.id, b.id));
}

class ApiError extends Error {
  constructor(status, msg, kind) { super(msg); this.status = status; this.kind = kind; }
}
async function jfetch(url, opt) {
  let r;
  try { r = await fetch(url, opt); }
  catch (e) { if (e.name === "AbortError") throw e; throw new ApiError(0, "Impossible de joindre le fournisseur (connexion, bloqueur de publicités ou appel refusé depuis un site web).", "network"); }
  if (!r.ok) throw await toError(r);
  return r;
}
async function toError(r) {
  let msg = "";
  try { const j = await r.json(); msg = (j.error && (j.error.message || j.error)) || j.message || j.detail || ""; if (typeof msg !== "string") msg = JSON.stringify(msg); }
  catch (e) { try { msg = await r.text(); } catch (_) {} }
  const s = r.status;
  const kind = s === 401 || s === 403 ? "auth" : s === 429 ? "quota" : s === 402 ? "credit" : s === 404 ? "model" : s >= 500 ? "server" : "bad";
  return new ApiError(s, String(msg).slice(0, 300), kind);
}
const bearer = (p, key) => Object.assign({ Authorization: "Bearer " + key }, p.headers || {});

/* Vérifie la clé et renvoie ses modèles (triés, le meilleur choix d'abord). */
export async function listModels(p, key, signal) {
  let models = [];
  if (p.kind === "gemini") {
    const r = await jfetch(`${p.base}/models?pageSize=1000`, { signal, headers: { "x-goog-api-key": key } });
    const j = await r.json();
    models = (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes("generateContent"))
      .map(m => ({ id: m.name.replace(/^models\//, ""), name: m.displayName || m.name }));
  } else if (p.kind === "anthropic") {
    const r = await jfetch(`${p.base}/models?limit=100`, { signal, headers: anthropicHeaders(key) });
    models = ((await r.json()).data || []).map(m => ({ id: m.id, name: m.display_name || m.id }));
  } else if (p.id === "cohere") {
    const r = await jfetch("https://api.cohere.com/v1/models?endpoint=chat&page_size=100", { signal, headers: bearer(p, key) });
    models = ((await r.json()).models || []).map(m => ({ id: m.name, name: m.name }));
  } else {
    if (p.check) await jfetch(p.check, { signal, headers: bearer(p, key) });
    const r = await jfetch(`${p.base}/models`, { signal, headers: bearer(p, key) });
    const j = await r.json();
    models = (j.data || j.models || []).map(m => {
      const free = p.id === "openrouter" ? (/:free$/.test(m.id) || (m.pricing && +m.pricing.prompt === 0 && +m.pricing.completion === 0)) : undefined;
      const outText = !(m.architecture && m.architecture.output_modalities) || m.architecture.output_modalities.includes("text");
      const ins = m.architecture && m.architecture.input_modalities;
      return outText ? { id: m.id, name: m.name || m.id, free, img: Array.isArray(ins) ? ins.includes("image") : undefined } : null;
    }).filter(Boolean);
    if (p.id === "huggingface") models = models.slice(0, 400);
  }
  models = models.filter(m => !NOT_CHAT.test(m.id));
  if (!models.length) throw new ApiError(200, "Aucun modèle de discussion disponible avec cette clé.", "model");
  return rankModels(p, models).map(m => ({ id: m.id, name: m.name, free: m.free || undefined, img: m.img }));
}

/* Teste les fournisseurs possibles pour une clé et garde le premier qui l'accepte. */
export async function identify(key) {
  const cands = detect(key);
  if (!cands.length) throw new ApiError(0, "Format de clé inconnu. Vérifie que tu as copié toute la clé.", "format");
  let last = null;
  for (const p of cands) {
    try { const models = await listModels(p, key); return { provider: p, models }; }
    catch (e) { last = e; if (e.kind === "network" && cands.length === 1) throw e; }
  }
  throw last;
}

/* ---------------- Photos et PDF ----------------
   canSee : le modèle lit-il les images ? true / false / null (on ne sait pas : on essaie).
   nativePdf : le fournisseur lit-il un PDF tel quel ? Sinon on lui envoie le texte extrait. */
export function canSee(p, model, info) {
  if (info && typeof info.img === "boolean") return info.img;
  const m = String(model || "").toLowerCase();
  const VISION = /vision|[-_.]vl\b|vl-|llava|llama-4|scout|maverick|gemma-3|pixtral|qwen[\d.]*-?vl|gpt-4o|gpt-4\.1|gpt-5|claude|gemini|grok-4|internvl|molmo|minicpm-v|phi-4-multimodal|kimi-vl|glm-4\.\dv/;
  switch (p && p.id) {
    case "gemini": return true;
    case "anthropic": return true;
    case "openai": return /gpt-3\.5|o1-mini|o3-mini|davinci|babbage/.test(m) ? false : true;
    case "groq": return /llama-4|scout|maverick|vision/.test(m);
    case "cerebras": case "deepseek": return false;
    case "cohere": return /vision/.test(m);
    case "mistral": return /codestral|devstral|nemo|mathstral|saba|ministral-(3|8)b-24/.test(m) ? false : /pixtral|medium|small|large|magistral|ministral/.test(m) ? true : null;
    case "xai": return /grok-3|grok-code/.test(m) ? false : /grok-4|vision|image/.test(m) ? true : null;
    default: return VISION.test(m) ? true : null;
  }
}
export const nativePdf = p => !!p && (p.kind === "gemini" || p.kind === "anthropic");

/* Pièces jointes déjà préparées par prompt.js : {k:"img",mime,data} | {k:"pdf",data} | {k:"txt",text} */
const textOf = m => { const extra = (m.att || []).filter(a => a.k === "txt").map(a => a.text); return [m.content, ...extra].filter(Boolean).join("\n\n") || "(Voir la pièce jointe.)"; };
function toGemini(m) {
  const parts = (m.att || []).filter(a => a.k !== "txt").map(a => ({ inlineData: { mimeType: a.k === "pdf" ? "application/pdf" : a.mime, data: a.data } }));
  parts.push({ text: m.att && m.att.length ? textOf(m) : m.content });
  return { role: m.role === "assistant" ? "model" : "user", parts };
}
function toAnthropic(m) {
  if (!m.att || !m.att.length) return { role: m.role, content: m.content };
  const c = m.att.filter(a => a.k !== "txt").map(a => a.k === "pdf"
    ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: a.data } }
    : { type: "image", source: { type: "base64", media_type: a.mime, data: a.data } });
  c.push({ type: "text", text: textOf(m) });
  return { role: m.role, content: c };
}
function toOpenAI(m) {
  if (!m.att || !m.att.length) return { role: m.role, content: m.content };
  const c = [{ type: "text", text: textOf(m) }];
  m.att.filter(a => a.k === "img").forEach(a => c.push({ type: "image_url", image_url: { url: "data:" + a.mime + ";base64," + a.data } }));
  return { role: m.role, content: c.length === 1 ? c[0].text : c };
}

/* ---------------- Discussion (en continu) ---------------- */
function anthropicHeaders(key) {
  return { "x-api-key": key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true", "content-type": "application/json" };
}
async function* sse(res) {
  const reader = res.body.getReader(), dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).replace(/\r$/, ""); buf = buf.slice(i + 1);
      if (!line.startsWith("data:")) continue;
      const d = line.slice(5).trim();
      if (!d || d === "[DONE]") continue;
      try { yield JSON.parse(d); } catch (e) {}
    }
  }
}

/* messages : [{role:"user"|"assistant", content, att?}] ; system : texte. onText reçoit chaque morceau. */
export async function chat({ provider: p, key, model, system, messages, signal, onText, temperature = 0.35 }) {
  let res, out = "";
  const emit = t => { if (t) { out += t; onText && onText(t, out); } };
  if (p.kind === "gemini") {
    const body = { systemInstruction: { parts: [{ text: system }] },
      contents: messages.map(toGemini),
      generationConfig: { temperature } };
    res = await jfetch(`${p.base}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
      { method: "POST", signal, headers: { "content-type": "application/json", "x-goog-api-key": key }, body: JSON.stringify(body) });
    for await (const j of sse(res)) {
      if (j.error) throw new ApiError(500, j.error.message || "Erreur", "server");
      const c = j.candidates && j.candidates[0];
      ((c && c.content && c.content.parts) || []).forEach(part => { if (!part.thought) emit(part.text); });
      if (c && c.finishReason === "SAFETY") emit("\n\n_(Réponse interrompue par le filtre du fournisseur.)_");
    }
  } else if (p.kind === "anthropic") {
    res = await jfetch(`${p.base}/messages`, { method: "POST", signal, headers: anthropicHeaders(key),
      body: JSON.stringify({ model, system, messages: messages.map(toAnthropic), max_tokens: 4096, stream: true, temperature }) });
    for await (const j of sse(res)) {
      if (j.type === "content_block_delta" && j.delta && j.delta.type === "text_delta") emit(j.delta.text);
      if (j.type === "error") throw new ApiError(500, (j.error && j.error.message) || "Erreur", "server");
    }
  } else {
    const body = { model, stream: true, messages: [{ role: "system", content: system }].concat(messages.map(toOpenAI)) };
    if (!p.noTemp) body.temperature = temperature;
    res = await jfetch(`${p.base}/chat/completions`, { method: "POST", signal,
      headers: Object.assign({ "content-type": "application/json" }, bearer(p, key)), body: JSON.stringify(body) });
    for await (const j of sse(res)) {
      if (j.error) throw new ApiError(500, j.error.message || "Erreur", "server");
      const d = j.choices && j.choices[0] && j.choices[0].delta;
      if (d && typeof d.content === "string") emit(d.content);
      else if (d && Array.isArray(d.content)) d.content.forEach(x => emit(x.text));
    }
  }
  return out;
}

export function explain(e, p) {
  const n = p ? p.name : "le fournisseur";
  if (!e) return "Erreur inconnue.";
  switch (e.kind) {
    case "auth": return `${n} refuse la clé (invalide, supprimée ou sans accès à ce modèle).`;
    case "quota": return `Limite gratuite atteinte chez ${n} pour le moment. Attends un peu ou passe sur une autre clé ou un autre modèle.`;
    case "credit": return `Plus de crédit chez ${n}.`;
    case "model": return `Ce modèle n’est pas disponible chez ${n}. Choisis-en un autre.`;
    case "network": return e.message;
    case "server": return `${n} rencontre un problème (${e.status || "?"}). Réessaie dans un instant.`;
    case "format": return e.message;
    default: return `${n} a répondu : ${e.message || "erreur " + e.status}`;
  }
}
