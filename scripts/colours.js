/*
 * Builds colours.css: one set of colour variables per theme colour, light and dark.
 * Pink is the original. The others keep each colour's lightness and strength and turn only its
 * hue (in OKLCH), so contrast stays close to the original. Chart colours were picked by hand and
 * checked for colour-blind readers.
 *
 *   node scripts/colours.js      writes colours.css and prints the lowest contrast of each set
 */
const fs = require("node:fs");
const path = require("node:path");

const LIGHT = {
  brand: "#c92a62", "brand-deep": "#a81c4e", link: "#a81c4e", "on-brand": "#ffffff",
  hero: "#ffd9e5", "hero-deep": "#ffc4d6", "hero-soft": "#6b3f50", "hero-edge": "#b9637f",
  usual: "#a8697f", cap: "#ff9dbb", ink: "#2b0a18", soft: "#6e4655", rule: "#f3d5df", edge: "#c98ca1",
  ground: "#ffffff", panel: "#ffffff", tint: "#fff1f5", track: "#fad6e1", pop: "#2b0a18", "on-pop": "#ffffff", bar: "#eeafc3",
  "face-a": "#c92a62", "face-b": "#8f1746", "face-c": "#5a0d30", glint: "#ffc4d6",
};
const DARK = {
  link: "#ff9dbb", hero: "#2f101f", "hero-deep": "#47182e", "hero-soft": "#e3b4c4", "hero-edge": "#a05a75",
  usual: "#c08a9d", cap: "#a81c4e", ink: "#ffe9f0", soft: "#d0a5b4", rule: "#45222f", edge: "#8a5467",
  ground: "#180b12", panel: "#26121b", tint: "#211019", track: "#45222f", pop: "#ffe9f0", "on-pop": "#2b0a18", bar: "#7d4359",
};
// hue: degrees in OKLCH. deepen: makes buttons a little darker, so white text stays readable.
// s1 to s4 are the chart colours, in a fixed order.
const SETS = {
  rose: { hue: null, light: ["#d6336c", "#257de0", "#f2a600", "#00a888"], dark: ["#f2588c", "#338ced", "#d28e05", "#00a888"] },
  blue: { hue: 258, light: ["#2167d8", "#d6336c", "#f2a600", "#00a888"], dark: ["#5a97f5", "#f2588c", "#d28e05", "#00a888"] },
  violet: { hue: 294, light: ["#7a45d6", "#d6336c", "#f2a600", "#00a888"], dark: ["#a07af0", "#f2588c", "#d28e05", "#00a888"] },
  green: { hue: 158, deepen: 0.02, light: ["#0b8f5a", "#257de0", "#f2a600", "#8a4fd0"], dark: ["#1fa870", "#338ced", "#d28e05", "#a77cf0"] },
};
const ROSE_HUE = 3;

/* ---------- OKLCH and back ---------- */

const toLinear = (x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
const toGamma = (x) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);
const channels = (hex) => [1, 3, 5].map((i) => toLinear(parseInt(hex.slice(i, i + 2), 16) / 255));

function toLch(hex) {
  const [r, g, b] = channels(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, C: Math.hypot(A, B), H: (Math.atan2(B, A) * 180) / Math.PI };
}
function linear(L, C, H) {
  const a = C * Math.cos((H * Math.PI) / 180);
  const b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
/** Same lightness, new hue. The strength drops only as far as a screen needs. */
function turn(hex, hue, deepen = 0) {
  const { L: lightness, C, H } = toLch(hex);
  const L = lightness - deepen;
  if (C < 0.002) return hex;
  const h = hue + (((H - ROSE_HUE + 540) % 360) - 180); // keep small differences between the pinks
  let c = C;
  while (c > 0 && linear(L, c, h).some((v) => v < -1e-4 || v > 1.0001)) c -= 0.002;
  return "#" + linear(L, Math.max(0, c), h).map((v) => Math.round(255 * toGamma(Math.min(1, Math.max(0, v)))).toString(16).padStart(2, "0")).join("");
}

const luminance = (hex) => channels(hex).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Every pair of text and background the pages use. */
const TEXT = [
  ["ink", "ground"], ["ink", "hero"], ["ink", "hero-deep"], ["ink", "tint"], ["ink", "panel"], ["ink", "track"], ["ink", "bar"], ["soft", "ground"], ["soft", "tint"], ["soft", "panel"],
  ["hero-soft", "hero"], ["hero-soft", "hero-deep"], ["link", "ground"], ["link", "hero"], ["link", "panel"], ["on-brand", "brand"], ["on-brand", "brand-deep"], ["on-pop", "pop"], ["on-brand", "face-a"],
];

function build() {
  const sets = {};
  for (const [name, set] of Object.entries(SETS)) {
    const make = (base, chart) => ({
      ...Object.fromEntries(Object.entries(base).map(([key, hex]) => [key, set.hue === null ? hex : turn(hex, set.hue, /^(brand|face)/.test(key) ? set.deepen : 0)])),
      ...Object.fromEntries(chart.map((hex, i) => [`s${i + 1}`, hex])),
    });
    sets[name] = { light: make(LIGHT, set.light), dark: make(DARK, set.dark) };
  }
  return sets;
}

function css(sets) {
  const block = (selector, scheme, vars) => `${selector} {\n  color-scheme: ${scheme};\n${Object.entries(vars).map(([k, v]) => `  --${k}: ${v};`).join("\n")}\n}`;
  const out = ["/* Made by scripts/colours.js. Change that file, not this one. */"];
  for (const [name, { light, dark }] of Object.entries(sets)) {
    const own = `[data-accent="${name}"]`;
    out.push(block(name === "rose" ? `:root, ${own}` : own, "light", light));
    out.push(block(`${name === "rose" ? ':root[data-theme="dark"], ' : ""}${own}[data-theme="dark"]`, "dark", dark));
  }
  out.push(Object.entries(sets).map(([name, { light }]) => `[data-hue="${name}"] { --hue: ${light.s1}; }`).join("\n"));
  return out.join("\n") + "\n";
}

if (require.main === module) {
  const sets = build();
  fs.writeFileSync(path.join(__dirname, "..", "colours.css"), css(sets));
  for (const [name, { light, dark }] of Object.entries(sets))
    for (const [mode, vars] of [["light", light], ["dark", { ...light, ...dark }]]) {
      const [worst] = TEXT.map(([a, b]) => ({ pair: `${a} on ${b}`, ratio: contrast(vars[a], vars[b]) })).sort((a, b) => a.ratio - b.ratio);
      console.log(`${name} ${mode}: lowest text contrast ${worst.ratio.toFixed(2)} (${worst.pair})`);
    }
}
module.exports = { build, css, contrast, TEXT };
