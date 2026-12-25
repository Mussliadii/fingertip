import { guide, keyOf } from "../core/guide.ts";
import { SHEET, type TactileSpec } from "../core/spec.ts";
import { toStl } from "../core/stl.ts";
import { halfMask, paint } from "./raster.ts";

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "sheet";
function save(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

export async function savePdf(spec: TactileSpec) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  doc.addImage((await paint(spec, 300 / 25.4)).toDataURL("image/png"), "PNG", 0, 0, SHEET.w, SHEET.h, undefined, "FAST");
  doc.addPage("a4", "portrait");
  let y = 22;
  const line = (text: string, size = 11, bold = false, gap = 2) => {
    doc.setFontSize(size).setFont("helvetica", bold ? "bold" : "normal");
    for (const l of doc.splitTextToSize(text, 170) as string[]) {
      if (y > 280) { doc.addPage("a4", "portrait"); y = 22; }
      doc.text(l, 20, y);
      y += size * 0.45;
    }
    y += gap;
  };
  line(`${spec.title}: teacher's page`, 18, true, 5);
  line("Print page 1 at 100% size on swell paper, then pass it through the heater. Without a heater, print on card and trace the lines with thread or raised glue. Check the sheet yourself, and with a braille reader if you can, before a student uses it.", 11, false, 5);
  line("Key", 14, true);
  for (const [c, m] of keyOf(spec)) line(`${c}   ${m}`, 11, false, 1);
  y += 4;
  line("Guiding the student's hand", 14, true);
  guide(spec).forEach((s, i) => line(`${i + 1}. ${s.text}`, 11, false, 1.5));
  if (spec.omitted.length) {
    y += 4;
    line("Left out or changed", 14, true);
    for (const o of spec.omitted) line(`- ${o}`, 11, false, 1.5);
  }
  save(doc.output("blob"), `${slug(spec.title)}.pdf`);
}

export async function saveStl(spec: TactileSpec) {
  for (const half of [0, 1] as const) {
    save(new Blob([toStl(await halfMask(spec, half))], { type: "model/stl" }), `${slug(spec.title)}-${half ? "right" : "left"}.stl`);
    await new Promise((r) => setTimeout(r, 400));
  }
}
