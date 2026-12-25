// Draws the five source diagrams. They are our own art, with layouts that general knowledge can't predict.
import { writeFileSync } from "node:fs";
import sharp from "sharp";

const doc = (b: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="850" viewBox="0 0 1200 850" font-family="DejaVu Sans, Arial, sans-serif" font-size="24"><defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z"/></marker></defs><rect width="1200" height="850" fill="#fffdf7"/>${b}</svg>`;
const t = (x: number, y: number, s: string, o = "") => `<text x="${x}" y="${y}" text-anchor="middle" ${o}>${s}</text>`;
const lead = (x1: number, y1: number, x2: number, y2: number) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#555" stroke-width="2"/>`;
const chl = (x: number, y: number) => `<ellipse cx="${x}" cy="${y}" rx="58" ry="32" fill="#5fae4b" stroke="#2f6b22" stroke-width="4"/><path d="M${x - 35} ${y}h70M${x - 25} ${y - 12}h50M${x - 25} ${y + 12}h50" stroke="#2f6b22" stroke-width="4"/>`;

// Deliberately unusual: a wide vacuole low on the left, nucleus low on the right, two nucleoli, four chloroplasts.
const cell = doc(`${t(600, 50, "A plant cell", 'font-size="34"')}
<rect x="250" y="120" width="700" height="600" rx="40" fill="#cfe8b5" stroke="#4c7a2c" stroke-width="16"/>
<rect x="274" y="144" width="652" height="552" rx="30" fill="#eef7dc" stroke="#8aa65b" stroke-width="4"/>
<ellipse cx="470" cy="540" rx="165" ry="105" fill="#bfe0f2" stroke="#4b8fb5" stroke-width="5"/>
<circle cx="785" cy="430" r="95" fill="#d9b3dd" stroke="#7a3f86" stroke-width="5"/><circle cx="745" cy="410" r="24" fill="#7a3f86"/><circle cx="815" cy="465" r="24" fill="#7a3f86"/>
${chl(360, 210)}${chl(530, 210)}${chl(700, 210)}${chl(785, 620)}
${lead(470, 540, 190, 540)}${t(115, 548, "vacuole")}${lead(870, 400, 1010, 380)}${t(1090, 388, "nucleus")}${lead(815, 465, 1010, 500)}${t(1095, 508, "nucleolus")}${lead(310, 210, 190, 210)}${t(105, 218, "chloroplast")}${lead(945, 660, 1010, 660)}${t(1090, 668, "cell wall")}`);

const bulb = (x: number, y: number, n: string) => `<circle cx="${x}" cy="${y}" r="38" fill="#fff3b0" stroke="#000" stroke-width="5"/><path d="M${x - 27} ${y - 27}L${x + 27} ${y + 27}M${x + 27} ${y - 27}L${x - 27} ${y + 27}" stroke="#000" stroke-width="5"/>${t(x, y - 54, n)}`;
const circuit = doc(`${t(600, 50, "Circuit with two branches", 'font-size="34"')}
<g fill="none" stroke="#000" stroke-width="5"><path d="M200 380V180H1000V720H200V430M200 450H1000"/><path d="M150 380h100M170 430h60" stroke-width="8"/></g>
${bulb(450, 180, "lamp P")}${bulb(750, 180, "lamp Q")}${bulb(700, 450, "lamp R")}
<rect x="380" y="430" width="110" height="40" fill="#fffdf7"/><circle cx="385" cy="450" r="8"/><circle cx="485" cy="450" r="8"/><path d="M385 450L475 395" stroke="#000" stroke-width="6"/>${t(430, 510, "switch S (open)")}
<rect x="540" y="700" width="120" height="40" fill="#fff" stroke="#000" stroke-width="5"/>${t(600, 780, "resistor")}${t(90, 412, "battery")}`);

const bars = [["Jan", 40], ["Feb", 75], ["Mar", 55], ["Apr", 20], ["May", 90], ["Jun", 65]] as const;
const chart = doc(`${t(600, 50, "Rainfall at Station K (mm)", 'font-size="34"')}
${[0, 20, 40, 60, 80, 100].map((v) => `<path d="M180 ${740 - v * 6}H1080" stroke="#bbb" stroke-width="2"/>${t(140, 748 - v * 6, String(v))}`).join("")}
${bars.map(([m, v], i) => `<rect x="${220 + i * 145}" y="${740 - v * 6}" width="90" height="${v * 6}" fill="#4a86c5" stroke="#1f4c7a" stroke-width="4"/>${t(265 + i * 145, 780, m)}`).join("")}
<path d="M180 130V740H1080" fill="none" stroke="#000" stroke-width="5"/>`);

const node: Record<string, [number, number]> = { algae: [250, 720], reeds: [850, 720], snail: [250, 480], beetle: [600, 480], duck: [950, 420], fish: [420, 260], heron: [780, 170] };
const arrow = (a: string, b: string) => { const [x1, y1] = node[a], [x2, y2] = node[b], L = Math.hypot(x2 - x1, y2 - y1), u = (x2 - x1) / L, v = (y2 - y1) / L; const r = Math.min(85 / Math.abs(u || 1e-9), 42 / Math.abs(v || 1e-9)); return `<line x1="${x1 + u * r}" y1="${y1 + v * r}" x2="${x2 - u * r}" y2="${y2 - v * r}" stroke="#000" stroke-width="5" marker-end="url(#a)"/>`; };
const web = doc(`${t(600, 50, "Pond food web (arrow points to the eater)", 'font-size="34"')}
${[["algae", "snail"], ["algae", "beetle"], ["reeds", "beetle"], ["reeds", "duck"], ["snail", "fish"], ["beetle", "fish"], ["fish", "heron"], ["duck", "heron"]].map(([a, b]) => arrow(a, b)).join("")}
${Object.entries(node).map(([n, [x, y]]) => `<rect x="${x - 75}" y="${y - 32}" width="150" height="64" rx="14" fill="#e3f0ea" stroke="#2f6f5b" stroke-width="4"/>${t(x, y + 9, n)}`).join("")}`);

const map = doc(`${t(600, 45, "Tarin Island (north is up)", 'font-size="34"')}
<rect x="40" y="70" width="1120" height="750" fill="#cfe6f3"/>
<path d="M230 330C260 160 480 120 660 140C860 150 1030 230 1040 420C1050 600 900 740 690 730C560 725 520 640 400 660C250 670 200 500 230 330Z" fill="#f0e6c2" stroke="#8a7a45" stroke-width="6"/>
<path d="M800 330C700 370 690 440 580 450C480 460 420 520 330 645" fill="none" stroke="#2c7fb8" stroke-width="10"/>
<g fill="#a5815a" stroke="#5c4327" stroke-width="4"><path d="M760 330L820 210L880 330Z"/><path d="M840 340L895 235L950 340Z"/></g>${t(860, 375, "mountains")}
<ellipse cx="420" cy="290" rx="90" ry="48" fill="#8cc4e6" stroke="#2c7fb8" stroke-width="5"/>${t(420, 298, "lake")}
<path d="M290 520L860 600" stroke="#c0392b" stroke-width="7" stroke-dasharray="20 12"/><circle cx="290" cy="520" r="15"/><circle cx="860" cy="600" r="15"/>${t(290, 490, "Arda")}${t(860, 645, "Belu")}${t(620, 425, "river")}${t(660, 610, "road")}`);

for (const [n, s] of Object.entries({ cell, circuit, chart, web, map })) {
  writeFileSync(new URL(`./diagrams/${n}.svg`, import.meta.url), s);
  await sharp(Buffer.from(s)).png().toFile(new URL(`./diagrams/${n}.png`, import.meta.url).pathname.replaceAll("%20", " "));
}
