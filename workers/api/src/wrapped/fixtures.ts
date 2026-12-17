import { assembleDeck } from "./pipeline.js";
import type { PunObject, WrappedDeck, WrappedInput } from "./types.js";

export const DEMO_WRAPPED_INPUT: WrappedInput = {
  meta: {
    chatTitle: "Product Builders",
    dateRange: "Oct–Dec 2026",
    windowNote: "8 weeks of chat",
    chilli: 2,
    roomContext: "Professional community of ~700 builders, playful banter, dry humour",
    titlePun: {
      text: "Eight weeks of constructive chaos — and not a single roadmap survived.",
      meanings: ["Helpful / productive discussion", "Literally constructing and building products"],
      why: "Pairs 'constructive' building with the lively chaos of a product community.",
      hinge: "constructive",
    },
  },
  stats: {
    totalMessages: 4218,
    memberCount: 684,
    busiestDay: "Fri 13 Nov",
    topTalkers: [
      { name: "Sam", count: 394 },
      { name: "Alex", count: 281 },
      { name: "Priya", count: 219 },
      { name: "Marcus", count: 176 },
      { name: "Hannah", count: 142 },
    ],
    hourlyCounts: [
      12, 4, 2, 1, 0, 3, 18, 95, 240, 310, 290, 260, 230, 215, 245, 280, 305, 270, 210, 195, 225,
      260, 185, 72,
    ],
    topEmoji: [
      { emoji: "🔥", count: 91 },
      { emoji: "😂", count: 78 },
      { emoji: "🙌", count: 64 },
    ],
  },
  stories: [
    {
      id: "demo-big-picture",
      beat: "big_picture",
      signal: "volume_overview",
      headlineStat: "4,218 messages in 8 weeks",
      story:
        "Nearly 700 builders packed eight weeks with teardown threads, demo links, and suspiciously strong opinions about onboarding flows.",
      people: [
        { name: "Sam", archetype: "The Instigator" },
        { name: "Priya", archetype: "The Strategist" },
      ],
      quotes: ["Ship the ugly v1 before lunch, polish it after someone complains."],
      pun: {
        text: "So many prototypes shipped, the chat practically needed a harbour master.",
        meanings: ["Shipping software releases", "Boats sailing out of a harbour"],
        why: "Turns tech 'shipping' into literal maritime traffic control.",
        hinge: "shipped",
      },
      skipPun: false,
      emoji: "🚢",
      mood: "playful",
    },
    {
      id: "demo-microsoft-outage",
      beat: "moments",
      signal: "spike",
      headlineStat: "Fri 13 Nov — busiest day",
      story:
        "Microsoft went down across Europe on Friday the 13th and half the group suddenly discovered the outdoors.",
      people: [{ name: "Sam", archetype: "The Instigator" }],
      quotes: ["Anyone else actually looking out a window today?"],
      pun: {
        text: "When Microsoft crashed, everyone finally opened a real Window.",
        meanings: ["Microsoft Windows operating system", "An actual glass window to the outside"],
        why: "Contrasts the Microsoft Windows outage with people literally looking outside.",
        hinge: "Window",
      },
      skipPun: false,
      emoji: "🪟",
      mood: "electric",
    },
    {
      id: "demo-morning-habit",
      beat: "people",
      signal: "recurring_ritual",
      headlineStat: "37 consecutive weekdays",
      story:
        "Every single weekday before 8:30am, Alex opened the room with an increasingly elongated 'MOOOOOOOORNING' that set the caffeine baseline for the rest of Europe.",
      people: [{ name: "Alex", archetype: "The Alarm Clock" }],
      quotes: ["MOOOOOOOORNING builders — what are we breaking today?"],
      pun: {
        text: "That greeting had so many O's it practically came with its own dawn chorus.",
        meanings: ["The stretched letter O in MOOOOOOOORNING", "A circle of sunrise / morning routine"],
        why: "Turns the stretched-out O's into a daily sunrise ritual.",
        hinge: "dawn",
      },
      skipPun: false,
      emoji: "☀️",
      mood: "warm",
    },
    {
      id: "demo-fireworks-distance",
      beat: "turn",
      signal: "warm_detour",
      headlineStat: "Bonfire Night — 14 replies in 3 minutes",
      story:
        "Halfway through a heated pricing debate, Hannah paused the whole thread to share her dad's strict 'stand well back' fireworks diagram — and everyone traded their favourite childhood Bonfire Night stories.",
      people: [{ name: "Hannah", archetype: "The Heart" }],
      quotes: ["Safe distance is at least two garden sheds and a thermos."],
      pun: {
        text: "We paused the pricing war and had a blast from a sensible safety perimeter.",
        meanings: ["Having a genuinely great time", "A literal firework blast"],
        why: "Hinges on 'blast' to tie the warm detour back to fireworks safety.",
        hinge: "blast",
      },
      skipPun: false,
      emoji: "🎆",
      mood: "festive",
    },
    {
      id: "demo-linkedin-ban",
      beat: "look_ahead",
      signal: "unhappened_plan",
      headlineStat: "4 votes, 0 actual deletions",
      story:
        "The group solemnly agreed on a collective 30-day LinkedIn ban to reclaim focus — and then three people posted 'thrilled to announce' threads before Tuesday.",
      people: [{ name: "Marcus", archetype: "The Optimist" }],
      quotes: ["Starting Monday we are OFF LinkedIn. Right after I post this carousel."],
      pun: {
        text: "We tried to quit LinkedIn, but we stayed professionally attached.",
        meanings: ["Connected / linked on LinkedIn", "Unable to let go of the habit"],
        why: "Plays on 'attached' and 'LinkedIn' for a resolution nobody kept.",
        hinge: "attached",
      },
      skipPun: false,
      emoji: "🔗",
      mood: "cosmic",
    },
  ],
  toasts: {
    individual: [
      {
        name: "John",
        archetype: "The Lurker",
        toast: "John, your one post was the best of the year. Give us two in 2027.",
      },
      {
        name: "Sam",
        archetype: "The Instigator",
        toast: "Sam, thank you for starting every debate that kept Friday afternoons alive.",
      },
      {
        name: "Alex",
        archetype: "The Alarm Clock",
        toast: "Alex, may your 2027 mornings stay loud and your coffee stay hot.",
      },
      {
        name: "Priya",
        archetype: "The Strategist",
        toast: "Priya, the only person who turns a 60-message spiral into three bullet points.",
      },
      {
        name: "Hannah",
        archetype: "The Heart",
        toast: "Hannah, thanks for reminding builders to step back and enjoy the sparks.",
      },
    ],
    group: "Signal over noise — and the LinkedIn ban actually happens in 2027.",
  },
  verse: {
    title: "Eight Weeks in the Chat",
    stanzas: [
      {
        lines: [
          "On Friday the thirteenth when Microsoft fell,",
          "With **Windows** shut tight, we broke out of our shell.",
        ],
      },
      {
        lines: [
          "Through **MOOOOOOOORNING** alarms and a **harbour** of ships,",
          "We stood at safe **blast** range with hot coffee sips.",
        ],
      },
      {
        lines: [
          "We swore off the feed, yet stayed **linked** to the end —",
          "Here's to shipping in twenty-seven, my friend.",
        ],
      },
    ],
  },
};

export function buildDemoDeck(
  createdAt: string = "2026-12-17T12:00:00.000Z",
): WrappedDeck {
  const storyPuns = new Map<number, PunObject | null>();
  DEMO_WRAPPED_INPUT.stories.forEach((story, index) => {
    storyPuns.set(index, story.pun ?? null);
  });

  return assembleDeck({
    id: "demo",
    createdAt,
    input: DEMO_WRAPPED_INPUT,
    titlePun: DEMO_WRAPPED_INPUT.meta.titlePun ?? null,
    storyPuns,
  });
}
