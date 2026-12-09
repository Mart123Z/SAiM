/* Mode conversation : on parle à SAM (reconnaissance vocale du navigateur) et SAM répond à voix haute
   (synthèse vocale du navigateur). Gratuit : rien ne passe par l'IA à part le texte de la question. */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const canListen = !!SR;
export const canSpeak = "speechSynthesis" in window;

/* iPhone / Safari : la page ne peut parler que si la voix a été lancée une première fois pendant un toucher.
   On « débloque » donc la voix (phrase vide, muette) à chaque toucher sur SAM. */
let unlocked = false;
export function unlockSpeech() {
  if (!canSpeak || unlocked) return;
  try { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; speechSynthesis.speak(u); unlocked = true; } catch (e) {}
}
/* Après la dictée, l'iPhone reste en mode « appel » (micro) : le son sort de l'écouteur ou est coupé.
   Safari 17+ permet de repasser en mode lecture avant de parler. */
function audioSession(type) { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch (e) {} }

export function createVoice({ onInterim, onFinal, onState }) {
  let rec = null, finalText = "", listening = false;
  function listen(lang = "fr-FR") {
    if (!SR) return false;
    stopSpeaking();
    try { rec && rec.abort(); } catch (e) {}
    audioSession("play-and-record");
    rec = new SR();
    rec.lang = lang; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
    finalText = "";
    rec.onstart = () => { listening = true; onState("listen"); };
    rec.onresult = e => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript; else interim += r[0].transcript;
      }
      onInterim((finalText + " " + interim).trim());
    };
    rec.onerror = e => { listening = false; audioSession("auto"); onState(e.error === "not-allowed" || e.error === "service-not-allowed" ? "denied" : e.error === "no-speech" ? "nospeech" : "idle"); };
    rec.onend = () => { const was = listening; listening = false; const r0 = rec; rec = null; try { r0 && r0.abort(); } catch (e) {} audioSession("playback"); const t = finalText.trim(); if (t) onFinal(t); else if (was) onState("idle"); };
    try { rec.start(); return true; } catch (e) { onState("idle"); return false; }
  }
  function stop() { try { rec && rec.stop(); } catch (e) {} }
  function cancel() { listening = false; try { rec && rec.abort(); } catch (e) {} }
  return { listen, stop, cancel, get listening() { return listening; } };
}

/* Lecture à voix haute, phrase par phrase (Safari coupe les textes trop longs). */
let speaking = false, queue = [];
function pickVoice(lang) {
  const vs = speechSynthesis.getVoices().filter(v => v.lang && v.lang.toLowerCase().startsWith(lang.slice(0, 2)));
  return vs.find(v => /premium|enhanced|natural|neural|google/i.test(v.name)) || vs.find(v => v.localService) || vs[0] || null;
}
export function speak(text, { onStart, onEnd, onBlocked, lang } = {}) {
  if (!canSpeak || !text) { onEnd && onEnd(); return; }
  stopSpeaking();
  const L = lang || (/\b(the|and|is|of|to|with)\b/i.test(text) && !/\b(le|la|les|est|des|une)\b/i.test(text) ? "en-US" : /\b(el|los|las|es|una|que)\b/i.test(text) && !/\b(le|les|est|une)\b/i.test(text) ? "es-ES" : "fr-FR");
  queue = (text.match(/[^.!?…]+[.!?…]*\s*/g) || [text]).map(t => t.trim()).filter(Boolean);
  speaking = true; audioSession("playback");
  /* « SAM parle » seulement quand le son démarre vraiment ; si rien ne démarre, la voix est bloquée. */
  let started = false;
  const watch = setTimeout(() => { if (!started && speaking) { stopSpeaking(); onBlocked ? onBlocked() : onEnd && onEnd(); } }, 3000);
  const next = () => {
    if (!speaking) return;
    const part = queue.shift();
    if (!part) { speaking = false; audioSession("auto"); onEnd && onEnd(); return; }
    const u = new SpeechSynthesisUtterance(part);
    u.lang = L; const v = pickVoice(L); if (v) u.voice = v;
    u.rate = 1.04; u.pitch = 1.05;
    u.onstart = () => { if (!started) { started = true; clearTimeout(watch); onStart && onStart(); } };
    u.onend = next; u.onerror = e => { if (e && e.error === "interrupted") return; clearTimeout(watch); speaking = false; audioSession("auto"); onEnd && onEnd(); };
    speechSynthesis.speak(u);
  };
  next();
}
export function stopSpeaking() { speaking = false; queue = []; try { canSpeak && speechSynthesis.cancel(); } catch (e) {} }
export const isSpeaking = () => speaking;
if (canSpeak) { try { speechSynthesis.getVoices(); speechSynthesis.onvoiceschanged = () => speechSynthesis.getVoices(); } catch (e) {} }
