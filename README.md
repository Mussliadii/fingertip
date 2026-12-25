# Fingertip

**Turn a textbook diagram into a raised sheet that a blind student can read by touch.**

Upload a photo of a diagram. Fingertip redraws it with raised lines, textures and braille codes, checks the layout, and lets the teacher fix it before printing on swell paper or a 3D printer.

**Try it: https://fingertip-green.vercel.app** (no account needed)

Built for SLAY HACKS 2026.

## What it does

1. **Draws.** An AI model picks what the diagram teaches, drops decoration, and returns shapes in millimetres on an A4 sheet. It lists what it left out.
2. **Checks.** Plain code tests spacing, size, margins, braille and the key. It uses the 3 mm (1/8 in) clearance that [BANA's guidelines](https://brailleauthority.org/tg/web-manual/tgmanual.html) give around labels and point symbols. The other limits are our own.
3. **Explores.** An AI "touch reader" that never sees the sheet names spots to touch, gets a blurred 14 mm circle for each, and writes notes on what felt confusing.
4. **Straightens.** For diagrams of linked parts, *Straighten paths* lays the sheet out again so paths run level or upright. This is our own search, not AI (see below).
5. **Hands over to the teacher.** Drag parts, change textures and labels, undo. *Feel it* mode hides the sheet except for one fingertip.
6. **Prints.** A PDF with the sheet, key and a spoken-style guide for the student's hand, or an STL in two halves that fit a 220 mm printer bed.

Five saved examples need no AI and no key. Editing, checking, *Feel it* and downloads all run in the browser.

## What we tested, and what failed

We wanted to claim that the touch reader catches wrong sheets. We broke sheets on purpose, with a fixed seed choosing the faults, and set the bar in advance: at least 7 of 10 caught, at most 1 false alarm in 5 correct sheets.

| Check | Faulty sheets caught | False alarms |
|---|---:|---:|
| Touch reader, 9 questions per sheet | 3 of 7 | 0 of 5 |
| Touch reader, only questions it could not guess | 1 of 7 | 0 of 5 |
| Layout rules | 1 of 7 | 0 of 5 |

**It failed.** Three more faulty sheets were not run because we hit our token limit; even three catches would have left it at 6 of 10. In three of the four misses the reader's notes did mention something odd, such as "Two labels seem swapped", but its multiple-choice answers hid it. That is why the app shows notes and never a pass mark. We saw this after the fact, so it is an idea to test, not a result.

An earlier round asked whether redrawing after a touch test improves understanding. It showed nothing: on the one diagram we ran, the reader scored 6 of 6 even without touching the sheet.

The experiment used Claude Opus 5.6. Live uploads use Gemini, which we have not measured. Raw outcomes: [`eval/results-faults.json`](eval/results-faults.json).

## How it fits together

```mermaid
flowchart LR
  P[Photo of a diagram] --> D["Drawing AI<br/>(Gemini)"]
  D --> S["Sheet as data<br/>shapes and labels in mm, checked by zod"]
  S --> C["Layout rules<br/>(plain code)"]
  S --> X["Straighten paths<br/>(plain code)"] --> S
  S --> R[One renderer]
  R --> F["14 mm fingertip patches"] --> T["Touch reader AI<br/>never sees the sheet"] --> N[Notes for the teacher]
  C --> H{Teacher decides}
  N --> H
  H -->|edits| S
  R --> O["PDF, STL, raised preview, Feel it"]
```

Everything reads the same sheet data, so the picture on screen, the print, the 3D file and what the AI "feels" can't drift apart.

## Straighten paths

A teacher told us slanted lines are hard to follow by touch. Asking the AI for straight lines helps but isn't reliable, so [`src/core/straighten.ts`](src/core/straighten.ts) does it in code:

1. **Read the sheet as a graph.** Which part links to which, from the drawn lines alone. Maps, charts, circuits and drawings of real things are refused, because position carries meaning there.
2. **Search.** Simulated annealing places the parts on a 5 by 4 grid. It pays for crossings and bends, and lightly for moving something above what it used to be below. The seed is fixed, so the same sheet always gives the same answer.
3. **Draw and distrust.** The new sheet is read back into a graph. If any link changed, if it breaks more layout rules, or if it isn't better, the old sheet stays.

On 300 random diagrams of 4 to 10 parts (`node eval/straighten.ts`, no AI):

| | Before | After |
|---|---:|---:|
| Slanted paths | 1,620 | 0 |
| Crossings | 547 | 0 |
| Right-angle bends | 0 | 85 |

That is for the 274 diagrams it could improve. The other 26 were left unchanged. All 26 have a part with more than four links, and here each side of a part carries one path, so four is the limit. No link changed and no layout rule was broken in the 274. The median time was about 0.15 s on a laptop. These are made-up diagrams, and straighter on paper is not proof of easier by touch.

## What a teacher changed

A teacher of blind students in Indonesia opened the app, looked at the food web and plant cell on screen, and answered our questions in writing. They called it "very useful", and said two things would trip students up: slanted connecting lines, because students learn to follow level and upright paths, and labels that are not always in the same place.

The same evening we:

- laid the food web out again, so all 8 arrows are straight, none cross, and every label sits above its box (`eval/revise-web.ts`);
- added both rules to the drawing instructions for uploads. In two tries after the change, the same food web picture came back with 8 arrows and none slanted. A water cycle still had one slanted arrow.

We have not shown that the new layout reads better. On the new food web the AI touch reader (Gemini) found the boxes and arrows but felt only inside the boxes, missed the labels above them, and answered 1 of 8 questions. A student can be told where labels are; whether that is enough needs testing with students. The experiment above used the old food web.

## Limits

- **No blind person has tested these sheets yet.** One teacher has reviewed two of them on screen. Testing with students is the most important next step.
- No sheet has been printed on swell paper or a 3D printer yet.
- The fingertip model has one still finger and no pressure or movement. It assumes a fluent braille reader.
- Labels are uncontracted braille, letters a to z and digits only.
- The AI can misread a diagram. The teacher must compare the sheet with the source.
- Uploaded photos go to Google Gemini. On its free tier Google may use them to improve its products, so leave out names and faces.

## How AI is used

| Job | Model |
|---|---|
| Drawing the five saved examples, and their touch notes | Claude Opus 5.6. The food web was laid out again with Claude Code, and its notes come from `gemini-helium` |
| Drawing a sheet from an uploaded photo | Gemini (`gemini-3.6-flash`, then three others if it is busy or out of quota) |
| Live touch reader | Gemini, same order |
| Writing the code | Claude Code, directed by the author |

Layout rules, braille, the hand guide, PDF and STL are ordinary code.

## Run it

Needs Node 24.

```bash
npm install
npm run dev            # http://localhost:5173
```

For uploads, put `GEMINI_API_KEY=...` in `.env.local`. For production: `npm run build && npm run preview` (uses `PORT`). It also deploys to Vercel as is; set `GEMINI_API_KEY` in the project settings.

```bash
npm test
npm run typecheck
node eval/straighten.ts   # the 300-diagram check, about a minute
```

`src/core` holds the engine, `src/web` the interface, `server` the upload API and `eval` the experiment.
