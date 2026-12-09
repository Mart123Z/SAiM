/* SAM, la mascotte : le trait continu du logo SAiM (œil gauche, pont des lunettes, œil droit,
   contour du visage qui finit en flèche), dessiné en SVG et animé image par image.
   États : idle (repos), listen (écoute), think = write (écrit), speak (parle) ;
   brefs : wake, happy, error, draw (tracé d'apparition).
   Chaque état « écoute / parle / écrit » existe en 3 versions (A, B, C), au choix dans les Réglages.
   Le trait entre les yeux est le pont des lunettes : il ne bouge jamais seul et reste accroché aux yeux. */
const P = {"A": "M35.30 61.29C35.43 61.23 35.84 61.08 36.11 60.96C36.38 60.84 36.64 60.71 36.90 60.56C37.16 60.41 37.42 60.25 37.67 60.08C37.92 59.91 38.16 59.72 38.40 59.53C38.64 59.33 38.87 59.13 39.10 58.91C39.32 58.69 39.54 58.46 39.75 58.22C39.96 57.98 40.17 57.74 40.36 57.48C40.55 57.22 40.74 56.96 40.92 56.68C41.09 56.41 41.26 56.13 41.41 55.84C41.57 55.55 41.72 55.25 41.85 54.95C41.99 54.65 42.11 54.35 42.23 54.04C42.34 53.73 42.44 53.41 42.54 53.09C42.63 52.77 42.71 52.45 42.78 52.13C42.84 51.80 42.90 51.48 42.94 51.15C42.99 50.82 43.02 50.49 43.04 50.17C43.06 49.84 43.07 49.51 43.07 49.19C43.06 48.86 43.05 48.54 43.02 48.22C42.99 47.90 42.95 47.58 42.90 47.26C42.84 46.95 42.78 46.64 42.70 46.34C42.63 46.03 42.54 45.73 42.44 45.44C42.34 45.15 42.23 44.86 42.11 44.58C41.99 44.31 41.86 44.03 41.72 43.77C41.57 43.51 41.42 43.25 41.26 43.01C41.09 42.77 40.92 42.53 40.74 42.31C40.56 42.08 40.37 41.87 40.17 41.66C39.97 41.46 39.76 41.27 39.54 41.09C39.33 40.91 39.10 40.74 38.87 40.59C38.64 40.43 38.41 40.29 38.16 40.16C37.92 40.03 37.67 39.91 37.42 39.81C37.16 39.71 36.90 39.62 36.64 39.54C36.38 39.47 36.11 39.40 35.84 39.36C35.57 39.31 35.30 39.28 35.03 39.26C34.75 39.24 34.47 39.23 34.20 39.24C33.92 39.25 33.64 39.28 33.36 39.32C33.08 39.35 32.81 39.41 32.53 39.47C32.25 39.54 31.98 39.62 31.70 39.71C31.43 39.81 31.16 39.92 30.89 40.04C30.62 40.16 30.36 40.29 30.10 40.44C29.84 40.59 29.58 40.75 29.33 40.92C29.08 41.09 28.84 41.28 28.60 41.47C28.36 41.67 28.13 41.87 27.90 42.09C27.68 42.31 27.46 42.54 27.25 42.78C27.04 43.02 26.83 43.26 26.64 43.52C26.45 43.78 26.26 44.04 26.08 44.32C25.91 44.59 25.74 44.87 25.59 45.16C25.43 45.45 25.28 45.75 25.15 46.05C25.01 46.35 24.89 46.65 24.77 46.96C24.66 47.27 24.56 47.59 24.46 47.91C24.37 48.23 24.29 48.55 24.22 48.87C24.16 49.20 24.10 49.52 24.06 49.85C24.01 50.18 23.98 50.51 23.96 50.83C23.94 51.16 23.93 51.49 23.93 51.81C23.94 52.14 23.95 52.46 23.98 52.78C24.01 53.10 24.05 53.42 24.10 53.74C24.16 54.05 24.22 54.36 24.30 54.66C24.37 54.97 24.46 55.27 24.56 55.56C24.66 55.85 24.77 56.14 24.89 56.42C25.01 56.69 25.14 56.97 25.28 57.23C25.43 57.49 25.58 57.75 25.74 57.99C25.91 58.23 26.08 58.47 26.26 58.69C26.44 58.92 26.63 59.13 26.83 59.34C27.03 59.54 27.24 59.73 27.46 59.91C27.67 60.09 27.90 60.26 28.13 60.41C28.36 60.57 28.59 60.71 28.84 60.84C29.08 60.97 29.33 61.09 29.58 61.19C29.84 61.29 30.10 61.38 30.36 61.46C30.62 61.53 30.89 61.60 31.16 61.64C31.43 61.69 31.70 61.72 31.97 61.74C32.25 61.76 32.53 61.77 32.80 61.76C33.08 61.75 33.36 61.72 33.64 61.68C33.92 61.65 34.19 61.59 34.47 61.53C34.75 61.46 34.73 61.55 35.30 61.29", "B": "M35.30 61.29C35.86 61.02 36.98 60.50 37.85 59.96C38.72 59.42 39.61 58.75 40.51 58.04C41.41 57.33 42.33 56.52 43.25 55.69C44.17 54.86 45.10 53.95 46.02 53.04C46.94 52.14 47.86 51.19 48.77 50.26C49.67 49.33 50.57 48.38 51.45 47.47C52.33 46.57 53.20 45.67 54.04 44.85C54.87 44.02 55.69 43.22 56.47 42.52C57.25 41.82 58.22 41.04 58.71 40.64", "C": "M58.71 40.64C59.20 40.23 59.18 40.26 59.43 40.09C59.67 39.92 59.93 39.77 60.18 39.62C60.43 39.48 60.69 39.35 60.96 39.23C61.22 39.11 61.48 39.00 61.75 38.91C62.02 38.82 62.29 38.74 62.56 38.67C62.83 38.61 63.10 38.55 63.38 38.52C63.65 38.48 63.92 38.45 64.19 38.44C64.46 38.43 64.74 38.44 65.00 38.46C65.27 38.48 65.54 38.51 65.80 38.55C66.07 38.60 66.33 38.66 66.59 38.73C66.84 38.81 67.10 38.90 67.35 39.00C67.59 39.10 67.84 39.21 68.08 39.34C68.31 39.46 68.55 39.60 68.77 39.76C69.00 39.91 69.21 40.07 69.43 40.25C69.64 40.43 69.84 40.62 70.04 40.81C70.23 41.01 70.42 41.22 70.60 41.44C70.77 41.66 70.94 41.90 71.10 42.14C71.26 42.38 71.41 42.63 71.55 42.88C71.69 43.14 71.82 43.41 71.94 43.68C72.05 43.95 72.16 44.24 72.26 44.52C72.36 44.81 72.44 45.10 72.51 45.40C72.59 45.70 72.65 46.01 72.70 46.31C72.75 46.62 72.79 46.93 72.82 47.25C72.85 47.56 72.86 47.88 72.87 48.20C72.87 48.52 72.86 48.84 72.84 49.16C72.82 49.48 72.79 49.81 72.75 50.13C72.70 50.45 72.65 50.77 72.58 51.09C72.51 51.41 72.43 51.72 72.34 52.04C72.25 52.35 72.15 52.66 72.04 52.96C71.93 53.27 71.81 53.57 71.67 53.87C71.54 54.16 71.40 54.45 71.24 54.74C71.09 55.02 70.93 55.30 70.75 55.57C70.58 55.83 70.40 56.10 70.21 56.35C70.02 56.60 69.82 56.85 69.62 57.08C69.41 57.31 69.19 57.54 68.97 57.75C68.75 57.97 68.52 58.17 68.29 58.36C68.06 58.56 67.82 58.74 67.57 58.91C67.33 59.08 67.07 59.23 66.82 59.38C66.57 59.52 66.31 59.65 66.04 59.77C65.78 59.89 65.52 60.00 65.25 60.09C64.98 60.18 64.71 60.26 64.44 60.33C64.17 60.39 63.90 60.45 63.62 60.48C63.35 60.52 63.08 60.55 62.81 60.56C62.54 60.57 62.26 60.56 62.00 60.54C61.73 60.52 61.46 60.49 61.20 60.45C60.93 60.40 60.67 60.34 60.41 60.27C60.16 60.19 59.90 60.10 59.65 60.00C59.41 59.90 59.16 59.79 58.92 59.66C58.69 59.54 58.45 59.40 58.23 59.24C58.00 59.09 57.79 58.93 57.57 58.75C57.36 58.57 57.16 58.38 56.96 58.19C56.77 57.99 56.58 57.78 56.40 57.56C56.23 57.34 56.06 57.10 55.90 56.86C55.74 56.62 55.59 56.37 55.45 56.12C55.31 55.86 55.18 55.59 55.06 55.32C54.95 55.05 54.84 54.76 54.74 54.48C54.64 54.19 54.56 53.90 54.49 53.60C54.41 53.30 54.35 52.99 54.30 52.69C54.25 52.38 54.21 52.07 54.18 51.75C54.15 51.44 54.14 51.12 54.13 50.80C54.13 50.48 54.14 50.16 54.16 49.84C54.18 49.52 54.21 49.19 54.25 48.87C54.30 48.55 54.35 48.23 54.42 47.91C54.49 47.59 54.57 47.28 54.66 46.96C54.75 46.65 54.85 46.34 54.96 46.04C55.07 45.73 55.19 45.43 55.33 45.13C55.46 44.84 55.60 44.55 55.76 44.26C55.91 43.98 56.07 43.70 56.25 43.43C56.42 43.17 56.60 42.90 56.79 42.65C56.98 42.40 57.18 42.15 57.38 41.92C57.59 41.69 57.81 41.46 58.03 41.25C58.25 41.03 58.48 40.83 58.71 40.64C58.94 40.44 59.18 40.26 59.43 40.09C59.67 39.92 59.93 39.77 60.18 39.62C60.43 39.48 60.69 39.35 60.96 39.23C61.22 39.11 61.48 39.00 61.75 38.91C62.02 38.82 62.29 38.74 62.56 38.67C62.83 38.61 63.10 38.55 63.38 38.52C63.65 38.48 63.92 38.45 64.19 38.44C64.46 38.43 64.74 38.44 65.00 38.46C65.27 38.48 65.54 38.51 65.80 38.55C66.07 38.60 66.08 38.56 66.59 38.73", "D": "M66.59 38.73C67.10 38.91 68.12 39.29 68.87 39.62C69.62 39.94 70.36 40.29 71.07 40.68C71.78 41.06 72.47 41.47 73.13 41.91C73.80 42.36 74.43 42.83 75.03 43.33C75.62 43.83 76.19 44.36 76.71 44.93C77.22 45.49 77.70 46.08 78.13 46.71C78.55 47.33 78.93 47.98 79.24 48.67C79.55 49.36 79.81 50.07 80.00 50.82C80.19 51.57 80.28 52.30 80.38 53.17C80.47 54.03 80.54 55.05 80.57 56.00C80.59 56.95 80.57 57.90 80.51 58.84C80.45 59.79 80.34 60.74 80.20 61.68C80.06 62.62 79.87 63.55 79.64 64.48C79.42 65.40 79.15 66.32 78.85 67.23C78.54 68.13 78.19 69.03 77.81 69.90C77.43 70.78 77.00 71.64 76.54 72.48C76.08 73.32 75.58 74.14 75.05 74.94C74.52 75.74 73.95 76.52 73.35 77.27C72.74 78.02 72.11 78.75 71.44 79.44C70.78 80.14 70.08 80.81 69.35 81.45C68.63 82.08 67.87 82.69 67.09 83.26C66.31 83.84 65.50 84.38 64.67 84.88C63.85 85.38 62.99 85.85 62.12 86.28C61.25 86.71 60.36 87.11 59.45 87.46C58.54 87.81 57.62 88.13 56.68 88.40C55.75 88.67 54.79 88.91 53.84 89.10C52.88 89.29 51.91 89.44 50.93 89.54C49.96 89.65 48.98 89.72 48.00 89.74C47.02 89.76 46.03 89.74 45.05 89.67C44.07 89.61 43.09 89.50 42.12 89.35C41.15 89.20 40.18 89.01 39.22 88.78C38.26 88.54 37.31 88.27 36.37 87.95C35.44 87.63 34.51 87.27 33.60 86.87C32.70 86.47 31.81 86.03 30.94 85.56C30.07 85.08 29.21 84.56 28.39 84.01C27.56 83.46 26.76 82.87 25.98 82.24C25.20 81.62 24.45 80.96 23.73 80.27C23.01 79.58 22.32 78.86 21.66 78.10C21.00 77.35 20.37 76.57 19.78 75.76C19.18 74.95 18.63 74.12 18.11 73.26C17.59 72.40 17.10 71.52 16.66 70.62C16.21 69.71 15.80 68.79 15.44 67.85C15.08 66.91 14.75 65.95 14.47 64.98C14.19 64.02 13.95 63.03 13.75 62.04C13.55 61.05 13.40 60.04 13.29 59.04C13.18 58.03 13.11 57.01 13.09 56.00C13.07 54.99 13.09 53.97 13.16 52.95C13.22 51.94 13.34 50.92 13.49 49.92C13.65 48.91 13.85 47.90 14.09 46.91C14.33 45.92 14.62 44.94 14.95 43.97C15.28 43.00 15.65 42.05 16.07 41.11C16.48 40.17 16.93 39.25 17.43 38.35C17.92 37.45 18.46 36.57 19.03 35.71C19.60 34.86 20.21 34.03 20.86 33.23C21.50 32.42 22.19 31.64 22.90 30.90C23.61 30.16 24.36 29.44 25.14 28.76C25.92 28.08 26.73 27.43 27.57 26.82C28.40 26.20 29.27 25.63 30.15 25.09C31.04 24.55 31.96 24.05 32.89 23.59C33.82 23.13 34.78 22.71 35.75 22.34C36.72 21.96 37.71 21.63 38.71 21.34C39.71 21.04 40.73 20.80 41.76 20.59C42.78 20.39 43.82 20.23 44.86 20.12C45.90 20.01 46.95 19.94 48.00 19.92C49.05 19.90 50.10 19.92 51.15 19.99C52.20 20.06 53.25 20.18 54.29 20.34C55.33 20.50 56.37 20.71 57.39 20.96C58.41 21.21 59.43 21.51 60.43 21.85C61.43 22.19 62.42 22.58 63.39 23.00C64.35 23.43 65.76 24.18 66.24 24.41", "R": "M56.26 25.07L66.24 24.41L61.30 15.72", "cL": [33.5, 50.5], "cR": [63.5, 49.5]};
const [LX, LY] = P.cL, [RX, RY] = P.cR, CX = 47, CY = 55, N = 60, ND = 220;
const AEND = [35.30, 61.29], CSTART = [58.71, 40.64], DSTART = [66.59, 38.73];

