import {
  CARD_MOODS,
  STORY_BEATS,
  type CardMood,
  type ChilliLevel,
  type EmojiStat,
  type IndividualToast,
  type PunObject,
  type StoryBeat,
  type StoryPerson,
  type TalkerStat,
  type VerseStanza,
  type WrappedInput,
  type WrappedMeta,
  type WrappedStats,
  type WrappedStoryInput,
  type WrappedToasts,
  type WrappedVerse,
} from "./types.js";

export interface ValidationError {
  path: string;
  message: string;
}

export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; errors: ValidationError[] };

const STORY_BEAT_SET = new Set<string>(STORY_BEATS);
const CARD_MOOD_SET = new Set<string>(CARD_MOODS);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function validateOptionalNonEmptyString(
  value: unknown,
  path: string,
  errors: ValidationError[],
): string | undefined {
  if (value === undefined) return undefined;
  if (!isNonEmptyString(value)) {
    errors.push({ path, message: "must be a non-empty string" });
    return undefined;
  }
  return value.trim();
}

function validatePunObject(
  value: unknown,
  path: string,
  errors: ValidationError[],
): PunObject | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (!isRecord(value)) {
    errors.push({ path, message: "must be an object or null" });
    return undefined;
  }

  let text = "";
  if (!isNonEmptyString(value.text)) {
    errors.push({ path: `${path}.text`, message: "must be a non-empty string" });
  } else {
    text = value.text.trim();
  }

  let meanings: [string, string] | undefined;
  if (value.meanings !== undefined) {
    if (
      !Array.isArray(value.meanings) ||
      value.meanings.length !== 2 ||
      !isNonEmptyString(value.meanings[0]) ||
      !isNonEmptyString(value.meanings[1])
    ) {
      errors.push({
        path: `${path}.meanings`,
        message: "must be a tuple of two non-empty strings",
      });
    } else {
      meanings = [value.meanings[0].trim(), value.meanings[1].trim()];
    }
  }

  const why = validateOptionalNonEmptyString(value.why, `${path}.why`, errors);
  const hinge = validateOptionalNonEmptyString(value.hinge, `${path}.hinge`, errors);

  const pun: PunObject = { text };
  if (meanings !== undefined) pun.meanings = meanings;
  if (why !== undefined) pun.why = why;
  if (hinge !== undefined) pun.hinge = hinge;
  return pun;
}

function validateMeta(raw: unknown, errors: ValidationError[]): WrappedMeta | undefined {
  if (!isRecord(raw)) {
    errors.push({ path: "meta", message: "must be an object" });
    return undefined;
  }

  let chatTitle = "";
  if (!isNonEmptyString(raw.chatTitle)) {
    errors.push({ path: "meta.chatTitle", message: "must be a non-empty string" });
  } else {
    chatTitle = raw.chatTitle.trim();
  }

  let dateRange = "";
  if (!isNonEmptyString(raw.dateRange)) {
    errors.push({ path: "meta.dateRange", message: "must be a non-empty string" });
  } else {
    dateRange = raw.dateRange.trim();
  }

  const windowNote = validateOptionalNonEmptyString(raw.windowNote, "meta.windowNote", errors);
  const roomContext = validateOptionalNonEmptyString(raw.roomContext, "meta.roomContext", errors);

  let chilli: ChilliLevel = 1;
  if (raw.chilli !== undefined) {
    if (
      typeof raw.chilli !== "number" ||
      !Number.isInteger(raw.chilli) ||
      raw.chilli < 0 ||
      raw.chilli > 3
    ) {
      errors.push({ path: "meta.chilli", message: "must be an integer between 0 and 3" });
    } else {
      chilli = raw.chilli as ChilliLevel;
    }
  }

  const titlePun = validatePunObject(raw.titlePun, "meta.titlePun", errors);

  const meta: WrappedMeta = {
    chatTitle,
    dateRange,
    chilli,
  };
  if (windowNote !== undefined) meta.windowNote = windowNote;
  if (roomContext !== undefined) meta.roomContext = roomContext;
  if (titlePun !== undefined) meta.titlePun = titlePun;

  return meta;
}

