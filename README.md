<div align="center">

# Fingertip

**Turn a textbook diagram into a raised sheet that a blind student can read by touch.**

[![Tests](https://github.com/Mussliadii/fingertip/actions/workflows/test.yml/badge.svg)](https://github.com/Mussliadii/fingertip/actions/workflows/test.yml)
[![Live demo](https://img.shields.io/badge/live%20demo-open-ffc61a?labelColor=14161c)](https://fingertip-green.vercel.app)
![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-14161c?logo=react)
![Node 24](https://img.shields.io/badge/Node-24-417e38?logo=nodedotjs&logoColor=white)

[**Live demo**](https://fingertip-green.vercel.app) · [**Video**](https://www.youtube.com/watch?v=yHHN503CqeY) · [**Devpost**](https://devpost.com/software/1610486) · [**Run it**](#run-it)

Built for SLAY HACKS 2026

</div>

![The Fingertip app showing a pond food web as a raised sheet, with straight arrows and braille labels, beside the source diagram](docs/app.png)

Upload a photo of a diagram. Fingertip redraws it with raised lines, textures and braille codes, checks the layout, and lets the teacher fix it before printing. Five saved examples open at once, with no account and no AI key.

**Try it in 20 seconds:** open *Food web*, press *Try it on our first version*, then *Straighten paths*.

## Contents

- [The problem](#the-problem)
- [Features](#features)
- [How it works](#how-it-works)
- [Straighten paths](#straighten-paths)
- [What we tested, and what failed](#what-we-tested-and-what-failed)
- [What a teacher changed](#what-a-teacher-changed)
- [Limits](#limits)
- [Run it](#run-it)
- [Project structure](#project-structure)

## The problem

A screen reader can read a caption aloud, but it can't let a student follow an arrow from algae to snail to fish. A raised sheet can. Making one is more than tracing the picture. This fishbone diagram shows the causes we designed around:

![Fishbone diagram of why a textbook diagram is hard to read by touch. The causes are grouped under source picture, layout, teacher's time, AI, material and evidence](docs/fishbone.svg)

| Cause | What Fingertip does | Status |
|---|---|---|
| **Source picture** | AI keeps what the diagram teaches, drops decoration, and lists what it left out. Names become braille codes with a key | Works; the teacher must compare it with the source |
| **Layout** | Plain code checks spacing, size and labels. *Straighten paths* removes slanted and crossing links | Works for diagrams of linked parts |
| **Teacher's time** | Drafts the sheet, key and hand guide. *Feel it* shows one fingertip at a time | Works; time saved not measured |
| **AI** | Shows the AI reader's notes, never a pass mark | Our test of it as a judge [failed](#what-we-tested-and-what-failed) |
| **Material** | PDF for swell paper or tracing with thread or glue. STL in two halves for a 220 mm printer bed | Files work; we have not printed them |
| **Evidence** | One teacher's written review, acted on the same evening | No controlled test with students yet |

## Features

| Step | What it does |
|---|---|
| **Draw** | An AI model picks what the diagram teaches and returns shapes in millimetres on an A4 sheet |
| **Check** | Spacing, size, margins, braille and key. Uses the 3 mm (1/8 in) clearance that [BANA's guidelines](https://brailleauthority.org/tg/web-manual/tgmanual.html) give around labels and point symbols; the other limits are our own |
| **Straighten** | Lays linked diagrams out again so paths run level or upright. Our own search, no AI |
| **Explore** | An AI "touch reader" that never sees the sheet picks spots, gets a blurred 14 mm circle for each, and notes what felt confusing |
| **Edit** | Drag parts, change textures and labels, undo |
| **Feel it** | Hides the sheet except for one fingertip, and reads braille labels aloud |
| **Print** | PDF with the sheet, key and a guide for the student's hand, or STL for a 3D printer |

| The touch reader's path | Raised preview |
|---|---|
| ![Yellow circles on the sheet show each spot the AI touched](docs/touch-reader.jpg) | ![A shaded preview of a circuit diagram as raised lines on paper](docs/raised.jpg) |

## How it works

```mermaid
flowchart LR
  P[Photo of a diagram] --> D["Drawing AI<br/>(Gemini)"]
  D --> S["Sheet as data<br/>shapes and labels in mm, validated by zod"]
  S --> C["Layout rules<br/>(plain code)"]
  S --> X["Straighten paths<br/>(plain code)"] --> S
  S --> R[One renderer]
  R --> F["14 mm fingertip patches"] --> T["Touch reader AI<br/>never sees the sheet"] --> N[Notes for the teacher]
  C --> H{Teacher decides}
  N --> H
  H -->|edits| S
  R --> O["PDF, STL, raised preview, Feel it"]
```

Every part reads the same sheet data, so the picture on screen, the print, the 3D file and what the AI "feels" can't drift apart.

| Job | Done by |
|---|---|
| Drawing an uploaded photo | Gemini: `gemini-3.6-flash`, then three others if it is busy or out of quota |
| Live touch reader | Gemini, same order |
| Drawing the saved examples and their touch notes | Claude Opus 5.6. The food web was laid out again with Claude Code, and its notes come from `gemini-helium` |
| Layout rules, *Straighten paths*, braille, hand guide, PDF, STL | Ordinary code: the same input gives the same answer |
| Writing the code | Claude Code, directed by the author |

## Straighten paths

A teacher told us slanted lines are hard to follow by touch. Asking the AI for straight lines helps but isn't reliable, so [`src/core/straighten.ts`](src/core/straighten.ts) does it in code:

1. **Read the sheet as a graph.** Which part links to which, from the drawn lines alone. Maps, charts, circuits and drawings of real things are refused, because position carries meaning there.
2. **Search.** Simulated annealing places the parts on a 5 by 4 grid. Crossings and bends cost the most; moving something above what it used to be below costs a little. The seed is fixed, so the same sheet always gives the same answer.
3. **Draw, then distrust.** The new sheet is read back into a graph. If any link changed, if it breaks more layout rules, or if it isn't better, the old sheet stays.

On 300 random diagrams of 4 to 10 parts, it improved 274:

| In those 274 | Before | After |
|---|---:|---:|
| Slanted paths | 1,620 | 0 |
| Crossings | 547 | 0 |
| Right-angle bends | 0 | 85 |
| Links changed | | 0 |
| Layout rules broken | | 0 |

The other 26 were left unchanged. Each has a part with more than four links, and here each side of a part carries one path. The median time was about 0.15 s on a laptop. These are made-up diagrams, and straighter is not proof of easier by touch.

Reproduce it with `node eval/straighten.ts` (no AI, about a minute). Results: [`eval/results-straighten.json`](eval/results-straighten.json).

## What we tested, and what failed

We wanted to claim that the touch reader catches wrong sheets. We broke sheets on purpose, with a fixed seed choosing the faults, and set the bar in advance: at least 7 of 10 caught, at most 1 false alarm in 5 correct sheets.

| Check | Faulty sheets caught | False alarms |
|---|---:|---:|
| Touch reader, 9 questions per sheet | 3 of 7 | 0 of 5 |
| Touch reader, only questions it could not guess | 1 of 7 | 0 of 5 |
| Layout rules | 1 of 7 | 0 of 5 |

> **It failed, so Fingertip never says a sheet is correct.** It shows the reader's notes, and the teacher decides.

<details>
<summary>Details of the experiment</summary>

- Three more faulty sheets were not run because we hit our token limit. Even three catches would have left it at 6 of 10.
- In three of the four misses the reader's notes did mention something odd, such as "Two labels seem swapped", but its multiple-choice answers hid it. That is why the app shows notes. We saw this after the fact, so it is an idea to test, not a result.
- An earlier round asked whether redrawing after a touch test improves understanding. It showed nothing: on the one diagram we ran, the reader scored 6 of 6 even without touching the sheet.
- The experiment used Claude Opus 5.6 and the old food web. Live uploads use Gemini, which we have not measured.
- Raw outcomes: [`eval/results-faults.json`](eval/results-faults.json).

</details>

## What a teacher changed

A teacher of blind students in Indonesia opened the app, looked at the food web and plant cell on screen, and answered our questions in writing. They called it "very useful", and named two things that would trip students up: slanted connecting lines, and labels that are not always in the same place.

![Before: a food web with seven slanted arrows. After: eight straight arrows, with every label above its box](docs/before-after.png)

The same evening we laid the food web out again, added both rules to the drawing instructions for uploads, and built *Straighten paths*. In two tries after the new instructions, the same food web picture came back with 8 arrows and none slanted. A water cycle still had one.

We have not shown that the new layout reads better. On the new food web the AI touch reader (Gemini) found the boxes and arrows but felt only inside the boxes, missed the labels above them, and answered 1 of 8 questions. A student can be told where labels are; whether that is enough needs testing with students.

## Limits

- **We have no confirmed test with blind readers yet.** One teacher has reviewed two sheets on screen. Testing with students is the most important next step.
- We have not printed a sheet on swell paper or a 3D printer yet.
- The AI can misread a diagram. The teacher must compare the sheet with the source.
- The fingertip model has one still finger and no pressure or movement. It assumes a fluent braille reader.
- Labels are uncontracted braille, letters a to z and digits only.
- Uploaded photos go to Google Gemini. On its free tier Google may use them to improve its products, so leave out names and faces.

## Run it

Needs Node 24.

```bash
git clone https://github.com/Mussliadii/fingertip.git
cd fingertip
npm install
npm run dev            # http://localhost:5173
```

The examples, editing, *Straighten paths*, *Feel it* and downloads need no key. For uploads, put `GEMINI_API_KEY=...` in `.env.local`.

| Command | What it does |
|---|---|
| `npm test` | Runs the 21 tests |
| `npm run typecheck` | Checks types |
| `npm run build && npm run preview` | Builds and serves the production version (uses `PORT`) |
| `node eval/straighten.ts` | Runs the 300-diagram check |

It also deploys to Vercel as is; set `GEMINI_API_KEY` in the project settings.

## Project structure

```text
src/core/    the engine: sheet format, rules, straightening, braille, touch, PDF guide, STL
src/web/     the interface (React)
server/      the upload and touch-reader API
api/         Vercel entry points
eval/        the experiments and their raw results
test/        automated tests, run on every push
docs/        pictures used here
```