export const SAM_ANIMS = {
  listen: { label: "Quand il écoute", v: { A: "Penché vers toi", B: "Les yeux écoutent", C: "Halo" } },
  speak: { label: "Quand il parle", v: { A: "Onde sur le visage", B: "Rebond", C: "Ondes qui sortent" } },
  write: { label: "Quand il écrit", v: { A: "Le trait s’écrit", B: "Regard qui lit", C: "Trois points" } }
};
let choice = { listen: "A", speak: "A", write: "A" };
export function setSamAnims(c) { choice = Object.assign({ listen: "A", speak: "A", write: "A" }, c || {}); }

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = x => x < .5 ? 2 * x * x : 1 - ((-2 * x + 2) ** 2) / 2;
const sc = (cx, cy, sx, sy) => `translate(${cx} ${cy}) scale(${sx} ${sy}) translate(${-cx} ${-cy})`;
const pt = (cx, cy, r, a) => { const t = a * Math.PI / 180; return [(cx + r * Math.cos(t)).toFixed(2), (cy + r * Math.sin(t)).toFixed(2)]; };
const arc = (cx, cy, r, a0, a1) => { const p = pt(cx, cy, r, a0), q = pt(cx, cy, r, a1); return `M${p[0]} ${p[1]}A${r.toFixed(2)} ${r.toFixed(2)} 0 0 1 ${q[0]} ${q[1]}`; };
const blink = t => { const p = t % 3.7; return p < .16 ? 1 - .85 * Math.sin(Math.PI * p / .16) : 1; };
function speech(t) { const p = t % 3.4, on = p < 2.7 ? Math.min(1, p / .15, (2.7 - p) / .15) : 0; return clamp(on * Math.abs(Math.sin(t * 8.5)) ** .8 * (.55 + .45 * Math.sin(t * 2.3 + 1.7)), 0, 1); }
function mic(t) { const p = t % 4.1, on = p < 3.2 ? Math.min(1, p / .3, (3.2 - p) / .3) : 0; return clamp(on * (.5 + .5 * Math.sin(t * 5.1)) * (.6 + .4 * Math.sin(t * 1.7 + .5)), 0, 1); }