function validateStats(raw: unknown, errors: ValidationError[]): WrappedStats | undefined {
  if (raw === undefined) return undefined;
  if (!isRecord(raw)) {
    errors.push({ path: "stats", message: "must be an object" });
    return undefined;
  }

  const stats: WrappedStats = {};

  if (raw.totalMessages !== undefined) {
    if (!isNonNegativeInt(raw.totalMessages)) {
      errors.push({ path: "stats.totalMessages", message: "must be a non-negative integer" });
    } else {
      stats.totalMessages = raw.totalMessages;
    }
  }

  if (raw.memberCount !== undefined) {
    if (!isNonNegativeInt(raw.memberCount)) {
      errors.push({ path: "stats.memberCount", message: "must be a non-negative integer" });
    } else {
      stats.memberCount = raw.memberCount;
    }
  }

  const busiestDay = validateOptionalNonEmptyString(raw.busiestDay, "stats.busiestDay", errors);
  if (busiestDay !== undefined) stats.busiestDay = busiestDay;

  if (raw.topTalkers !== undefined) {
    if (!Array.isArray(raw.topTalkers)) {
      errors.push({ path: "stats.topTalkers", message: "must be an array" });
    } else if (raw.topTalkers.length > 8) {
      errors.push({ path: "stats.topTalkers", message: "must contain at most 8 entries" });
    } else {
      const talkers: TalkerStat[] = [];
      for (let i = 0; i < raw.topTalkers.length; i++) {
        const entry = raw.topTalkers[i];
        const entryPath = `stats.topTalkers[${i}]`;
        if (!isRecord(entry)) {
          errors.push({ path: entryPath, message: "must be an object" });
          continue;
        }
        if (!isNonEmptyString(entry.name)) {
          errors.push({ path: `${entryPath}.name`, message: "must be a non-empty string" });
        }
        if (!isNonNegativeInt(entry.count)) {
          errors.push({ path: `${entryPath}.count`, message: "must be a non-negative integer" });
        }
        if (isNonEmptyString(entry.name) && isNonNegativeInt(entry.count)) {
          talkers.push({ name: entry.name.trim(), count: entry.count });
        }
      }
      stats.topTalkers = talkers;
    }
  }

  if (raw.hourlyCounts !== undefined) {
    if (!Array.isArray(raw.hourlyCounts)) {
      errors.push({ path: "stats.hourlyCounts", message: "must be an array of 24 integers" });
    } else if (raw.hourlyCounts.length !== 24) {
      errors.push({ path: "stats.hourlyCounts", message: "must have length 24" });
    } else {
      const counts: number[] = [];
      for (let i = 0; i < raw.hourlyCounts.length; i++) {
        const count = raw.hourlyCounts[i];
        if (!isNonNegativeInt(count)) {
          errors.push({
            path: `stats.hourlyCounts[${i}]`,
            message: "must be a non-negative integer",
          });
        } else {
          counts.push(count);
        }
      }
      if (counts.length === 24) {
        stats.hourlyCounts = counts;
      }
    }
  }

  if (raw.topEmoji !== undefined) {
    if (!Array.isArray(raw.topEmoji)) {
      errors.push({ path: "stats.topEmoji", message: "must be an array" });
    } else if (raw.topEmoji.length > 3) {
      errors.push({ path: "stats.topEmoji", message: "must contain at most 3 entries" });
    } else {
      const emojis: EmojiStat[] = [];
      for (let i = 0; i < raw.topEmoji.length; i++) {
        const entry = raw.topEmoji[i];
        const entryPath = `stats.topEmoji[${i}]`;
        if (!isRecord(entry)) {
          errors.push({ path: entryPath, message: "must be an object" });
          continue;
        }
        if (!isNonEmptyString(entry.emoji)) {
          errors.push({ path: `${entryPath}.emoji`, message: "must be a non-empty string" });
        }
        if (!isNonNegativeInt(entry.count)) {
          errors.push({ path: `${entryPath}.count`, message: "must be a non-negative integer" });
        }
        if (isNonEmptyString(entry.emoji) && isNonNegativeInt(entry.count)) {
          emojis.push({ emoji: entry.emoji.trim(), count: entry.count });
        }
      }
      stats.topEmoji = emojis;
    }
  }

  return stats;
}

