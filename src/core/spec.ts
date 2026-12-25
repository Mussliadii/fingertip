import { z } from "zod";

/** Every coordinate is in millimetres on an A4 landscape sheet, origin top-left. */
export const SHEET = { w: 297, h: 210, margin: 12 } as const;

const Point = z.object({ x: z.number(), y: z.number() });

export const Shape = z.object({
  id: z.string(),
  name: z.string().describe("What this part is, in plain words"),
  kind: z.enum(["ellipse", "polygon", "curve", "line"]).describe(
    "ellipse: points are [centre, corner of its bounding box]. polygon: closed, straight edges. curve: closed smooth outline. line: open path",
  ),
  points: z.array(Point),
  stroke: z.enum(["thin", "medium", "thick"]),
  dashed: z.boolean(),
  arrow: z.boolean().describe("Arrowhead at the last point; only for kind=line"),
  texture: z.enum(["none", "dots", "stripes", "solid"]).describe("Fill; only for closed shapes"),
});

export const Label = z.object({
  code: z.string().describe("1 to 3 lowercase letters or digits, embossed in braille"),
  x: z.number().describe("Left edge of the braille"),
  y: z.number().describe("Top edge of the braille"),
  meaning: z.string().describe("Key entry: the name only, never a position or a count"),
});

export const TactileSpec = z.object({
  title: z.string(),
  shapes: z.array(Shape),
  labels: z.array(Label),
  omitted: z.array(z.string()).describe("Details left out, for the teacher to review"),
});

export type Pt = z.infer<typeof Point>;
export type Shape = z.infer<typeof Shape>;
export type Label = z.infer<typeof Label>;
export type TactileSpec = z.infer<typeof TactileSpec>;

export const STROKE_MM = { thin: 0.8, medium: 1.4, thick: 2.2 } as const;