let uid = 0;
export function samSVG(cls = "") {
  const id = "samg" + (uid++);
  const draw = /\bdraw\b/.test(cls) ? ' data-once="draw"' : "";
  return `<svg class="sam ${cls}" viewBox="0 0 100 100" aria-hidden="true" focusable="false" data-state="idle"${draw}><defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="13.09" y1="15.72" x2="80.57" y2="89.74"><stop offset="0" class="sg1"/><stop offset=".5" class="sg2"/><stop offset="1" class="sg3"/></linearGradient></defs>
<g class="all"><g transform="translate(5.72 0.14) scale(0.9457)" fill="none" stroke="url(#${id})" stroke-width="8.46" stroke-linecap="round" stroke-linejoin="round">
<g class="fx" stroke-width="2.6"></g><g class="face"><path class="pD" d="${P.D}"/><path class="pR" d="${P.R}"/></g><path class="pB" d="${P.B}"/>
<g class="eL"><path class="pA" d="${P.A}"/></g><g class="eR"><path class="pC" d="${P.C}"/></g>
<g class="dots" fill="url(#${id})" stroke="none"></g><circle class="pen" r="0" fill="url(#${id})" stroke="none"/></g></g></svg>`;
}

const RT = new WeakMap();
function build(svg) {
  const q = s => svg.querySelector(s);
  const r = { all: q(".all"), face: q(".face"), B: q(".pB"), eL: q(".eL"), eR: q(".eR"), fx: q(".fx"), dots: q(".dots"), pen: q(".pen"), key: "", ek: "" };
  r.paths = [q(".pA"), r.B, q(".pC"), q(".pD"), q(".pR")];
  r.lens = r.paths.map(p => p.getTotalLength());
  r.total = r.lens.reduce((a, b) => a + b, 0);
  const sample = (el, L, n) => { const out = []; for (let i = 0; i <= n; i++) { const a = el.getPointAtLength(L * i / n), b = el.getPointAtLength(Math.min(L, L * i / n + .4)), c = el.getPointAtLength(Math.max(0, L * i / n - .4)); const dx = b.x - c.x, dy = b.y - c.y, m = Math.hypot(dx, dy) || 1; out.push([a.x, a.y, -dy / m, dx / m]); } return out; };
  r.bs = sample(r.B, r.lens[1], N); r.ds = sample(r.paths[3], r.lens[3], ND);
  let ym = -1; r.ds.forEach(([, y], i) => { if (y > ym) { ym = y; r.uChin = i / ND; } });
  return r;
}
function reset(r) {
  ["all", "face", "eL", "eR", "B"].forEach(k => r[k].removeAttribute("transform"));
  r.B.setAttribute("d", P.B); r.paths[3].setAttribute("d", P.D); r.fx.innerHTML = ""; r.dots.innerHTML = ""; r.pen.setAttribute("r", 0); r.ek = "";
  r.paths.forEach(p => { p.style.strokeDasharray = ""; p.style.strokeDashoffset = ""; p.style.visibility = ""; });
}
const mv = (p, c, s, tx, ty, sy) => [c[0] + s * (p[0] - c[0]) + tx - p[0], c[1] + s * sy * (p[1] - c[1]) + ty - p[1]];
function eyes(r, s, tx, ty, sy, chin) {
  const k = [s, tx, ty, sy].map(v => v.toFixed(3)).join() + (chin ? chin.a.toFixed(2) + "," + chin.ph.toFixed(2) : "");
  if (k === r.ek) return; r.ek = k;
  r.eL.setAttribute("transform", `translate(${tx} ${ty}) ${sc(LX, LY, s, s * sy)}`); r.eR.setAttribute("transform", `translate(${tx} ${ty}) ${sc(RX, RY, s, s * sy)}`);
  const dL = mv(AEND, [LX, LY], s, tx, ty, sy), dR = mv(CSTART, [RX, RY], s, tx, ty, sy), dD = mv(DSTART, [RX, RY], s, tx, ty, sy);
  let d = ""; r.bs.forEach(([x, y], i) => { const u = i / N; d += (i ? "L" : "M") + (x + (1 - u) * dL[0] + u * dR[0]).toFixed(2) + " " + (y + (1 - u) * dL[1] + u * dR[1]).toFixed(2); }); r.B.setAttribute("d", d);
  d = ""; r.ds.forEach(([x, y, nx, ny], i) => { const u = i / ND, w0 = Math.max(0, 1 - u / .08) ** 2; let o = 0; if (chin && chin.a) { const w = (u - r.uChin) / .13; if (Math.abs(w) < 1) o = chin.a * Math.sin(Math.PI * 3 * w - chin.ph) * Math.cos(Math.PI * w / 2) ** 2; } d += (i ? "L" : "M") + (x + w0 * dD[0] + nx * o).toFixed(2) + " " + (y + w0 * dD[1] + ny * o).toFixed(2); }); r.paths[3].setAttribute("d", d);
}
function drawTo(r, a, b, pen) {
  let o = 0, at = null;
  r.paths.forEach((el, i) => { const l = r.lens[i], s = clamp(a * r.total - o, 0, l), e = clamp(b * r.total - o, 0, l);
    if (e - s < .05) el.style.visibility = "hidden"; else { el.style.visibility = ""; el.style.strokeDasharray = `${e - s} ${l + 20}`; el.style.strokeDashoffset = `${-s}`; }
    if (pen && !at && b * r.total <= o + l) { const q = el.getPointAtLength(clamp(b * r.total - o, 0, l)); at = [q.x, q.y]; } o += l; });
  if (at) { r.pen.setAttribute("cx", at[0]); r.pen.setAttribute("cy", at[1]); r.pen.setAttribute("r", 5.6); } else r.pen.setAttribute("r", 0);
}

