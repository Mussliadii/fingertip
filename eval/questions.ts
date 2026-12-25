import type { Question } from "../src/core/reader.ts";

// Hand-written from the source diagrams. The cell diagram and its questions were replaced after round 1, where
// the first version could be guessed 6 out of 6. The first option is correct; the runner shuffles them.
const q = (id: string, text: string, ...options: string[]): Question => ({ id, text, options, answer: 0 });

export const QUESTIONS: Record<string, { repair: Question[]; test: Question[] }> = {
  cell: {
    repair: [
      q("r1", "How many chloroplasts are drawn?", "4", "2", "3", "5"),
      q("r2", "Which part of the cell holds the nucleus?", "right half", "left half", "exactly in the centre", "along the top"),
      q("r3", "Is the vacuole wider or taller?", "wider than it is tall", "taller than it is wide", "perfectly round"),
    ],
    test: [
      q("t1", "Where is the vacuole?", "lower left", "upper left", "centre", "lower right"),
      q("t2", "How many chloroplasts are in the row along the top?", "3", "1", "2", "4"),
      q("t3", "What is directly below the nucleus, inside the cell?", "a chloroplast", "the vacuole", "nothing", "a second nucleus"),
      q("t4", "How many nucleoli are inside the nucleus?", "2", "1", "3", "0"),
      q("t5", "What is directly above the vacuole?", "chloroplasts", "the nucleus", "only blank space"),
      q("t6", "Which is nearer the top of the cell?", "the nucleus", "the vacuole", "they are level"),
    ],
  },
  circuit: {
    repair: [
      q("r1", "How many lamps are in the whole circuit?", "3", "2", "4", "1"),
      q("r2", "Which side of the circuit holds the battery?", "left", "right", "top", "bottom"),
      q("r3", "Which lamp is on the same wire as the switch?", "R", "P", "Q", "none"),
    ],
    test: [
      q("t1", "How many lamps are on the top wire?", "2", "0", "1", "3"),
      q("t2", "Is the switch open or closed?", "open", "closed"),
      q("t3", "What is on the bottom wire?", "a resistor", "a lamp", "the switch", "nothing"),
      q("t4", "Going from left to right along the middle wire, what comes first?", "the switch", "a lamp", "the resistor", "the battery"),
      q("t5", "Which lamp is nearest the top right corner?", "Q", "P", "R"),
      q("t6", "How many horizontal wires join the left side to the right side?", "3", "2", "4", "1"),
    ],
  },
  chart: {
    repair: [
      q("r1", "Which month had the most rain?", "May", "Feb", "Jun", "Mar"),
      q("r2", "How many months are shown?", "6", "5", "4", "7"),
      q("r3", "About how much rain fell in January?", "40 mm", "20 mm", "60 mm", "80 mm"),
    ],
    test: [
      q("t1", "Which month had the least rain?", "Apr", "Jan", "Mar", "Jun"),
      q("t2", "About how much rain fell in April?", "20 mm", "5 mm", "35 mm", "50 mm"),
      q("t3", "Which month had the second most rain?", "Feb", "Jun", "May", "Mar"),
      q("t4", "Was March wetter or drier than June?", "drier", "wetter", "the same"),
      q("t5", "How many months had more than 60 mm?", "3", "2", "4", "1"),
      q("t6", "About how much rain fell in May?", "90 mm", "70 mm", "100 mm", "80 mm"),
    ],
  },
  web: {
    repair: [
      q("r1", "What eats the snail?", "fish", "beetle", "duck", "heron"),
      q("r2", "How many living things are shown?", "7", "6", "5", "8"),
      q("r3", "Which living thing is nearest the top of the sheet?", "heron", "fish", "duck", "snail"),
    ],
    test: [
      q("t1", "What does the beetle eat?", "algae and reeds", "algae only", "reeds only", "algae and snail"),
      q("t2", "What eats the duck?", "heron", "fish", "nothing", "beetle"),
      q("t3", "How many arrows point to the fish?", "2", "1", "3", "0"),
      q("t4", "What does the duck eat?", "reeds only", "algae only", "reeds and algae", "beetle"),
      q("t5", "How many arrows leave the algae?", "2", "1", "3", "0"),
      q("t6", "How many arrows are there in total?", "8", "7", "9", "6"),
    ],
  },
  map: {
    repair: [
      q("r1", "In which part of the island are the mountains?", "north-east", "north-west", "south-east", "south-west"),
      q("r2", "How many towns are marked?", "2", "1", "3", "4"),
      q("r3", "Does the road cross the river?", "yes, once", "no", "yes, twice"),
    ],
    test: [
      q("t1", "In which part of the island is the lake?", "north-west", "north-east", "south-east", "centre"),
      q("t2", "On which coast does the river reach the sea?", "south-west", "north", "east", "south-east"),
      q("t3", "Which town is further east?", "Belu", "Arda", "they are level"),
      q("t4", "Does the river touch the lake?", "no", "yes, it starts there", "yes, it passes through"),
      q("t5", "Where does the river start?", "at the mountains", "at the lake", "at Arda", "at Belu"),
      q("t6", "Where along the road is the river crossing?", "nearer Arda", "nearer Belu", "exactly halfway", "there is no crossing"),
    ],
  },
};
