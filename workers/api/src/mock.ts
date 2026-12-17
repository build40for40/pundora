import type { PunRequest, PunResponse } from "./types.js";

/**
 * The mock engine: canned puns in the real response shape, so the local rig
 * works with no model key. It is chosen with `ENGINE=mock` in `.dev.vars`
 * and is never on in production.
 */
const CANNED: PunResponse[] = [
  {
    pun: "Nobody wants to take out the rubbish, but someone has to refuse.",
    meanings: [
      "Rubbish: the bins everyone is avoiding",
      "Refuse: to say no, and also the word for bin waste",
    ],
    why: "'Refuse' is both the bin waste and the thing the flat does to the job.",
  },
  {
    pun: "The pub quiz team lost again, but they had a ball with the questions.",
    meanings: [
      "A ball: a great time",
      "A ball: the thing you kick or throw in a game",
    ],
    why: "'Ball' is a good time and a bit of sports kit.",
  },
  {
    pun: "Wait for the sourdough to rise, it has a lot of dough to prove.",
    meanings: ["Prove: dough rising", "Prove: show you are right"],
    why: "'Prove' is both baking and arguing.",
  },
];

export function mockPun(request: PunRequest): PunResponse {
  const index = (request.text.length + request.chilli) % CANNED.length;
  return CANNED[index]!;
}