const A = {
  idle(r, t) { const b = 1 + .012 * Math.sin(t * 1.6); r.all.setAttribute("transform", sc(50, 55, b, b)); eyes(r, 1, 0, 0, blink(t)); },
  listenA(r, t) { r.all.setAttribute("transform", `rotate(${(-7 + 1.5 * Math.sin(t * 1.3)).toFixed(2)} 50 60)`); eyes(r, 1.05, .8, 0, blink(t)); let h = ""; for (let i = 0; i < 3; i++) { const p = (t * .7 + i / 3) % 1; h += `<path d="${arc(CX, CY, 56 - p * 15, -26, 26)}" opacity="${(Math.sin(Math.PI * p) * .75).toFixed(2)}"/>`; } r.fx.innerHTML = h; },
  listenB(r, t) { const m = mic(t); eyes(r, 1 + .14 * m, 0, 0, blink(t + 1)); },
  listenC(r, t) { const m = mic(t), b = 1 + .02 * Math.sin(t * 1.8); r.all.setAttribute("transform", sc(CX, CY, b, b)); r.fx.innerHTML = `<circle cx="${CX}" cy="${CY}" r="${(43 + 5 * m).toFixed(2)}" opacity="${(.15 + .45 * m).toFixed(2)}" stroke-width="${(1.6 + 2 * m).toFixed(2)}"/><circle cx="${CX}" cy="${CY}" r="${(49 + 8 * m).toFixed(2)}" opacity="${(.12 * m).toFixed(2)}" stroke-width="1.2"/>`; eyes(r, 1, 0, 0, blink(t)); },
  speakA(r, t) { const s = speech(t); eyes(r, 1, 0, 0, blink(t), { a: 3.4 * s, ph: t * 14 }); },
  speakB(r, t) { const s = speech(t); r.all.setAttribute("transform", sc(50, 95, 1 - .035 * s, 1 + .06 * s)); eyes(r, 1, 0, -.6 * s, 1 - .3 * s); },
  speakC(r, t) { const s = speech(t); r.face.setAttribute("transform", `rotate(${(-4 * s).toFixed(2)} 66.59 38.73)`); let h = ""; for (let i = 0; i < 3; i++) { const p = (t * 1.1 + i / 3) % 1; h += `<path d="${arc(66.24, 24.41, 6 + p * 20, -82, -8)}" opacity="${((1 - p) * Math.sin(Math.PI * Math.min(1, p * 3)) * (.25 + .75 * s)).toFixed(2)}"/>`; } r.fx.innerHTML = h; eyes(r, 1, 0, 0, blink(t)); },
  writeA(r, t) { const p = (t % 3.6) / 3.6; let a = 0, b = 1; if (p < .55) b = ease(p / .55); else if (p >= .72) a = ease((p - .72) / .28); drawTo(r, a, b, p < .55); },
  writeB(r, t) { const T = 1.3, line = Math.floor(t / T) % 3, p = (t % T) / T; const x = p < .8 ? -2.4 + 4.8 * (p / .8) : 2.4 - 4.8 * ease((p - .8) / .2), y = -1 + line * 1.1; eyes(r, 1, x, y, 1); r.all.setAttribute("transform", `rotate(${p > .8 ? (2 * Math.sin(Math.PI * (p - .8) / .2)).toFixed(2) : 0} ${CX} ${CY})`); },
  writeC(r, t) { let h = ""; [39, 47, 55].forEach((x, i) => { const o = -3 * Math.max(0, Math.sin(t * 7 - i * .9)); h += `<circle cx="${x}" cy="${(73 + o).toFixed(2)}" r="3.4"/>`; }); r.dots.innerHTML = h; eyes(r, 1, 0, 1, blink(t)); }
};
const ONCE = { wake: .85, happy: .8, error: .5, draw: 1.3 };

