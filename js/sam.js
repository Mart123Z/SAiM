/* SAM, la mascotte : le logo dessiné en SVG (aucune image) et ses animations.
   États : idle (respire), wake (pirouette au clic), listen (écoute), think (réfléchit : tourne),
   speak (parle : rebondit), happy, error. */
const LEFT = `<path class="arc" d="M86.8 40.6A38 38 0 0 0 12 50L22 50"/>
    <path class="eye" d="M22 50C29 50 29.5 59.7 38 59.7A7.2 7.2 0 1 0 32.9 47.4"/>`;
const RIGHT = `<path class="arc" d="M13.7 58.2A38 38 0 0 0 88 50L78 50"/>
    <path class="eye" d="M78 50C71 50 70.5 45.3 62 45.3A7.2 7.2 0 1 0 67.1 57.6"/>`;

export function samSVG(cls = "") {
  return `<svg class="sam ${cls}" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
  <g class="sam-body">
    <g class="sam-half sam-l">${LEFT}</g>
    <g class="sam-half sam-r">${RIGHT}</g>
  </g></svg>`;
}

/* Pose un état sur un élément contenant un SAM. « wake » et « happy » sont des animations brèves. */
export function samState(el, state) {
  if (!el) return;
  const svg = el.matches && el.matches("svg.sam") ? el : el.querySelector("svg.sam");
  if (!svg) return;
  if (state === "wake" || state === "happy" || state === "error") {
    svg.classList.remove("s-" + state); void svg.getBoundingClientRect(); svg.classList.add("s-" + state);
    setTimeout(() => svg.classList.remove("s-" + state), 900);
    return;
  }
  ["s-idle", "s-listen", "s-think", "s-speak"].forEach(c => svg.classList.remove(c));
  if (state) svg.classList.add("s-" + state);
}

/* Clignement des yeux de temps en temps, sur tous les SAM visibles. */
let blinkT = null;
export function startBlinking() {
  if (blinkT) return;
  const tick = () => {
    document.querySelectorAll("svg.sam:not(.s-think)").forEach(s => {
      s.classList.remove("blink"); void s.getBoundingClientRect(); s.classList.add("blink");
    });
    blinkT = setTimeout(tick, 3200 + Math.random() * 3800);
  };
  blinkT = setTimeout(tick, 2500);
}

/* Quand le tracé d'apparition est fini, on retire la classe (sinon le clignement effacerait les yeux). */
document.addEventListener("animationend", e => { if (e.animationName === "draw") { const s = e.target.closest && e.target.closest("svg.sam.draw"); if (s && e.target.classList.contains("eye")) s.classList.remove("draw"); } });
