/* Génère vendor/world.json : la carte du monde (pays en SVG, projection Natural Earth),
   utilisée par l'outil « carte » de SAM. À lancer une seule fois : node tools/build-world.mjs */
import fs from "fs";
import { feature } from "topojson-client";
import { geoNaturalEarth1, geoPath } from "d3-geo";
import countries from "i18n-iso-countries";
const res = process.argv[2] || "50m";
const topo = JSON.parse(fs.readFileSync(new URL(`../node_modules/world-atlas/countries-${res}.json`, import.meta.url)));
const fc = feature(topo, topo.objects.countries);
const W = 1000, H = 520;
const proj = geoNaturalEarth1().fitExtent([[4, 4], [W - 4, H - 4]], { type: "Sphere" });
const path = geoPath(proj).digits(1);
const out = { w: W, h: H, k: proj.scale(), tx: proj.translate()[0], ty: proj.translate()[1], sphere: path({ type: "Sphere" }), c: [] };
for (const f of fc.features) {
  if (f.properties.name === "Antarctica") continue;
  const d = path(f); if (!d) continue;
  const a2 = f.properties.name === "Kosovo" ? "XK" : f.id ? countries.numericToAlpha2(f.id) : null;
  out.c.push({ a: a2 || "", n: f.properties.name, d });
}
fs.mkdirSync(new URL("../vendor/", import.meta.url), { recursive: true });
fs.writeFileSync(new URL("../vendor/world.json", import.meta.url), JSON.stringify(out));
console.log(out.c.length + " pays, " + Math.round(JSON.stringify(out).length / 1024) + " Ko, sans code ISO : " + out.c.filter(x => !x.a).map(x => x.n).join(", "));