/* Pose un état sur un élément contenant un SAM (ou sur le SVG lui-même). */
export function samState(el, state) {
  if (!el) return;
  const svg = el.matches && el.matches("svg.sam") ? el : el.querySelector("svg.sam");
  if (!svg) return;
  if (state in ONCE) { svg.dataset.once = state; delete svg.dataset.t1; return; }
  svg.dataset.state = state === "think" ? "write" : (state || "idle");
}

/* Une seule boucle anime tous les SAM visibles. */
const t0 = performance.now();
const still = matchMedia("(prefers-reduced-motion: reduce)");
function frame(now) {
  const t = (now - t0) / 1000, vh = innerHeight, vw = innerWidth;
  const list = [...document.querySelectorAll("svg.sam")].filter(s => { const b = s.getBoundingClientRect(); return b.width > 0 && b.bottom > -40 && b.top < vh + 40 && b.right > 0 && b.left < vw; });
  for (const svg of list) {
    let r = RT.get(svg); if (!r) { r = build(svg); RT.set(svg, r); }
    const st = svg.dataset.state || "idle";
    const key = st === "idle" ? "idle" : st + (choice[st] || "A");
    if (key !== r.key) { reset(r); r.key = key; }
    (A[key] || A.idle)(r, still.matches ? 0 : t);
    const once = svg.dataset.once;
    if (once) {
      if (!svg.dataset.t1) svg.dataset.t1 = String(t);
      const p = (t - +svg.dataset.t1) / ONCE[once];
      if (p >= 1 || still.matches) { delete svg.dataset.once; delete svg.dataset.t1; reset(r); r.key = ""; }
      else if (once === "draw") { reset(r); r.key = ""; drawTo(r, 0, ease(p), true); }
      else if (once === "wake") { const s = 1 - .15 * Math.sin(Math.PI * p); r.all.setAttribute("transform", `rotate(${(360 * ease(p)).toFixed(1)} ${CX} ${CY}) ${sc(CX, CY, s, s)}`); }
      else if (once === "happy") r.all.setAttribute("transform", `translate(0 ${(-7 * Math.abs(Math.sin(2 * Math.PI * p)) * (1 - p)).toFixed(2)})`);
      else if (once === "error") r.all.setAttribute("transform", `translate(${(5 * Math.sin(6 * Math.PI * p) * (1 - p)).toFixed(2)} 0)`);
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

/* Gardé pour compatibilité : le clignement fait désormais partie de chaque animation. */
export function startBlinking() {}
