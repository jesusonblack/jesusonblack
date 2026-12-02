/** Feed colour scheme. The grid alternates them as a checkerboard. */
export type Theme = "dark" | "light";

/** What a run of the agent should do. */
export type Mode = "check" | "preview" | "now" | "scheduled";

export const MODES: readonly Mode[] = ["check", "preview", "now", "scheduled"];

/** One entry of data/passages.json. Text is Portuguese (BKJ 1611); keys are English. */
export interface Passage {
  /** Human reference shown on the slide and in the caption, e.g. "Mateus 11:28-30". */
  reference: string;
  /** Passage text, verbatim from the BKJ 1611 source. */
  text: string;
  /** Phrases of `text` drawn in bold. */
  bold: string[];
  /** Reflection drawn on the second slide. */
  reflection: string;
  /** Phrases of `reflection` drawn in bold. */
  reflectionBold: string[];
  /** Source verse id in the dataset, e.g. "KJF MAT 11:28-30". */
  source: string;
}

export interface ScheduleConfig {
  /** Local posting times, "HH:MM". */
  times: string[];
  /** IANA time zone of `times`. */
  timezone: string;
  /** How late a scheduled run may still publish a missed slot. */
  maxDelayMinutes: number;
}

export interface StoriesConfig {
  enabled: boolean;
  /** Instagram username tagged on every story (API mention, nothing drawn on the image). */
  tagUsername: string | null;
}

export interface AppConfig {
  /** Master switch for scheduled runs. Manual "now" runs ignore it. */
  enabled: boolean;
  schedule: ScheduleConfig;
  graphApiVersion: string;
  stories: StoriesConfig;
}

/** A published post, as recorded in state/state.json. */
export interface HistoryEntry {
  /** 1-based position of the passage in data/passages.json. */
  index: number;
  reference: string;
  theme: Theme;
  /** Position of this post in the account's feed (1 = first post ever). */
  feedPosition: number;
  /** Slot this post covers, "YYYY-MM-DD HH:MM" in the schedule time zone. */
  slot: string;
  mediaId: string;
  storyId?: string;
}

export interface AgentState {
  /** 0-based index of the next passage to publish (keeps counting past the end of the list). */
  next: number;
  history: HistoryEntry[];
}