function validateStories(raw: unknown, errors: ValidationError[]): WrappedStoryInput[] {
  if (!Array.isArray(raw)) {
    errors.push({ path: "stories", message: "must be an array" });
    return [];
  }
  if (raw.length < 1 || raw.length > 12) {
    errors.push({ path: "stories", message: "must contain between 1 and 12 stories" });
    return [];
  }

  const stories: WrappedStoryInput[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    const basePath = `stories[${i}]`;
    if (!isRecord(item)) {
      errors.push({ path: basePath, message: "must be an object" });
      continue;
    }

    let id = "";
    if (!isNonEmptyString(item.id)) {
      errors.push({ path: `${basePath}.id`, message: "must be a non-empty string" });
    } else {
      id = item.id.trim();
    }

    let beat: StoryBeat = "moments";
    if (typeof item.beat !== "string" || !STORY_BEAT_SET.has(item.beat)) {
      errors.push({
        path: `${basePath}.beat`,
        message: `must be one of: ${STORY_BEATS.join(", ")}`,
      });
    } else {
      beat = item.beat as StoryBeat;
    }

    let storyText = "";
    if (!isNonEmptyString(item.story)) {
      errors.push({ path: `${basePath}.story`, message: "must be a non-empty string" });
    } else {
      storyText = item.story.trim();
    }

    const signal = validateOptionalNonEmptyString(item.signal, `${basePath}.signal`, errors);
    const headlineStat = validateOptionalNonEmptyString(
      item.headlineStat,
      `${basePath}.headlineStat`,
      errors,
    );
    const emoji = validateOptionalNonEmptyString(item.emoji, `${basePath}.emoji`, errors);

    let people: StoryPerson[] | undefined;
    if (item.people !== undefined) {
      if (!Array.isArray(item.people)) {
        errors.push({ path: `${basePath}.people`, message: "must be an array" });
      } else {
        people = [];
        for (let j = 0; j < item.people.length; j++) {
          const person = item.people[j];
          const personPath = `${basePath}.people[${j}]`;
          if (!isRecord(person)) {
            errors.push({ path: personPath, message: "must be an object" });
            continue;
          }
          if (!isNonEmptyString(person.name)) {
            errors.push({ path: `${personPath}.name`, message: "must be a non-empty string" });
          }
          const archetype = validateOptionalNonEmptyString(
            person.archetype,
            `${personPath}.archetype`,
            errors,
          );
          if (isNonEmptyString(person.name)) {
            const p: StoryPerson = { name: person.name.trim() };
            if (archetype !== undefined) p.archetype = archetype;
            people.push(p);
          }
        }
      }
    }

    let quotes: string[] | undefined;
    if (item.quotes !== undefined) {
      if (!Array.isArray(item.quotes)) {
        errors.push({ path: `${basePath}.quotes`, message: "must be an array" });
      } else {
        quotes = [];
        for (let j = 0; j < item.quotes.length; j++) {
          const quote = item.quotes[j];
          if (!isNonEmptyString(quote)) {
            errors.push({
              path: `${basePath}.quotes[${j}]`,
              message: "must be a non-empty string",
            });
          } else {
            quotes.push(quote.trim());
          }
        }
      }
    }

    const pun = validatePunObject(item.pun, `${basePath}.pun`, errors);

    let skipPun = false;
    if (item.skipPun !== undefined) {
      if (typeof item.skipPun !== "boolean") {
        errors.push({ path: `${basePath}.skipPun`, message: "must be a boolean" });
      } else {
        skipPun = item.skipPun;
      }
    }

    let mood: CardMood | undefined;
    if (item.mood !== undefined) {
      if (typeof item.mood !== "string" || !CARD_MOOD_SET.has(item.mood)) {
        errors.push({
          path: `${basePath}.mood`,
          message: `must be one of: ${CARD_MOODS.join(", ")}`,
        });
      } else {
        mood = item.mood as CardMood;
      }
    }

    const story: WrappedStoryInput = {
      id,
      beat,
      story: storyText,
      skipPun,
    };
    if (signal !== undefined) story.signal = signal;
    if (headlineStat !== undefined) story.headlineStat = headlineStat;
    if (people !== undefined) story.people = people;
    if (quotes !== undefined) story.quotes = quotes;
    if (pun !== undefined) story.pun = pun;
    if (emoji !== undefined) story.emoji = emoji;
    if (mood !== undefined) story.mood = mood;

    stories.push(story);
  }

  return stories;
}

function validateToasts(raw: unknown, errors: ValidationError[]): WrappedToasts | undefined {
  if (raw === undefined) return undefined;
  if (!isRecord(raw)) {
    errors.push({ path: "toasts", message: "must be an object" });
    return undefined;
  }

  const individual: IndividualToast[] = [];
  if (!Array.isArray(raw.individual)) {
    errors.push({ path: "toasts.individual", message: "must be an array" });
  } else {
    for (let i = 0; i < raw.individual.length; i++) {
      const entry = raw.individual[i];
      const entryPath = `toasts.individual[${i}]`;
      if (!isRecord(entry)) {
        errors.push({ path: entryPath, message: "must be an object" });
        continue;
      }
      if (!isNonEmptyString(entry.name)) {
        errors.push({ path: `${entryPath}.name`, message: "must be a non-empty string" });
      }
      if (!isNonEmptyString(entry.toast)) {
        errors.push({ path: `${entryPath}.toast`, message: "must be a non-empty string" });
      }
      const archetype = validateOptionalNonEmptyString(
        entry.archetype,
        `${entryPath}.archetype`,
        errors,
      );
      if (isNonEmptyString(entry.name) && isNonEmptyString(entry.toast)) {
        const toast: IndividualToast = {
          name: entry.name.trim(),
          toast: entry.toast.trim(),
        };
        if (archetype !== undefined) toast.archetype = archetype;
        individual.push(toast);
      }
    }
  }

  let group = "";
  if (!isNonEmptyString(raw.group)) {
    errors.push({ path: "toasts.group", message: "must be a non-empty string" });
  } else {
    group = raw.group.trim();
  }

  return { individual, group };
}

function validateVerse(raw: unknown, errors: ValidationError[]): WrappedVerse | undefined {
  if (raw === undefined) return undefined;
  if (!isRecord(raw)) {
    errors.push({ path: "verse", message: "must be an object" });
    return undefined;
  }

  const title = validateOptionalNonEmptyString(raw.title, "verse.title", errors);

  const stanzas: VerseStanza[] = [];
  if (!Array.isArray(raw.stanzas) || raw.stanzas.length === 0) {
    errors.push({ path: "verse.stanzas", message: "must be a non-empty array" });
  } else {
    for (let i = 0; i < raw.stanzas.length; i++) {
      const stanza = raw.stanzas[i];
      const stanzaPath = `verse.stanzas[${i}]`;
      if (!isRecord(stanza)) {
        errors.push({ path: stanzaPath, message: "must be an object" });
        continue;
      }
      if (!Array.isArray(stanza.lines) || stanza.lines.length === 0) {
        errors.push({ path: `${stanzaPath}.lines`, message: "must be a non-empty array" });
        continue;
      }
      const lines: string[] = [];
      for (let j = 0; j < stanza.lines.length; j++) {
        const line = stanza.lines[j];
        if (!isNonEmptyString(line)) {
          errors.push({
            path: `${stanzaPath}.lines[${j}]`,
            message: "must be a non-empty string",
          });
        } else {
          lines.push(line.trim());
        }
      }
      stanzas.push({ lines });
    }
  }

  const verse: WrappedVerse = { stanzas };
  if (title !== undefined) verse.title = title;
  return verse;
}

export function validateWrappedInput(raw: unknown): ValidationResult<WrappedInput> {
  if (!isRecord(raw)) {
    return {
      ok: false,
      errors: [{ path: "", message: "request body must be a JSON object" }],
    };
  }

  const errors: ValidationError[] = [];

  const meta = validateMeta(raw.meta, errors);
  const stats = validateStats(raw.stats, errors);
  const stories = validateStories(raw.stories, errors);
  const toasts = validateToasts(raw.toasts, errors);
  const verse = validateVerse(raw.verse, errors);

  if (errors.length > 0 || !meta) {
    return { ok: false, errors };
  }

  const data: WrappedInput = {
    meta,
    stories,
  };
  if (stats !== undefined) data.stats = stats;
  if (toasts !== undefined) data.toasts = toasts;
  if (verse !== undefined) data.verse = verse;

  return { ok: true, data };
}
